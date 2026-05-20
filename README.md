# Unicorn Creative Analyzer

Internal tool for analyzing dating-vertical advertising creatives (images and short videos) from public Google Drive links. The Worker downloads the file, sends it to Gemini, returns structured person parameters + transcript.

## Stack

- **Cloudflare Worker** (TypeScript) — single Worker serves both `/api/*` and the static frontend via Static Assets binding. One deploy, one URL, no CORS, no separate Pages project.
- **Gemini API** (`gemini-2.0-flash`) with structured output (`responseSchema`).
- **Zod** for input validation and Gemini response shape.
- Vanilla HTML/CSS/JS frontend — kept minimal on purpose.

## Local development

1. Install deps:
   ```
   npm install
   ```
2. Copy env template and fill in your Gemini key:
   ```
   cp .dev.vars.example .dev.vars
   # edit .dev.vars → GEMINI_API_KEY=...
   ```
3. Start dev server (Worker + static assets on one port):
   ```
   npm run dev
   ```
   Wrangler will print a local URL (typically `http://localhost:8787`).

## Deploy

```
npm run deploy
```

First deploy will prompt for Cloudflare login. The deployed URL is printed at the end (`*.workers.dev` by default).

Set the production secret once:

```
npm run secret:gemini
# or: npx wrangler secret put GEMINI_API_KEY
```

## API

`POST /api/analyze` → `{ url: string }`
Returns `{ person: {...} | null, transcript: string | null }` (shape defined in [`src/schema.ts`](src/schema.ts)).

`GET /api/health` → liveness check.

## Architecture decisions

_(to be filled)_

## How AI tools were used

_(to be filled)_

## What I'd do next with 5 more hours

_(to be filled)_
