// Gemini Files API + generateContent client.
//
// Converts a DriveFile (bytes + mimeType from drive.ts) into a validated
// AnalyzeResponse using:
//   1. POST /upload/v1beta/files   → upload bytes, get file URI + state
//   2. GET  /v1beta/{file.name}    → poll until state === 'ACTIVE' (video only)
//   3. POST /v1beta/models/gemini-2.5-flash:generateContent → structured JSON response

import type { DriveFile } from './drive';
import {
  geminiResponseSchema,
  SYSTEM_INSTRUCTION,
  analyzeResponseSchema,
  type AnalyzeResponse,
} from './schema';

// ─── Module-level constants ───────────────────────────────────────────────────

const MODEL = 'gemini-2.5-flash'; // D-01: model locked to this version
const API_BASE = 'https://generativelanguage.googleapis.com';
const UPLOAD_URL = `${API_BASE}/upload/v1beta/files`;
const POLL_INTERVAL_MS = 2000; // D-10: 2s per poll attempt
const POLL_MAX_ATTEMPTS = 15; // D-10: max 15 attempts (30s window)
const USER_PROMPT = 'Analyze this creative.'; // D-02: one-line trigger, rules live in systemInstruction

// ─── Exported error class (mirrors DriveError shape — D-12) ──────────────────

export class GeminiError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    // why: setting name explicitly makes instanceof checks + stack traces clearer
    //      when the error travels through index.ts catch blocks.
    this.name = 'GeminiError';
  }
}

// ─── Internal type for the Files API response ─────────────────────────────────

interface UploadedFile {
  name: string; // "files/abc123"
  uri: string; // "https://generativelanguage.googleapis.com/v1beta/files/abc123"
  mimeType: string;
  state: string; // 'PROCESSING' | 'ACTIVE' | 'FAILED'
  sizeBytes?: string;
}

// ─── Exported async function ──────────────────────────────────────────────────

/**
 * Upload `file.bytes` to the Gemini Files API, wait for processing if needed
 * (video), call generateContent, validate response via Zod, and return the
 * typed AnalyzeResponse.
 *
 * `apiKey` is taken as a parameter — never read from env here.
 * The caller (Plan 03's handleAnalyze) reads env.GEMINI_API_KEY and passes it in.
 * Business modules stay env-free so they remain unit-testable without mocking.
 */
export async function analyzeWithGemini(
  file: DriveFile,
  apiKey: string,
): Promise<AnalyzeResponse> {
  // Guard: misconfigured secret means every request would fail — surface as 500
  // rather than a confusing upstream 400 from Gemini about an empty key.
  if (!apiKey) throw new GeminiError('GEMINI_API_KEY is not set', 500);

  try {
    // Step 1: upload
    console.log('gemini.upload.start', {
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      fileName: file.fileName ?? null,
    });

    const uploaded = await uploadToFilesApi(file, apiKey);

    console.log('gemini.upload.done', { fileUri: uploaded.uri, state: uploaded.state });

    // Step 2: poll if not immediately active.
    // why: branch on state rather than mimeType — an image that briefly returns
    //      'PROCESSING' still polls correctly; a fast video returning 'ACTIVE'
    //      skips the loop. Robust to Gemini behaviour changes. (D-10)
    const active =
      uploaded.state === 'ACTIVE' ? uploaded : await waitForActive(uploaded, apiKey);

    // Step 3: generate
    console.log('gemini.generate.start', { model: MODEL, fileUri: active.uri });

    const responseJson = await callGenerateContent(active, apiKey);

    // Step 4: Zod boundary validation (belt + suspenders — Gemini's constraint
    // on responseSchema is best-effort; we always validate ourselves too).
    const parsed = analyzeResponseSchema.safeParse(responseJson);
    if (!parsed.success) {
      console.warn('gemini.parse.fail', { issues: parsed.error.flatten() }); // D-15 log event
      throw new GeminiError('Gemini response failed schema validation', 502);
    }

    console.log('gemini.generate.done', {
      hasPerson: parsed.data.person !== null,
      hasTranscript: parsed.data.transcript !== null,
    });

    return parsed.data;
  } catch (err) {
    // Re-throw GeminiError as-is so the caller sees the right HTTP status.
    // Any other exception is unexpected — wrap and surface as 500.
    if (err instanceof GeminiError) throw err;
    console.error('gemini.unexpected', {
      message: err instanceof Error ? err.message : String(err),
    });
    throw new GeminiError(
      err instanceof Error ? err.message : 'Unexpected Gemini failure',
      500,
    );
  }
}

