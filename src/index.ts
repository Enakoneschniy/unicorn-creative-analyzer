import type { Env } from './types';
import { analyzeRequestSchema } from './schema';
import { downloadFromDrive, DriveError } from './drive';
import { analyzeWithGemini, GeminiError } from './gemini';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return Response.json({ status: 'ok', service: 'creative-analyzer' });
    }

    if (url.pathname === '/api/analyze' && request.method === 'POST') {
      return handleAnalyze(request, env);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonError(404, 'Not found');
    }

    // why: anything that is not /api/* falls through to Static Assets.
    // env.ASSETS is bound in wrangler.toml — it serves files from ./public.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function handleAnalyze(request: Request, env: Env): Promise<Response> {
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

/**
 * Map internal errors to user-safe HTTP responses.
 * Technical detail (stack, model names, upstream codes) stays in `console.warn`
 * for `wrangler tail`. The body only carries a sentence the user can act on.
 */
function mapErrorToResponse(err: unknown): Response {
  if (err instanceof DriveError) {
    console.warn('analyze.drive_error', { message: err.message, status: err.status });
    return jsonError(err.status, friendlyDriveMessage(err));
  }
  if (err instanceof GeminiError) {
    console.warn('analyze.gemini_error', { message: err.message, status: err.status });
    return jsonError(err.status, friendlyGeminiMessage(err));
  }
  console.error('analyze.error_unexpected', err);
  return jsonError(500, 'Something went wrong on our side. Please try again.');
}

function friendlyDriveMessage(err: DriveError): string {
  if (err.status === 400) {
    return 'This does not look like a Google Drive share URL. Use a link like https://drive.google.com/file/d/.../view.';
  }
  if (err.status === 413) {
    return 'This file is over the 100 MB limit. Please try a smaller creative.';
  }
  const msg = err.message.toLowerCase();
  if (msg.includes('not be public') || msg.includes('after confirm')) {
    return 'This Drive file is not publicly accessible. Open it in Drive, set sharing to "Anyone with the link", and try again.';
  }
  if (msg.includes('empty body')) {
    return 'Google Drive returned an empty response. Please try again in a moment.';
  }
  return 'Could not download the file from Google Drive. Please try again in a moment.';
}

function friendlyGeminiMessage(err: GeminiError): string {
  if (err.status === 504) {
    return 'Analysis took longer than expected. Please try a smaller file or try again in a moment.';
  }
  if (err.status === 429) {
    return 'The analysis service is rate-limited right now. Please wait a moment and try again.';
  }
  const msg = err.message.toLowerCase();
  if (msg.includes('malformed') || msg.includes('parse') || msg.includes('schema')) {
    return 'We could not read the analysis result. Please try again.';
  }
  if (msg.includes('blocked') || msg.includes('safety')) {
    return 'The analysis service declined to process this creative. Try a different file.';
  }
  return 'The analysis service is having issues right now. Please try again in a moment.';
}

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
