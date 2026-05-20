import type { AnalyzeResponse, AnalyzeError } from './types';

/**
 * Wraps a single fetch to /api/analyze. Returns the parsed body on success.
 * Throws an Error whose `.message` is already a user-safe string — UI layers
 * should display it verbatim. Internal classification lives in `extractUserMessage`.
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
    // why: fetch() throws (TypeError) on network failure before any HTTP
    //      exchange. Wrap so the catch in App.tsx can identify it.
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

/**
 * Convert any thrown value into a single user-safe sentence.
 * - ApiError messages are already user-safe (set by the Worker's friendly mapper).
 * - NetworkError = the user's connection or the dev server died.
 * - Anything else = unexpected; show a generic fallback.
 */
export function extractUserMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof NetworkError) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}

/* ─── Custom error types ──────────────────────────────────────────────────── */

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

export class NetworkError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'NetworkError';
  }
}
