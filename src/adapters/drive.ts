/**
 * Adapter — Google Drive public file download.
 *
 * Drive doesn't expose a clean anonymous download endpoint. What works in
 * practice:
 *
 * 1. Hit `drive.usercontent.google.com/download?id=...&confirm=t` — this skips
 *    the virus-scan interstitial for most public files.
 * 2. If the response is binary, we're done.
 * 3. If the response is the HTML virus-scan interstitial (large files), parse
 *    the `<form>`, forward cookies, and retry with the hidden inputs as query
 *    params.
 *
 * @packageDocumentation
 */

const FILE_ID_PATTERNS: RegExp[] = [
  /\/file\/d\/([a-zA-Z0-9_-]+)/, // /file/d/{id}/view
  /\/d\/([a-zA-Z0-9_-]+)/, //        /d/{id}/...
  /[?&]id=([a-zA-Z0-9_-]+)/, //      ?id={id}
];

const MAX_BYTES = 100 * 1024 * 1024;
const USER_AGENT = 'Mozilla/5.0 (compatible; CreativeAnalyzer/1.0)';

/** Bytes + metadata for a downloaded Drive file. Consumed by the Gemini adapter. */
export interface DriveFile {
  /** Raw binary content of the file. */
  bytes: ArrayBuffer;
  /** MIME type, magic-bytes sniffed when Drive declares `application/octet-stream`. */
  mimeType: string;
  /** Size in bytes after download (post-decompression). */
  sizeBytes: number;
  /** Original filename from `Content-Disposition`, if present. */
  fileName?: string;
}

/**
 * Domain error for Drive-side failures (bad URL, file not public, too large,
 * upstream HTTP error).
 *
 * `status` is the HTTP code that should be surfaced to the client; the
 * orchestrator's friendly-message mapper translates this into a user-safe
 * sentence (raw message stays in `console.warn` for `wrangler tail`).
 */
export class DriveError extends Error {
  /** HTTP status to forward to the client (400 / 413 / 502). */
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    this.name = 'DriveError';
  }
}

/**
 * Extract the Drive `fileId` from any of the three documented URL shapes.
 *
 * @param url - Any Drive share URL (`/file/d/{id}/view`, `/d/{id}/...`, `?id={id}`).
 * @returns The extracted file id, or `null` if no pattern matches.
 * @example
 * ```ts
 * extractFileId('https://drive.google.com/file/d/abc123/view') // 'abc123'
 * extractFileId('https://example.com')                          // null
 * ```
 */
export function extractFileId(url: string): string | null {
  for (const pattern of FILE_ID_PATTERNS) {
    const m = url.match(pattern);
    if (m && m[1]) return m[1];
  }
  return null;
}

/**
 * Download a public Drive file by share-URL.
 *
 * Handles the virus-scan interstitial path automatically and applies magic-bytes
 * MIME sniffing when Drive returns a generic content-type.
 *
 * @param rawUrl - Any Drive share URL (see {@link extractFileId}).
 * @returns Bytes + MIME + size + filename ready to forward to Gemini.
 * @throws {DriveError} On invalid URL (400), file too large (413), or upstream
 *   failure / non-public file (502).
 */
