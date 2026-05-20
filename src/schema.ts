import { z } from 'zod';

// TODO: уточнить точный список 7 параметров з фінального тексту тесту.
// Placeholder поля нижче — приклад, замінити коли отримаємо повний перелік.
export const personSchema = z
  .object({
    gender: z.string().nullable(),
    ageRange: z.string().nullable(),
    ethnicity: z.string().nullable(),
    hairColor: z.string().nullable(),
    eyeColor: z.string().nullable(),
    bodyType: z.string().nullable(),
    emotion: z.string().nullable(),
  })
  .nullable();

export const analyzeResponseSchema = z.object({
  person: personSchema,
  transcript: z.string().nullable(),
});

export type AnalyzeResponse = z.infer<typeof analyzeResponseSchema>;

export const analyzeRequestSchema = z.object({
  url: z.string().url(),
});

export type AnalyzeRequestInput = z.infer<typeof analyzeRequestSchema>;
