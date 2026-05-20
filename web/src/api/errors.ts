/**
 * SPA-side error classes for the analyze API client.
 *
 * Two distinct failure modes:
 *
 * - {@link NetworkError} — the user's connection failed before any HTTP
 *   exchange (DNS, offline, CORS, server down). `fetch()` throws synchronously
 *   on this; we wrap so the UI layer can identify and message correctly.
 * - {@link ApiError} — HTTP request reached the server but came back 4xx/5xx.
 *   `.message` is already a user-safe string (the Worker's friendly mapper
 *   produces it); the UI displays it verbatim.
 *
 * @packageDocumentation
 */

/** HTTP-level error from the Worker (status + already-user-safe message). */
export class ApiError extends Error {
  /** HTTP status returned by the Worker. */
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

/** Network-level error — fetch threw before reaching the server. */
export class NetworkError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'NetworkError';
  }
}

/**
 * Convert any thrown value into one user-safe sentence.
 *
 * - {@link ApiError} messages are already user-safe (Worker's friendly mapper).
 * - {@link NetworkError} → "could not reach the server".
 * - Anything else → generic fallback.
 *
 * @param err - The thrown value.
 * @returns A single sentence safe to display in the UI verbatim.
 */
export function extractUserMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof NetworkError) {
    return 'Could not reach the server. Check your connection and try again.';
  }
  return 'Something went wrong. Please try again.';
}
