# Phase 1: Analyze Pipeline - Pattern Map

**Mapped:** 2026-05-20
**Files analyzed:** 3 new/modified files
**Analogs found:** 3 / 3

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `src/gemini.ts` | service | request-response (external API) | `src/drive.ts` | exact — same role (external API client), same data flow (fetch → parse → typed return), same module shape |
| `src/schema.ts` | model / config | transform | `src/schema.ts` itself (refactor) | n/a — in-place refactor |
| `src/index.ts` | controller | request-response | `src/index.ts` itself (modify) | n/a — in-place modification |

---

## Pattern Assignments

### `src/gemini.ts` (NEW — service, request-response)

**Analog:** `src/drive.ts`

**Top-level constants pattern** (drive.ts lines 10-17):
```typescript
const FILE_ID_PATTERNS: RegExp[] = [ ... ];
const MAX_BYTES = 100 * 1024 * 1024;
const USER_AGENT = 'Mozilla/5.0 (compatible; CreativeAnalyzer/1.0)';
```
Copy this shape: declare module-level constants (model name, API base URL, polling interval/max attempts) before any exports.

**Error class pattern** (drive.ts lines 26-33):
```typescript
export class DriveError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    this.name = 'DriveError';
  }
}
```
`GeminiError` must be structurally identical — same `readonly status: number`, same default `502`, same `this.name` assignment. The `handleAnalyze` catch block in `src/index.ts` matches on `instanceof` and reads `.status` — the shape must be compatible.

**Exported async function pattern** (drive.ts lines 43-71):
```typescript
export async function downloadFromDrive(rawUrl: string): Promise<DriveFile> {
  const fileId = extractFileId(rawUrl);
  if (!fileId) throw new DriveError('...', 400);
  console.log('drive.start', { fileId });

  const initial = await fetch(downloadUrl, { headers: { 'User-Agent': USER_AGENT } });
  console.log('drive.initial', { status: initial.status, ... });

  if (!initial.ok) {
    throw new DriveError(`Drive returned ${initial.status} on initial request`, 502);
  }
  ...
}
```
`analyzeWithGemini(file: DriveFile, apiKey: string): Promise<AnalyzeResponse>` must follow the same shape: validate input first, log start event, call fetch, check `!response.ok`, log done event, return typed value.

**Structured log pattern** (drive.ts lines 46, 54-58, 89, 126-131):
```typescript
console.log('drive.start', { fileId });
console.log('drive.initial', { status: initial.status, contentType: ..., contentLength: ... });
console.log('drive.interstitial.retry', { url: url.toString(), hasCookie: ... });
console.log('drive.done', { sizeBytes: bytes.byteLength, mimeType, sniffed, declared });
```
Pattern: `'namespace.event'` string as first arg, single object literal as second. Apply exactly this pattern with the keys from D-15: `gemini.upload.start`, `gemini.upload.done`, `gemini.poll.attempt`, `gemini.generate.start`, `gemini.generate.done`, `gemini.parse.fail`.

**noUncheckedIndexedAccess guard pattern** (drive.ts lines 160-161):
```typescript
const brand = String.fromCharCode(v[8] ?? 0, v[9] ?? 0, v[10] ?? 0, v[11] ?? 0);
```
And at lines 75-77:
```typescript
if (actionMatch && actionMatch[1]) return actionMatch[1];
```
Any array or Uint8Array index access, or regex match group access, must use `?? fallback` or an explicit truthiness guard. TypeScript strict + `noUncheckedIndexedAccess` will reject bare `arr[i]` without a guard.

**Fetch error check pattern** (drive.ts lines 60-63, 102-103):
```typescript
if (!initial.ok) {
  throw new DriveError(`Drive returned ${initial.status} on initial request`, 502);
}
```
Every `fetch()` call must be followed immediately by an `if (!response.ok)` throw. Do not proceed to `.json()` or `.arrayBuffer()` on a non-ok response.

---

### `src/schema.ts` (MODIFY — model/config, transform)

**Analog:** `src/schema.ts` itself — this is an in-place refactor.

**Current Zod object pattern** (schema.ts lines 1-28 — full file):
```typescript
import { z } from 'zod';

export const personSchema = z
  .object({
    gender: z.string().nullable(),
    ageRange: z.string().nullable(),
    // ...7 fields total
  })
  .nullable();

export const analyzeResponseSchema = z.object({
  person: personSchema,
  transcript: z.string().nullable(),
});

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
```
Keep this structure. Required changes per D-06/D-07/D-08:
1. Rename fields to snake_case matching D-06: `gender, age_range, ethnicity, hair_color, body_type, expression, setting` (remove `eyeColor`, remove `emotion`, add `expression` and `setting`).
2. Add a `PERSON_FIELDS` const (string array of the 7 field names) — the single source that drives both the prompt builder and the Gemini `responseSchema` literal.
3. Add a `geminiResponseSchema` export — a plain JSON object literal (OpenAPI-subset) derived from `PERSON_FIELDS`, used as the `responseSchema` property in the Gemini `generateContent` request body. No external lib needed: the schema is small and hand-writing from `PERSON_FIELDS` is a two-line map.

