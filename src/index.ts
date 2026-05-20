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
    return jsonError(400, 'Invalid JSON body');
  }

  const parsed = analyzeRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonError(400, 'Invalid request', parsed.error.flatten());
  }

  try {
    const file = await downloadFromDrive(parsed.data.url);
    const result = await analyzeWithGemini(file, env.GEMINI_API_KEY);
    return Response.json(result);
  } catch (err) {
    if (err instanceof DriveError) {
      console.warn('analyze.drive_error', { message: err.message, status: err.status });
      return jsonError(err.status, err.message);
    }
    if (err instanceof GeminiError) {
      console.warn('analyze.gemini_error', { message: err.message, status: err.status });
      return jsonError(err.status, err.message);
    }
    console.error('analyze.error', err);
    return jsonError(500, err instanceof Error ? err.message : 'Unknown error');
  }
}

function jsonError(status: number, message: string, details?: unknown): Response {
  return new Response(JSON.stringify({ error: message, details }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}