// ─── Private helpers ──────────────────────────────────────────────────────────

/**
 * Upload file bytes to the Gemini Files API using a single multipart/related POST.
 *
 * why: multipart/related with metadata + bytes is the documented single-POST upload
 *      variant. The resumable upload variant adds extra round-trips that aren't needed
 *      for the 100 MB cap. One request is simpler and uses fewer Workers subrequests.
 */
async function uploadToFilesApi(file: DriveFile, apiKey: string): Promise<UploadedFile> {
  // why: random boundary prevents any boundary string from appearing in the file bytes
  //      accidentally (crypto.randomUUID is available in the Workers runtime — no import).
  const boundary = `boundary-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ file: { display_name: file.fileName ?? 'creative' } });

  // Build the multipart/related body manually.
  // Part 1: JSON metadata
  // Part 2: raw bytes with the file's MIME type
  const enc = new TextEncoder();
  const head = enc.encode(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${file.mimeType}\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);

  // Concatenate into a single Uint8Array for the request body.
  const body = new Uint8Array(head.byteLength + file.bytes.byteLength + tail.byteLength);
  body.set(head, 0);
  body.set(new Uint8Array(file.bytes), head.byteLength);
  body.set(tail, head.byteLength + file.bytes.byteLength);

  const url = `${UPLOAD_URL}?key=${encodeURIComponent(apiKey)}&uploadType=multipart`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
      // why: X-Goog-Upload-Protocol: multipart is the explicit signal for the
      //      single-POST path (vs 'resumable'). Belt + suspenders alongside uploadType param.
      'X-Goog-Upload-Protocol': 'multipart',
    },
    body,
  });

  if (!response.ok) {
    const text = await safeReadText(response);
    throw new GeminiError(
      `Gemini upload failed: ${response.status} ${text}`,
      mapUpstreamStatus(response.status),
    );
  }

  const json = (await response.json()) as { file?: UploadedFile };
  // why: guard both fields because a malformed but 2xx response would otherwise
  //      silently produce undefined URIs further down, causing a cryptic failure.
  if (!json.file || !json.file.uri || !json.file.name) {
    throw new GeminiError(
      'Gemini upload returned malformed response (missing file.uri or file.name)',
      502,
    );
  }
  return json.file;
}

/**
 * Poll the Files API every POLL_INTERVAL_MS until state === 'ACTIVE'.
 * Throws GeminiError(504) if POLL_MAX_ATTEMPTS is exhausted. (D-10, D-13d)
 *
 * why: video uploads return state 'PROCESSING' while Gemini transcodes.
 *      Most sub-10s videos flip to 'ACTIVE' by attempt 3-5; longer videos
 *      consume more. The 30s window (2s × 15) is generous enough for test files.
 */
async function waitForActive(file: UploadedFile, apiKey: string): Promise<UploadedFile> {
  let current = file;
  for (let attempt = 1; attempt <= POLL_MAX_ATTEMPTS; attempt++) {
    if (current.state === 'ACTIVE') return current;
    if (current.state === 'FAILED') {
      throw new GeminiError(
        `Gemini file processing failed (state=FAILED) for ${current.name}`,
        502,
      );
    }

    // Wait before polling to avoid hammering the API on the first iteration.
    await new Promise<void>((r) => setTimeout(r, POLL_INTERVAL_MS));
    console.log('gemini.poll.attempt', {
      attempt,
      name: current.name,
      prevState: current.state,
    });

    // why: /v1beta/{file.name} is the get-file endpoint. file.name is already
    //      in the form "files/abc123" so the path resolves correctly.
    const url = `${API_BASE}/v1beta/${current.name}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    if (!response.ok) {
      const text = await safeReadText(response);
      throw new GeminiError(
        `Files API get failed at attempt ${attempt}: ${response.status} ${text}`,
        mapUpstreamStatus(response.status),
      );
    }
    // why: cast through Partial first so TypeScript does not assume state is
    //      present. A 200 response with missing state field (service degradation)
    //      would otherwise loop silently to timeout, masking the real failure.
    const polled = (await response.json()) as Partial<UploadedFile>;
    if (typeof polled.state !== 'string') {
      throw new GeminiError(
        `Files API poll returned response without state field at attempt ${attempt}`,
        502,
      );
    }
    current = polled as UploadedFile;
  }

  // Exhausted all attempts — 504 per D-13d.
  throw new GeminiError(
    `Gemini file processing timed out after ${POLL_MAX_ATTEMPTS} attempts (${(POLL_MAX_ATTEMPTS * POLL_INTERVAL_MS) / 1000}s)`,
    504,
  );
}