export async function downloadFromDrive(rawUrl: string): Promise<DriveFile> {
  const fileId = extractFileId(rawUrl);
  if (!fileId) throw new DriveError('Could not extract Drive fileId from URL', 400);
  console.log('drive.start', { fileId });

  // why: usercontent endpoint avoids most interstitials. confirm=t hints "user confirmed".
  const downloadUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download&authuser=0&confirm=t`;

  const initial = await fetch(downloadUrl, {
    headers: { 'User-Agent': USER_AGENT },
  });
  console.log('drive.initial', {
    status: initial.status,
    contentType: initial.headers.get('content-type'),
    contentLength: initial.headers.get('content-length'),
  });

  if (!initial.ok) {
    throw new DriveError(`Drive returned ${initial.status} on initial request`, 502);
  }

  const contentType = initial.headers.get('content-type') ?? '';
  if (contentType.includes('text/html')) {
    const html = await initial.text();
    return resolveInterstitial(html, initial);
  }

  return finalizeResponse(initial);
}

/**
 * Parse Drive's virus-scan interstitial HTML, forward cookies, and retry with
 * the form's hidden inputs appended as query params. Internal helper.
 */
async function resolveInterstitial(html: string, prev: Response): Promise<DriveFile> {
  const actionMatch = html.match(/<form[^>]*action="([^"]+)"/i);
  if (!actionMatch || !actionMatch[1]) {
    throw new DriveError(
      'Drive interstitial: form action not found (file may not be public)',
      502,
    );
  }

  // why: new URL(relative) throws TypeError if the action is a relative path
  //      (e.g. /download?id=...). Drive currently returns absolute URLs but
  //      this is not contractual — resolve against the usercontent base to be safe.
  let url: URL;
  try {
    url = new URL(decodeEntities(actionMatch[1]));
  } catch {
    url = new URL(decodeEntities(actionMatch[1]), 'https://drive.usercontent.google.com');
  }
  for (const tag of html.match(/<input[^>]*type="hidden"[^>]*>/gi) ?? []) {
    const name = tag.match(/name="([^"]+)"/i)?.[1];
    // why: [^"]* (not [^"]+) matches empty-string value="" — Drive's virus-scan
    //      form can include sentinel inputs with empty values that are required
    //      params on the confirm URL. Dropping them causes a non-binary response.
    const value = tag.match(/value="([^"]*)"/i)?.[1];
    if (name && value !== undefined) {
      url.searchParams.set(name, decodeEntities(value));
    }
  }

  const cookie = collectCookies(prev);
  // why: log the fileId only — the full reconstructed URL contains short-lived
  //      virus-scan confirm tokens (uuid, confirm). Not credentials, but
  //      one-time bearer-shaped values; keep them out of wrangler tail.
  console.log('drive.interstitial.retry', {
    fileId: url.searchParams.get('id') ?? '(no id param)',
    hasCookie: cookie.length > 0,
  });

  const retry = await fetch(url.toString(), {
    headers: {
      'User-Agent': USER_AGENT,
      ...(cookie ? { Cookie: cookie } : {}),
    },
  });
  console.log('drive.interstitial.response', {
    status: retry.status,
    contentType: retry.headers.get('content-type'),
  });

  if (!retry.ok)
    throw new DriveError(`Drive returned ${retry.status} after confirm`, 502);
  if ((retry.headers.get('content-type') ?? '').includes('text/html')) {
    throw new DriveError(
      'Drive still returned HTML after confirm — file may not be public',
      502,
    );
  }
  return finalizeResponse(retry);
}

/** Materialise the response body, enforce the size cap, and sniff MIME. */
async function finalizeResponse(response: Response): Promise<DriveFile> {
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength > MAX_BYTES) {
    throw new DriveError(
      `File too large: ${bytes.byteLength} bytes (max ${MAX_BYTES})`,
      413,
    );
  }
  if (bytes.byteLength === 0) {
    throw new DriveError('Drive returned empty body', 502);
  }

  const declared =
    (response.headers.get('content-type') ?? '').split(';')[0]?.trim() ?? '';
  const sniffed = sniffContentType(bytes);
  // why: declared MIME is often application/octet-stream — trust magic bytes when recognised.
  const mimeType = sniffed ?? declared ?? 'application/octet-stream';

  console.log('drive.done', {
    sizeBytes: bytes.byteLength,
    mimeType,
    sniffed,
    declared,
  });

  return {
    bytes,
    mimeType,
    sizeBytes: bytes.byteLength,
    fileName: parseFilename(response.headers.get('content-disposition')),
  };
}

/**
 * Detect MIME type from leading bytes. Exported for unit tests.
 *
 * Recognises: JPEG, PNG, GIF, WebP, MP4/MOV (ISO BMFF "ftyp"), WebM/Matroska.
 *
 * @param buffer - The downloaded bytes.
 * @returns A canonical MIME (`image/png`, `video/mp4`, ...) or `null` if no
 *   signature matches. Caller falls back to the declared `Content-Type`.
 */
export function sniffContentType(buffer: ArrayBuffer): string | null {
  if (buffer.byteLength < 12) return null;
  // why: clamp view to actual buffer size — all probes read at most index 11,
  //      so a buffer of 12-15 bytes is safe. Without the clamp, the Uint8Array
  //      constructor throws RangeError when byteOffset + length > byteLength.
  const viewLen = Math.min(16, buffer.byteLength);
  const v = new Uint8Array(buffer, 0, viewLen);

  // JPEG  FF D8 FF
  if (v[0] === 0xff && v[1] === 0xd8 && v[2] === 0xff) return 'image/jpeg';
  // PNG   89 50 4E 47
  if (v[0] === 0x89 && v[1] === 0x50 && v[2] === 0x4e && v[3] === 0x47)
    return 'image/png';
  // GIF   47 49 46 38
  if (v[0] === 0x47 && v[1] === 0x49 && v[2] === 0x46 && v[3] === 0x38)
    return 'image/gif';
  // WebP  "RIFF" .... "WEBP"
  if (
    v[0] === 0x52 &&
    v[1] === 0x49 &&
    v[2] === 0x46 &&
    v[3] === 0x46 &&
    v[8] === 0x57 &&
    v[9] === 0x45 &&
    v[10] === 0x42 &&
    v[11] === 0x50
  ) {
    return 'image/webp';
  }
  // ISO BMFF (mp4 / mov / m4v): bytes 4..7 == "ftyp", brand at 8..11
  if (v[4] === 0x66 && v[5] === 0x74 && v[6] === 0x79 && v[7] === 0x70) {
    const brand = String.fromCharCode(v[8] ?? 0, v[9] ?? 0, v[10] ?? 0, v[11] ?? 0);
    if (brand === 'qt  ' || brand === 'mov ') return 'video/quicktime';
    return 'video/mp4';
  }
  // WebM / Matroska EBML  1A 45 DF A3
  if (v[0] === 0x1a && v[1] === 0x45 && v[2] === 0xdf && v[3] === 0xa3)
    return 'video/webm';

  return null;
}

/**
 * Collect cookies from a response for the interstitial retry. Exported for tests.
 *
 * `getSetCookie()` is the spec-correct reader of multiple Set-Cookie values;
 * falls back to the single combined header on runtimes that don't expose it.
 */
export function collectCookies(response: Response): string {
  type ExtHeaders = Headers & { getSetCookie?: () => string[] };
  const headers = response.headers as ExtHeaders;
  const list = headers.getSetCookie?.() ?? [response.headers.get('set-cookie') ?? ''];
  return list
    .filter((c) => c.length > 0)
    .map((c) => {
      const semi = c.indexOf(';');
      return semi >= 0 ? c.slice(0, semi) : c;
    })
    .join('; ');
}

/**
 * Parse the filename from a Content-Disposition header. Exported for tests.
 *
 * Handles RFC 5987 encoded values (`filename*=UTF-8''...`) and plain quoted
 * values (`filename="..."`).
 */
export function parseFilename(cd: string | null): string | undefined {
  if (!cd) return undefined;
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (star && star[1]) {
    try {
      return decodeURIComponent(star[1]);
    } catch {
      return star[1];
    }
  }
  const plain = cd.match(/filename="([^"]+)"/i);
  return plain?.[1];
}

/** Decode the five named HTML entities used in Drive's interstitial form. Exported for tests. */
export function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}
