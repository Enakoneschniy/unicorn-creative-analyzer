/**
 * SPA-side HTTP client for the analyze API.
 *
 * Distinguishes three failure modes so the UI can react appropriately:
 *
 * - {@link NetworkError} — `fetch()` threw (connection failed).
 * - {@link ApiError} with non-JSON body — server returned a non-JSON 4xx/5xx
 *   (proxy error page, etc.) — we surface the HTTP code only.
 * - {@link ApiError} with JSON `{ error }` — server's friendly message,
 *   displayed verbatim.
 *
 * @packageDocumentation
 */

import type { AnalyzeResponse, AnalyzeError } from '../types';
import { ApiError, NetworkError } from './errors';

/**
 * Call `POST /api/analyze` with the user-supplied Drive URL.
 *
 * @param url - Drive share URL to analyze.
 * @returns Parsed {@link AnalyzeResponse} on HTTP 200.
 * @throws {NetworkError} If the fetch fails before reaching the server.
 * @throws {ApiError} If the server returns a 4xx/5xx; `.message` is a
 *   user-safe sentence (from the Worker's friendly error mapper) or
 *   `HTTP <status>` if the body wasn't valid JSON.
 */
export async function fetchAnalyze(url: string): Promise<AnalyzeResponse> {
  let response: Response;
  try {
    response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  } catch (cause) {
    // fetch() throws (TypeError) on network failure before any HTTP exchange.
    throw new NetworkError('Network failure before response', { cause });
  }

  let body: AnalyzeResponse | AnalyzeError | undefined;
  try {
    body = (await response.json()) as AnalyzeResponse | AnalyzeError;
  } catch {
    // Non-JSON body (proxy error page, etc.) — surface the HTTP code only.
    throw new ApiError(response.status, `HTTP ${response.status}`);
  }

  if (!response.ok) {
    const serverMessage =
      body && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `HTTP ${response.status}`;
    throw new ApiError(response.status, serverMessage);
  }

  return body as AnalyzeResponse;
}
