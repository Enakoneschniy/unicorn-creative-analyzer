// why: type-only import from the Worker schema so the SPA and the API agree on
//      the response shape. import type { ... } is erased at build time — no Zod
//      or Worker code lands in the browser bundle.
export type { AnalyzeResponse } from '../../src/schema';

export interface AnalyzeError {
  error: string;
  details?: unknown;
}
