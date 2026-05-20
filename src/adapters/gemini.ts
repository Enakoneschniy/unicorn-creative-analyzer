/**
 * Adapter — Gemini Files API + generateContent client.
 *
 * Converts a {@link DriveFile} (bytes + MIME from the Drive adapter) into a
 * validated {@link AnalyzeResponse} using:
 *
 * 1. `POST /upload/v1beta/files` — upload bytes, get a file URI and `state`.
 * 2. `GET /v1beta/{file.name}` — poll until `state === 'ACTIVE'` (video only).
 * 3. `POST /v1beta/models/{model}:generateContent` — structured JSON response.
 *
 * Single source of truth: {@link PERSON_FIELDS} (in the domain layer) drives
 * the Gemini `responseSchema` produced here, the Zod schema validated against,
 * and the {@link SYSTEM_INSTRUCTION} prompt.
 *
 * @packageDocumentation
 */

import type { DriveFile } from './drive';
import {
  PERSON_FIELDS,
  analyzeResponseSchema,
  type AnalyzeResponse,
} from '../domain/person';
import { SYSTEM_INSTRUCTION } from '../domain/prompt';

// ─── Module-level constants ───────────────────────────────────────────────────

const MODEL = 'gemini-2.5-flash'; // D-01: locked
const API_BASE = 'https://generativelanguage.googleapis.com';
const UPLOAD_URL = `${API_BASE}/upload/v1beta/files`;
const POLL_INTERVAL_MS = 2000; // D-10
const POLL_MAX_ATTEMPTS = 15; // D-10
const USER_PROMPT = 'Analyze this creative.';

// ─── Gemini structured-output schema ──────────────────────────────────────────

const personProperties = Object.fromEntries(
  PERSON_FIELDS.map((field) => [field, { type: 'STRING' as const, nullable: true }]),
);

/**
 * Gemini structured-output schema for the analyze response.
 *
 * Hand-written (no `zod-to-json-schema` dependency) but derives all property
 * names from {@link PERSON_FIELDS} so it stays in sync with the Zod schema in
 * `domain/person.ts`. Gemini uses OpenAPI-3-like type literals in UPPERCASE.
 */
export const geminiResponseSchema = {
  type: 'OBJECT' as const,
  properties: {
    person: {
      type: 'OBJECT' as const,
      nullable: true,
      properties: personProperties,
      required: [...PERSON_FIELDS],
    },
    transcript: { type: 'STRING' as const, nullable: true },
  },
  required: ['person', 'transcript'],
};

// ─── Exported error class ─────────────────────────────────────────────────────

/**
 * Domain error for Gemini-side failures.
 *
 * `status` is the HTTP code to surface to the client (per D-13):
 * - 429 → rate-limited upstream (passthrough)
 * - 502 → most upstream failures
 * - 504 → polling timed out
 * - 500 → unexpected (config or pipeline error)
 *
 * Friendly translation happens in the handler layer.
 */
export class GeminiError extends Error {
  /** HTTP status to forward to the client. */
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    this.name = 'GeminiError';
  }
}

// ─── Internal type for the Files API response ────────────────────────────────

interface UploadedFile {
  /** Fully qualified resource name (e.g. `"files/abc123"`). */
  name: string;
  /** Full HTTPS URI to reference in generateContent. */
  uri: string;
  mimeType: string;
  /** Lifecycle state — `'PROCESSING'`, `'ACTIVE'`, or `'FAILED'`. */
  state: string;
  sizeBytes?: string;
}

// ─── Public entry point ───────────────────────────────────────────────────────

/**
 * Upload a Drive file to the Gemini Files API, wait for processing if needed
 * (video), call `generateContent`, validate the response via Zod, and return
 * the typed {@link AnalyzeResponse}.
 *
 * The `apiKey` is a parameter rather than read from env so this module remains
 * unit-testable without mocking the runtime binding.
 *
 * @param file - Bytes + MIME from {@link "./drive".downloadFromDrive}.
 * @param apiKey - Gemini API key (from `env.GEMINI_API_KEY`).
 * @returns The validated `{ person, transcript }` response.
 * @throws {GeminiError} On config error (500), upstream failure (502/429),
 *   polling timeout (504), or unexpected exception (500).
 */
