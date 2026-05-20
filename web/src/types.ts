/**
 * SPA-side shared types.
 *
 * `AnalyzeResponse` is re-exported (type-only) from the Worker's domain layer
 * so the SPA and the API stay in sync without shipping Zod or any backend code
 * to the browser. `import type` is erased at build time.
 *
 * @packageDocumentation
 */

export type { AnalyzeResponse } from '../../src/domain/person';

/** Shape of the uniform error body returned by the Worker on 4xx/5xx. */
export interface AnalyzeError {
  error: string;
}
