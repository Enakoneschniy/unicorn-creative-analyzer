/**
 * Handler — `POST /api/analyze` orchestrator.
 *
 * The thin glue between input validation (domain), file ingestion (drive
 * adapter), AI analysis (gemini adapter), and error translation (errors layer).
 * Holds no logic of its own — every step is owned by a layer below.
 *
 * @packageDocumentation
 */

import type { Env } from '../env';
import { analyzeRequestSchema } from '../domain/request';
import { downloadFromDrive } from '../adapters/drive';
import { analyzeWithGemini } from '../adapters/gemini';
import { jsonError, mapErrorToResponse } from '../errors/http';

/**
 * Handle a `POST /api/analyze` request end-to-end.
 *
 * Pipeline:
 *
 * 1. Parse JSON body — return 400 on malformed JSON.
 * 2. Zod-validate the `{ url }` shape — return 400 with a static message on
 *    failure (Zod issue detail goes to `console.warn`, never the client).
 * 3. Download the Drive file — `DriveError` is mapped to a user-safe response.
 * 4. Analyze with Gemini — `GeminiError` is mapped to a user-safe response.
 * 5. Return the validated `{ person, transcript }` JSON.
 *
 * Any unexpected exception is logged at `console.error` and surfaced as a
 * generic 500. Raw upstream messages never reach the client.
 *
 * @param request - Incoming `POST /api/analyze` request.
 * @param env - Worker environment (provides `GEMINI_API_KEY`).
 * @returns Either the analyzed JSON or a uniform `{ error }` body.
 */
export async function handleAnalyze(request: Request, env: Env): Promise<Response> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return jsonError(400, 'Please send a JSON body with a Drive URL.');
  }

  const parsed = analyzeRequestSchema.safeParse(raw);
  if (!parsed.success) {
    // why: raw Zod flatten leaks field paths and tag strings to the UI;
    //      a static sentence is enough since the only field is `url`.
    console.warn('analyze.input_invalid', { issues: parsed.error.flatten() });
    return jsonError(400, 'Please paste a valid Google Drive share URL.');
  }

  try {
    const file = await downloadFromDrive(parsed.data.url);
    const result = await analyzeWithGemini(file, env.GEMINI_API_KEY);
    return Response.json(result);
  } catch (err) {
    return mapErrorToResponse(err);
  }
}
