---
phase: 01-analyze-pipeline
plan: "01"
subsystem: schema
tags: [schema, zod, gemini, single-source-of-truth]
dependency_graph:
  requires: []
  provides: [PERSON_FIELDS, personSchema, analyzeResponseSchema, geminiResponseSchema, SYSTEM_INSTRUCTION, analyzeRequestSchema]
  affects: [src/gemini.ts, src/index.ts]
tech_stack:
  added: []
  patterns: [PERSON_FIELDS-driven-derivation, hand-written-JSON-schema]
key_files:
  created: []
  modified:
    - src/schema.ts
decisions:
  - "Hand-written geminiResponseSchema (no zod-to-json-schema dep): schema is 7 fields, a two-line Object.fromEntries map eliminates duplication risk; zero new deps keeps stack lean."
  - "PERSON_FIELDS const at top of file drives all three consumers (Zod object shape, Gemini JSON properties map, SYSTEM_INSTRUCTION interpolation) — single edit propagates everywhere."
metrics:
  duration_minutes: 12
  completed: "2026-05-20T16:44:15Z"
  tasks_completed: 1
  tasks_total: 1
  files_changed: 1
---

# Phase 01 Plan 01: Schema Single Source of Truth — Summary

**One-liner:** PERSON_FIELDS const drives Zod schema, hand-written Gemini responseSchema JSON, and SYSTEM_INSTRUCTION text for 7 snake_case person-analysis fields.

---

## What Was Built

`src/schema.ts` was rewritten from a placeholder Zod file into the canonical contract for the analyze pipeline. The 7 person field names live in one `PERSON_FIELDS as const` tuple; all downstream artefacts derive from it programmatically.

### The 7 Fields (final list, snake_case, per D-06)

```
gender, age_range, ethnicity, hair_color, body_type, expression, setting
```

### Hand-written vs zod-to-json-schema (D-07 resolution)

Chose **hand-written** `geminiResponseSchema` built via `Object.fromEntries(PERSON_FIELDS.map(...))`.

Reason: the schema is 7 fields — a two-line map is all that's needed to derive the properties object. Adding `zod-to-json-schema` would be a new runtime/devDep (~10 lines of output), lockfile churn, and an extra architecture-section entry in the README. The existing codebase pattern is zero-dep where possible (`drive.ts` uses plain `fetch`). ANL-05's single-source requirement is satisfied without the library because both Zod and Gemini consumers read from `PERSON_FIELDS` directly.

---

## SYSTEM_INSTRUCTION (verbatim)

Used as `systemInstruction.parts[0].text` in the Gemini `generateContent` request (Plan 02).

```
You are a visual-content analyst for a performance-marketing team reviewing dating-vertical ad creatives.

You will receive a single image or short video and must return JSON matching the provided response schema.

# Rules

1. **Analyze only the person in focus.** A creative may show multiple people — a main subject and background figures, passers-by, or extras. Describe only the main subject (the person the creative is about). Ignore everyone else.

2. **If no person is the focus of the creative, return person: null.** This includes pure-product shots, scenery, text-only creatives, and creatives where humans appear only incidentally in the background. A voice-over with no on-screen person still returns person: null; transcript may still be non-null.

3. **Transcript: return spoken speech in the original language.** Do not translate. If the audio contains music only, ambient sound only, or silence, return transcript: null. For images, transcript is always null.

4. **Prefer null over a wrong guess.** For any individual person field where the visual evidence is ambiguous or insufficient (e.g. hair obscured by a hat, ethnicity not visually determinable, body type cropped out of frame), return null for that field rather than guessing. A field-level null is correct and expected when the creative does not show the attribute.

# Person fields

The person object must contain exactly these 7 string-or-null fields: gender, age_range, ethnicity, hair_color, body_type, expression, setting.

Output only the JSON object matching the response schema. No prose, no markdown, no explanation.
```

---

## PERSON_FIELDS Location

`src/schema.ts` line 8 (after the import):

```typescript
export const PERSON_FIELDS = [
  'gender',
  'age_range',
  'ethnicity',
  'hair_color',
  'body_type',
  'expression',
  'setting',
] as const;
```

Plan 02 and Plan 03 reviewers: this const is at the top of the file, lines 8–16.

---

## Exports Summary

| Export | Type | Purpose |
|--------|------|---------|
| `PERSON_FIELDS` | `readonly string[]` | Single source for 7 field names |
| `PersonField` | type alias | Union of the 7 field literals |
| `personSchema` | `z.ZodNullable<z.ZodObject<...>>` | Zod validator — person object or null |
| `analyzeResponseSchema` | `z.ZodObject<...>` | Top-level response shape |
| `AnalyzeResponse` | inferred type | Used by `src/index.ts` and `src/gemini.ts` |
| `geminiResponseSchema` | plain JSON object | Passed verbatim as `responseSchema` to Gemini |
| `SYSTEM_INSTRUCTION` | `string` | Passed as `systemInstruction.parts[0].text` |
| `analyzeRequestSchema` | `z.ZodObject<...>` | Preserved — validates `{ url: string }` |
| `AnalyzeRequestInput` | inferred type | Preserved — used by `src/index.ts` |

---

## Deviations from Plan

None — plan executed exactly as written.

---

## Task Commits

| Task | Description | Commit |
|------|-------------|--------|
| 1 | Rewrite src/schema.ts with PERSON_FIELDS + derived schemas + SYSTEM_INSTRUCTION | `3303f83` |

---

## Self-Check

- [x] `src/schema.ts` exists and contains all required exports
- [x] `npx tsc --noEmit` exits 0 (strict + noUncheckedIndexedAccess)
- [x] All 7 snake_case fields present; old camelCase fields absent
- [x] `PERSON_FIELDS` appears 5+ times (drives Zod, Gemini JSON, SYSTEM_INSTRUCTION)
- [x] `geminiResponseSchema` uses uppercase Gemini type literals (`'OBJECT'`, `'STRING'`)
- [x] No `zod-to-json-schema` in `package.json`
- [x] Commit `3303f83` exists

## Self-Check: PASSED