/**
 * Call generateContent with the uploaded file reference and return the parsed
 * JSON from candidates[0].content.parts[0].text as `unknown`.
 *
 * why: returning `unknown` here forces the caller to validate through Zod rather
 *      than trusting the shape at the JS boundary — belt + suspenders principle.
 *
 * NOTE: No automatic back-off on failure (D-14). Re-sending the request is fine for v1.
 * NOTE: No file-cleanup call after this (D-11). Files auto-expire after 48h.
 */
async function callGenerateContent(file: UploadedFile, apiKey: string): Promise<unknown> {
  const url = `${API_BASE}/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const requestBody = {
    contents: [
      {
        parts: [
          // why: file_data references the uploaded file by URI + mimeType so Gemini
          //      can dispatch the correct vision/ASR codec for the media type.
          { file_data: { mime_type: file.mimeType, file_uri: file.uri } },
          // why: one-line user trigger — rules live in systemInstruction (D-02, D-03).
          { text: USER_PROMPT },
        ],
      },
    ],
    // why: systemInstruction is the separate, higher-priority channel for rules.
    //      Placing rules there (D-02) prevents the model from treating them as
    //      conversational context that can be overridden by the content parts.
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] }, // D-02 + D-04 + ANL-03
    generationConfig: {
      responseMimeType: 'application/json', // D-07: structured output mode
      responseSchema: geminiResponseSchema, // D-07: single source from schema.ts
      // why: 0.2 keeps structured output deterministic without flat-line behaviour.
      //      Pure 0 can cause Gemini to produce identical hedged outputs across runs.
      temperature: 0.2,
    },
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const text = await safeReadText(response);
    throw new GeminiError(
      `Gemini generateContent failed: ${response.status} ${text}`,
      mapUpstreamStatus(response.status),
    );
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  // why: structured output delivers the JSON as a string inside
  //      candidates[0].content.parts[0].text. noUncheckedIndexedAccess requires
  //      nullish guards at each array subscript — optional chaining covers all levels.
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new GeminiError(
      'Gemini response missing candidates[0].content.parts[0].text',
      502,
    );
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (parseErr) {
    // why: raw text already logged above (500-char slice). Embedding the engine
    //      error message in GeminiError.message would re-expose a snippet of the
    //      raw Gemini body in wrangler tail, circumventing the 500-char guard.
    console.warn('gemini.parse.fail', { stage: 'json', text: text.slice(0, 500) });
    void parseErr; // acknowledged — raw text is the useful artifact, not the JS parse message
    throw new GeminiError('Gemini response was not valid JSON', 502);
  }
}

// ─── Utility helpers ──────────────────────────────────────────────────────────

/**
 * Safely read the response body as text, truncated to 500 chars.
 *
 * why: Gemini error bodies can include the full request echo on validation
 *      failures — 500 chars is plenty for wrangler tail (D-15) without flooding logs.
 */
async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '<failed to read response body>';
  }
}

/**
 * Map an upstream HTTP status to the status we surface to the caller.
 *
 * D-13: 429 passes through (rate-limit); everything else from Gemini → 502.
 * why: callers should not see Gemini's raw 400/500 series — those are opaque
 *      upstream failures from our client's perspective. Only 429 is meaningful
 *      because the caller may implement back-off on that code.
 */
function mapUpstreamStatus(upstreamStatus: number): number {
  if (upstreamStatus === 429) return 429;
  return 502;
}
