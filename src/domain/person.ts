/**
 * Domain layer — the canonical contract for a "person in focus" inside an
 * advertising creative, plus the analyze response that wraps it.
 *
 * **Single source of truth.** {@link PERSON_FIELDS} drives the Zod schema in
 * this file, the Gemini `responseSchema` in {@link "../adapters/gemini"}, and
 * the system instruction in {@link "./prompt"}. Renaming a field is a one-line
 * change.
 *
 * @packageDocumentation
 */

import { z } from 'zod';

/**
 * The seven attributes Gemini extracts for the person in focus.
 *
 * Fields are marketer-relevant placeholders until the customer confirms the
 * canonical list. Order matters for the Gemini prompt: the system instruction
 * joins this tuple to enumerate fields in a stable order.
 */
export const PERSON_FIELDS = [
  'gender',
  'age_range',
  'ethnicity',
  'hair_color',
  'body_type',
  'expression',
  'setting',
] as const;

/** A single field name from {@link PERSON_FIELDS}. */
export type PersonField = (typeof PERSON_FIELDS)[number];

/**
 * Zod shape: each field is `string | null` per decision D-08.
 *
 * `Object.fromEntries` widens keys to `string`; the cast restores the per-field
 * literal shape required by `z.object()` under `strict` + `noUncheckedIndexedAccess`.
 */
const personShape = Object.fromEntries(
  PERSON_FIELDS.map((field) => [field, z.string().nullable()]),
) as { [K in PersonField]: z.ZodNullable<z.ZodString> };

/**
 * Zod schema for the person object.
 *
 * The whole object is nullable — if no person is the focus of the creative,
 * the response carries `person: null` rather than an object with all-null fields
 * (rule 2 of the system instruction).
 */
export const personSchema = z.object(personShape).nullable();

/**
 * Top-level Zod schema for `POST /api/analyze` responses.
 *
 * Shape: `{ person: PersonRecord | null, transcript: string | null }`. Used as
 * the runtime validation boundary after Gemini returns; mirrors the structure
 * passed to Gemini as `responseSchema` (see `geminiResponseSchema`).
 */
export const analyzeResponseSchema = z.object({
  person: personSchema,
  transcript: z.string().nullable(),
});

/** Static type of an analyze response. Exported for shared use across Worker and SPA. */
export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;
