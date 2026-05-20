/**
 * Domain layer — system instruction for the analyze pipeline.
 *
 * The four rules encoded here are business rules from the assignment brief,
 * not Gemini-specific quirks. Future model swaps re-use this text as-is.
 *
 * @packageDocumentation
 */

import { PERSON_FIELDS } from './person';

/**
 * Prompt passed to Gemini as `systemInstruction.parts[].text`.
 *
 * The instruction encodes four rules:
 *
 * 1. Analyze only the person in focus (ignore background figures).
 * 2. If no person is the focus, return `person: null`.
 * 3. Transcript: spoken speech in the original language; `null` for music-only,
 *    silence, or images.
 * 4. Prefer field-level `null` over a wrong guess.
 *
 * The field list is interpolated from {@link PERSON_FIELDS} so a domain rename
 * propagates automatically.
 *
 * @example
 * ```ts
 * const body = {
 *   systemInstruction: { parts: [{ text: SYSTEM_INSTRUCTION }] },
 *   contents: [...],
 *   generationConfig: { responseSchema: geminiResponseSchema },
 * };
 * ```
 */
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