export async function analyzeWithGemini(
  file: DriveFile,
  apiKey: string,
): Promise<AnalyzeResponse> {
  // Guard: misconfigured secret means every request would fail — surface as 500
  // rather than a confusing upstream 400 from Gemini about an empty key.
  if (!apiKey) throw new GeminiError('GEMINI_API_KEY is not set', 500);

  try {
    // Step 1 — upload
    console.log('gemini.upload.start', {
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      fileName: file.fileName ?? null,
    });

    const uploaded = await uploadToFilesApi(file, apiKey);

    console.log('gemini.upload.done', { fileUri: uploaded.uri, state: uploaded.state });

    // Step 2 — poll if not immediately active.
    // why: branch on state rather than mimeType — an image that briefly returns
    //      'PROCESSING' still polls correctly; a fast video returning 'ACTIVE'
    //      skips the loop entirely.
    const active =
      uploaded.state === 'ACTIVE' ? uploaded : await waitForActive(uploaded, apiKey);

    // Step 3 — generate
    console.log('gemini.generate.start', { model: MODEL, fileUri: active.uri });

    const responseJson = await callGenerateContent(active, apiKey);

    // Step 4 — Zod boundary validation. Gemini's own responseSchema enforcement
    // is best-effort; we always validate ourselves too.
    const parsed = analyzeResponseSchema.safeParse(responseJson);
    if (!parsed.success) {
      console.warn('gemini.parse.fail', { issues: parsed.error.flatten() });
      throw new GeminiError('Gemini response failed schema validation', 502);
    }

    console.log('gemini.generate.done', {
      hasPerson: parsed.data.person !== null,
      hasTranscript: parsed.data.transcript !== null,
    });

    return parsed.data;
  } catch (err) {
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
 * Upload file bytes to the Gemini Files API as a single multipart/related POST.
 *
 * The resumable upload variant adds extra round-trips that aren't needed for
 * the 100 MB cap — one request is simpler and uses fewer Workers subrequests.
 */
async function uploadToFilesApi(file: DriveFile, apiKey: string): Promise<UploadedFile> {
  // Random boundary prevents accidental collision with file bytes
  // (crypto.randomUUID is available in the Workers runtime — no import).
  const boundary = `boundary-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    file: { display_name: file.fileName ?? 'creative' },
  });

  const enc = new TextEncoder();
  const head = enc.encode(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${file.mimeType}\r\n\r\n`,
  );
  const tail = enc.encode(`\r\n--${boundary}--\r\n`);

  const body = new Uint8Array(head.byteLength + file.bytes.byteLength + tail.byteLength);
  body.set(head, 0);
  body.set(new Uint8Array(file.bytes), head.byteLength);
  body.set(tail, head.byteLength + file.bytes.byteLength);

  const url = `${UPLOAD_URL}?key=${encodeURIComponent(apiKey)}&uploadType=multipart`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': `multipart/related; boundary=${boundary}`,
      // Belt + suspenders alongside the uploadType param.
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
  if (!json.file || !json.file.uri || !json.file.name) {
    throw new GeminiError(
      'Gemini upload returned malformed response (missing file.uri or file.name)',
      502,
    );
  }
  return json.file;
}

/**
 * Poll the Files API every {@link POLL_INTERVAL_MS} until `state === 'ACTIVE'`.
 *
 * Video uploads return `state: 'PROCESSING'` while Gemini transcodes. Most
 * sub-10 s videos flip to `'ACTIVE'` by attempt 3–5; longer videos consume more.
 * The 30 s window (2 s × 15) is generous enough for the test files.
 *
 * @throws {GeminiError} 504 on exhausted attempts, 502 on upstream get failure.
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

    await new Promise<void>((r) => setTimeout(r, POLL_INTERVAL_MS));
    console.log('gemini.poll.attempt', {
      attempt,
      name: current.name,
      prevState: current.state,
    });

    const url = `${API_BASE}/v1beta/${current.name}?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url);
    if (!response.ok) {
      const text = await safeReadText(response);
      throw new GeminiError(
        `Files API get failed at attempt ${attempt}: ${response.status} ${text}`,
        mapUpstreamStatus(response.status),
      );
    }
    // Cast through Partial first so TypeScript does not assume state is present.
    // A 200 response with missing state field (service degradation) would otherwise
    // loop silently to timeout, masking the real failure.
    const polled = (await response.json()) as Partial<UploadedFile>;
    if (typeof polled.state !== 'string') {
      throw new GeminiError(
        `Files API poll returned response without state field at attempt ${attempt}`,
        502,
      );
    }
    current = polled as UploadedFile;
  }

  throw new GeminiError(
    `Gemini file processing timed out after ${POLL_MAX_ATTEMPTS} attempts (${(POLL_MAX_ATTEMPTS * POLL_INTERVAL_MS) / 1000}s)`,
    504,
  );
}

/**
 * Call `generateContent` with the uploaded file reference. Returns the raw JSON
 * value as `unknown` — the caller must validate through Zod (belt + suspenders).
 *
 * No automatic back-off on failure (D-14). No file-cleanup after this (D-11) —
 * files auto-expire after 48 h.
 */
async function callGenerateContent(file: UploadedFile, apiKey: string): Promise<unknown> {
  const url = `${API_BASE}/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const requestBody = {
    contents: [
      {
        parts: [
          { file_data: { mime_type: file.mimeType, file_uri: file.uri } },
          { text: USER_PROMPT },
        ],
      },
    ],
    // systemInstruction is the higher-priority channel for rules — placing rules
    // there prevents the model from treating them as conversational context.
    systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
    generationConfig: {
      responseMimeType: 'application/json',
      responseSchema: geminiResponseSchema,
      // 0.2 keeps structured output deterministic without flat-line behaviour.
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

  // noUncheckedIndexedAccess requires nullish guards at each array subscript.
  const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new GeminiError(
      'Gemini response missing candidates[0].content.parts[0].text',
      502,
    );
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (_parseErr) {
    // Raw text already logged above. Embedding the engine error message would
    // re-expose a snippet of the raw Gemini body in wrangler tail.
    console.warn('gemini.parse.fail', { stage: 'json', text: text.slice(0, 500) });
    throw new GeminiError('Gemini response was not valid JSON', 502);
  }
}

// ─── Utility helpers (exported for tests) ─────────────────────────────────────

/**
 * Safely read a response body as text, truncated to 500 chars. Exported for tests.
 *
 * Gemini error bodies can include the full request echo on validation failures —
 * 500 chars is plenty for `wrangler tail` without flooding logs.
 */
export async function safeReadText(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '<failed to read response body>';
  }
}

/**
 * Map an upstream HTTP status to the status the caller surfaces. Exported for tests.
 *
 * - 429 passes through (rate-limit signal the caller can act on)
 * - Everything else from Gemini → 502 (opaque upstream failure)
 */
export function mapUpstreamStatus(upstreamStatus: number): number {
  if (upstreamStatus === 429) return 429;
  return 502;
}
