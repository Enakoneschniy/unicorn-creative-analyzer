/**
 * Domain layer — input validation for `POST /api/analyze`.
 *
 * Validates that the supplied URL is a Google Drive share link before any
 * adapter touches it. Defence-in-depth: extractFileId in the Drive adapter
 * does a deeper structural check, but this Zod refinement closes the gap
 * between the declared validation boundary and the actual constraint.
 *
 * @packageDocumentation
 */

import { z } from 'zod';

/**
 * Zod schema for the request body of `POST /api/analyze`.
 *
 * Accepts only URLs whose hostname is `drive.google.com` or
 * `drive.usercontent.google.com`. Any other scheme (`ftp://`, `data:`, ...)
 * or hostname is rejected at the boundary with HTTP 400.
 *
 * @example
 * ```ts
 * const parsed = analyzeRequestSchema.safeParse(await request.json());
 * if (!parsed.success) return jsonError(400, 'Please paste a valid Drive URL.');
 * ```
 */
export const analyzeRequestSchema = z.object({
  url: z
    .string()
    .url()
    .refine(
      (u) => {
        try {
          const parsed = new URL(u);
          // why: https-only — ftp/data/file URLs with a Drive hostname are
          //      nonsensical and shouldn't reach the adapter.
          if (parsed.protocol !== 'https:') return false;
          return (
            parsed.hostname === 'drive.google.com' ||
            parsed.hostname === 'drive.usercontent.google.com'
          );
        } catch {
          return false;
        }
      },
      { message: 'URL must be an https Google Drive share link.' },
    ),
});

/** Static type of an analyze request body. */
export type AnalyzeRequestInput = z.infer<typeof analyzeRequestSchema>;
