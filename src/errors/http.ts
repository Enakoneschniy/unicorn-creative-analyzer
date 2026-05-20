/**
 * Errors layer — translate internal domain/adapter errors to user-safe HTTP
 * responses.
 *
 * Two responsibilities:
 *
 * 1. `jsonError` — emit a uniform `{ error: string }` JSON body with the right
 *    HTTP status. Single shape across the API surface.
 * 2. `mapErrorToResponse` + the `friendly*` helpers — turn each error class
 *    into one actionable English sentence. Technical detail (stack, upstream
 *    codes, raw model output) stays in `console.warn` for `wrangler tail`.
 *
 * Pattern matching is by status code first, then by message keyword. Keeping
 * this layer separate from the handler keeps the handler readable and makes
 * the translation rules unit-testable in isolation.
 *
 * @packageDocumentation
 */

import { DriveError } from '../adapters/drive';
import { GeminiError } from '../adapters/gemini';

/**
 * Emit a uniform JSON error response.
 *
 * @param status - HTTP status code.
 * @param message - A user-safe sentence. Must not include stack traces, raw
 *   upstream messages, or implementation details.
 */
export function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * Map an internal error to a user-safe HTTP response.
 *
 * Routes by error class:
 * - {@link DriveError} → {@link friendlyDriveMessage}
 * - {@link GeminiError} → {@link friendlyGeminiMessage}
 * - anything else → generic 500
 *
 * Always logs the raw error to `console.warn`/`console.error` so the original
 * detail remains accessible via `wrangler tail`.
 *
 * @param err - The thrown value (unknown shape).
 * @returns A `Response` with the right status and a one-sentence error body.
 */
export function mapErrorToResponse(err: unknown): Response {
  if (err instanceof DriveError) {
    console.warn('analyze.drive_error', { message: err.message, status: err.status });
    return jsonError(err.status, friendlyDriveMessage(err));
  }
  if (err instanceof GeminiError) {
    console.warn('analyze.gemini_error', { message: err.message, status: err.status });
    return jsonError(err.status, friendlyGeminiMessage(err));
  }
  console.error('analyze.error_unexpected', err);
  return jsonError(500, 'Something went wrong on our side. Please try again.');
}

/**
 * Translate a {@link DriveError} to one user-safe English sentence.
 *
 * Decision matrix:
 * - 400 → "not a Drive URL"
 * - 413 → "over the 100 MB limit"
 * - message contains "not be public" / "after confirm" → "set sharing to Anyone with the link"
 * - message contains "empty body" → "Drive returned empty response"
 * - default → "could not download from Drive, try again"
 *
 * @param err - The DriveError to translate.
 * @returns A user-safe message string.
 */
export function friendlyDriveMessage(err: DriveError): string {
  if (err.status === 400) {
    return 'This does not look like a Google Drive share URL. Use a link like https://drive.google.com/file/d/.../view.';
  }
  if (err.status === 413) {
    return 'This file is over the 100 MB limit. Please try a smaller creative.';
  }
  const msg = err.message.toLowerCase();
  if (msg.includes('not be public') || msg.includes('after confirm')) {
    return 'This Drive file is not publicly accessible. Open it in Drive, set sharing to "Anyone with the link", and try again.';
  }
  if (msg.includes('empty body')) {
    return 'Google Drive returned an empty response. Please try again in a moment.';
  }
  return 'Could not download the file from Google Drive. Please try again in a moment.';
}

/**
 * Translate a {@link GeminiError} to one user-safe English sentence.
 *
 * Decision matrix:
 * - 504 → "took longer than expected, try smaller file"
 * - 429 → "rate-limited, wait a moment"
 * - message contains "malformed"/"parse"/"schema"/"json" → "couldn't read result"
 * - message contains "blocked"/"safety" → "service declined this creative"
 * - default → "service is having issues, try again"
 *
 * @param err - The GeminiError to translate.
 * @returns A user-safe message string.
 */
export function friendlyGeminiMessage(err: GeminiError): string {
  if (err.status === 504) {
    return 'Analysis took longer than expected. Please try a smaller file or try again in a moment.';
  }
  if (err.status === 429) {
    return 'The analysis service is rate-limited right now. Please wait a moment and try again.';
  }
  const msg = err.message.toLowerCase();
  // why: 'json' covers "not valid JSON" path from gemini.ts; the other keywords
  //      catch schema validation, parse failures, and malformed-response cases.
  if (
    msg.includes('malformed') ||
    msg.includes('parse') ||
    msg.includes('schema') ||
    msg.includes('json')
  ) {
    return 'We could not read the analysis result. Please try again.';
  }
  if (msg.includes('blocked') || msg.includes('safety')) {
    return 'The analysis service declined to process this creative. Try a different file.';
  }
  return 'The analysis service is having issues right now. Please try again in a moment.';
}
