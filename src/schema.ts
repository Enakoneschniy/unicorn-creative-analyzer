import { z } from 'zod';

// ─── 1. Single source of truth for the 7 person fields (D-06, D-07) ──────────
// why: all downstream consumers (Zod schema, Gemini responseSchema, system
//      instruction) derive from this one const, so a field rename is one-line.
export const PERSON_FIELDS = [
  'gender',
  'age_range',
  'ethnicity',
  'hair_color',
  'body_type',
  'expression',
  'setting',
] as const;

export type PersonField = (typeof PERSON_FIELDS)[number];

// ─── 2. Zod personSchema derived from PERSON_FIELDS (D-08: string | null) ────
// why: Object.fromEntries widens keys to string; cast restores the per-field
//      literal shape required by z.object() under strict + noUncheckedIndexedAccess.
const personShape = Object.fromEntries(
  PERSON_FIELDS.map((field) => [field, z.string().nullable()]),
) as { [K in PersonField]: z.ZodNullable<z.ZodString> };

// why: nullable() on the whole object encodes D-04 rule 2 — if no person is in
//      focus, person is null rather than an object with all-null fields.
export const personSchema = z.object(personShape).nullable();

// ─── 3. Top-level analyzeResponseSchema ──────────────────────────────────────
export const analyzeResponseSchema = z.object({
  person: personSchema,
  transcript: z.string().nullable(),
});

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;

// ─── 4. geminiResponseSchema — plain JSON, passed verbatim to Gemini ─────────
// why: Gemini structured-output uses OpenAPI-3-like type literals in UPPERCASE
//      ('OBJECT', 'STRING', etc.). Using 'as const' prevents TypeScript from
//      widening these to string, which would require a cast at every call site
//      in gemini.ts where the type shape is validated.
// why: [...PERSON_FIELDS] spreads the readonly tuple into a mutable string[]
//      as required by JSON serialisation — the original const is not mutated.
const personProperties = Object.fromEntries(
  PERSON_FIELDS.map((field) => [field, { type: 'STRING' as const, nullable: true }]),
);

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

// ─── 5. SYSTEM_INSTRUCTION (D-02, D-04, D-05, ANL-03) ───────────────────────
// why: prompt references PERSON_FIELDS so the customer's eventual field rename
//      is one-line — the instruction text updates automatically.
export const SYSTEM_INSTRUCTION = `You are a visual-content analyst for a performance-marketing team reviewing dating-vertical ad creatives.

You will receive a single image or short video and must return JSON matching the provided response schema.

# Rules

1. **Analyze only the person in focus.** A creative may show multiple people — a main subject and background figures, passers-by, or extras. Describe only the main subject (the person the creative is about). Ignore everyone else.

2. **If no person is the focus of the creative, return person: null.** This includes pure-product shots, scenery, text-only creatives, and creatives where humans appear only incidentally in the background. A voice-over with no on-screen person still returns person: null; transcript may still be non-null.

3. **Transcript: return spoken speech in the original language.** Do not translate. If the audio contains music only, ambient sound only, or silence, return transcript: null. For images, transcript is always null.

4. **Prefer null over a wrong guess.** For any individual person field where the visual evidence is ambiguous or insufficient (e.g. hair obscured by a hat, ethnicity not visually determinable, body type cropped out of frame), return null for that field rather than guessing. A field-level null is correct and expected when the creative does not show the attribute.

# Person fields

The person object must contain exactly these ${PERSON_FIELDS.length} string-or-null fields: ${PERSON_FIELDS.join(', ')}.

Output only the JSON object matching the response schema. No prose, no markdown, no explanation.`;

// ─── 6. analyzeRequestSchema (preserved — src/index.ts imports this) ─────────
// why: z.string().url() accepts any scheme (ftp://, data:, etc.). The .refine()
//      closes the gap between the validation boundary and the actual constraint —
//      only drive.google.com and drive.usercontent.google.com are valid inputs.
//      Failures downstream at extractFileId still return 400, but this surfaces
//      a clearer message at the Zod layer and adds defense-in-depth.
export const analyzeRequestSchema = z.object({
  url: z
    .string()
    .url()
    .refine(
      (u) => {
        try {
          const h = new URL(u).hostname;
          return h === 'drive.google.com' || h === 'drive.usercontent.google.com';
        } catch {
          return false;
        }
      },
      { message: 'URL must be a Google Drive share link.' },
    ),
});

export type AnalyzeRequestInput = z.infer<typeof analyzeRequestSchema>;