**PERSON_FIELDS const pattern (to add):**
```typescript
export const PERSON_FIELDS = [
  'gender', 'age_range', 'ethnicity', 'hair_color', 'body_type', 'expression', 'setting',
] as const;
```
This const is consumed by: (a) the Zod schema field declarations, (b) the system instruction field list, (c) the Gemini `responseSchema` property map.

---

### `src/index.ts` (MODIFY — controller, request-response)

**Analog:** `src/index.ts` itself — insertion into existing `handleAnalyze`.

**Current DriveError catch pattern** (index.ts lines 51-58):
```typescript
  } catch (err) {
    if (err instanceof DriveError) {
      console.warn('analyze.drive_error', { message: err.message, status: err.status });
      return jsonError(err.status, err.message);
    }
    console.error('analyze.error', err);
    return jsonError(500, err instanceof Error ? err.message : 'Unknown error');
  }
```
Add a parallel `instanceof GeminiError` branch in the same catch block before the generic fallback. The `GeminiError.status` field maps directly to `jsonError`'s first argument — identical to the `DriveError` mapping.

**Import extension pattern** (index.ts lines 1-3):
```typescript
import type { Env } from './types';
import { analyzeRequestSchema } from './schema';
import { downloadFromDrive, DriveError } from './drive';
```
Add `import { analyzeWithGemini, GeminiError } from './gemini';` as a fourth import on the same pattern.

**handleAnalyze insertion point** (index.ts lines 40-49 — the try block body):
```typescript
    const file = await downloadFromDrive(parsed.data.url);
    // Gemini call lands next step — for now expose download metadata...
    return Response.json({ status: 'downloaded', ... });
```
Replace lines 42-49 with:
```typescript
    const file = await downloadFromDrive(parsed.data.url);
    const result = await analyzeWithGemini(file, env.GEMINI_API_KEY);
    return Response.json(result);
```
The `_env: Env` parameter on `handleAnalyze` (line 27) must also be renamed to `env: Env` to make `env.GEMINI_API_KEY` accessible.

---

## Shared Patterns

### Error Class Shape
**Source:** `src/drive.ts` lines 26-33
**Apply to:** `GeminiError` in `src/gemini.ts`
```typescript
export class GeminiError extends Error {
  readonly status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.status = status;
    this.name = 'GeminiError';
  }
}
```
Identical structure to `DriveError` — only class name and `this.name` string differ.

### jsonError Helper
**Source:** `src/index.ts` lines 61-65
**Apply to:** `GeminiError` catch branch in `handleAnalyze`
```typescript
function jsonError(status: number, message: string, details?: unknown): Response {
  return new Response(JSON.stringify({ error: message, details }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
```
Already exists. Do not duplicate. Import or collocate — it is already in scope inside `index.ts`.

### Structured Console Logging
**Source:** `src/drive.ts` — multiple callsites
**Apply to:** All logging in `src/gemini.ts`

Key: `'<module>.<event>'`, value: object literal with the fields relevant to that event. Use `console.log` for happy-path events, `console.warn` for handled errors (as `index.ts:53` does for `drive_error`), `console.error` for unexpected failures.

### noUncheckedIndexedAccess Guards
**Source:** `src/drive.ts` lines 75-77, 160-161
**Apply to:** Any array index, regex match group, or object property access from external JSON in `src/gemini.ts`

Pattern: `value ?? fallback` on every array/match subscript access; explicit truthiness check (`if (arr[0])`) before use when fallback is not appropriate. This is a compiler enforcement — the build will fail without it.

---

## No Analog Found

None. All three files have clear analogs or are self-referential modifications.

---

## Metadata

**Analog search scope:** `src/` (4 files total — drive.ts, index.ts, schema.ts, types.ts)
**Files scanned:** 4
**Pattern extraction date:** 2026-05-20
**No Gemini SDK in package.json** — all Gemini calls are plain `fetch` against `https://generativelanguage.googleapis.com/v1beta/`. Same pattern as `drive.ts` uses native `fetch` against Drive. No import needed beyond what's already in the Workers runtime.
