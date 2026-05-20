/**
 * Worker environment bindings.
 *
 * Mirrors what wrangler.toml declares — Cloudflare's runtime passes this shape
 * as the second arg to `fetch(request, env)`. Keeping the interface centralised
 * makes future binding additions (KV, Durable Object, Queue) easy to track.
 *
 * @packageDocumentation
 */

/**
 * Bindings available to the Worker at runtime.
 *
 * - `ASSETS` — Static Assets fetcher (serves the built SPA from `dist/`).
 * - `GEMINI_API_KEY` — Secret, set via `wrangler secret put GEMINI_API_KEY`
 *   in production and via `.dev.vars` in development.
 */
export interface Env {
  ASSETS: Fetcher;
  GEMINI_API_KEY: string;
}
