/**
 * Cloudflare Worker entry point — request router.
 *
 * Routes:
 * - `GET  /api/health`  — liveness probe
 * - `POST /api/analyze` — analyze pipeline (see {@link handleAnalyze})
 * - `*`                 — fall through to Static Assets (serves the built SPA)
 *
 * Everything else lives in dedicated layers:
 * - business orchestration → `handlers/`
 * - external integrations → `adapters/`
 * - business types        → `domain/`
 * - error translation     → `errors/`
 *
 * Keep this file thin — adding logic here is a smell.
 *
 * @packageDocumentation
 */

import type { Env } from './env';
import { handleAnalyze } from './handlers/analyze';
import { jsonError } from './errors/http';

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
    // env.ASSETS is bound in wrangler.toml — it serves files from ./dist.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
