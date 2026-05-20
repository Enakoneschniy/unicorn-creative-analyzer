<!-- GSD:project-start source:PROJECT.md -->
## Project

**Unicorn Creative Analyzer**

An internal performance-marketing tool for Unicorn Pro's dating-vertical team. A marketer pastes a public Google Drive URL for an ad creative (image or short video), the backend downloads it, sends it to Gemini, and returns a structured analysis: parameters of the person in focus (table) and a transcript of any speech (videos only).

Built as a paid technical assessment for Unicorn Pro — deliverables are a public URL, a GitHub repo, and a README. The user-visible deadline is **2026-05-22 EOD**, with a stated effort budget of ~5–6 hours.

**Core Value:** **Given a public Drive URL of one of the 6 reference creatives, the tool must return a well-formed `{ person, transcript }` JSON within a single click.** If everything else is rough, this end-to-end path must work cleanly on all 6 test files.

### Constraints

- **Tech stack**: Cloudflare Workers (TypeScript strict + `noUncheckedIndexedAccess`), Zod for validation, React 19 + Vite for the SPA (per the customer's "modern framework" requirement), Gemini 2.5 Flash. Native `fetch` everywhere — no Gemini SDK.
- **Timeline**: 2026-05-22 EOD.
- **Budget**: €250 fixed. No third-party paid services beyond Gemini API + Cloudflare free tier.
- **Memory**: Worker memory budget — 100 MB hard cap on downloaded file size.
- **Secrets**: `GEMINI_API_KEY` only via `wrangler secret` and `.dev.vars` (gitignored). Never committed.
- **Deliverable shape**: Public URL + GitHub repo + README with 3 mandatory sections.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->
## Technology Stack

- **Backend** — Cloudflare Worker (TypeScript strict + `noUncheckedIndexedAccess`); single Worker serves both `/api/*` and the SPA via the Static Assets binding.
- **Frontend** — React 19 + Vite + TypeScript; built into `dist/` by `npm run build`.
- **Validation** — Zod 3 at every external trust boundary (incoming HTTP body, Gemini response).
- **AI** — Google Gemini 2.5 Flash via native `fetch` (no SDK); Files API for video, structured output via `responseSchema`.
- **Quality** — ESLint 9 (flat config) + Prettier + JSDoc + TypeDoc + Vitest (114 tests across worker + SPA).
- **CI/CD** — GitHub Actions verifies (`format` / `lint` / `type-check` / `test` / `build`) on every push and PR; Cloudflare Workers Builds deploys from `main` via the GitHub integration.
- **Toolchain** — Node 22+ LTS pinned via `.nvmrc`, Wrangler 4, pnpm-free (plain `npm ci`).
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

- **TypeScript strict + `noUncheckedIndexedAccess`** — every array index returns `T | undefined`; guard all subscripts.
- **No `any`** — if unavoidable, add a `// why:` comment explaining the exception.
- **Structured `console.log`** — always pass a string event key plus a plain-object payload: `console.log('module.event', { key: value })`. Never interpolate values into the key string.
- **Single-source-of-truth for `PERSON_FIELDS`** — all downstream consumers (Zod schema, Gemini responseSchema, system instruction) derive from the const in `src/domain/person.ts`. Do not duplicate field names elsewhere.
- **No SDK for Gemini** — use `fetch` directly against the REST API. Keep the implementation in `src/adapters/gemini.ts`.
- **Single Gemini call per analysis** — upload once, poll if needed, call `generateContent` once. No retry loops or multi-pass strategies.
- **Env vars via Wrangler only** — `GEMINI_API_KEY` via `wrangler secret` / `.dev.vars`. No `process.env` reads; the Worker runtime passes secrets through the `Env` binding.
- **ESLint 9 (flat config) + Prettier** — `eslint.config.mjs` covers `src/**` (Workers runtime globals) and `web/src/**` (React + DOM globals). Run `npm run lint` / `npm run format:check` locally; both also run on every push and PR in CI.
- **JSDoc on every exported symbol** — TypeDoc generation (`npm run docs`) renders cleanly off the result.
- **Tests live next to the code** — `*.test.ts` / `*.test.tsx`; one Vitest config with two projects (node for Worker, happy-dom for SPA).
- **Atomic commits** — Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `refactor:`, `style:`, `test:`, `ci:`); each commit leaves the repo `npm test` + `npm run build`-green.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Backend is organised in four explicit layers under `src/`, with the dependency graph flowing **inward only** (handlers → adapters → domain). The domain layer compiles without touching HTTP, Gemini, or any external integration.

```
src/
├── index.ts                  Worker fetch entry — router only, no business logic
├── env.ts                    Env binding shape (ASSETS, GEMINI_API_KEY)
├── handlers/
│   └── analyze.ts            POST /api/analyze orchestrator
├── domain/                   Pure business types — no HTTP, no Gemini
│   ├── person.ts             PERSON_FIELDS const + Zod schemas + AnalyzeResponse type
│   ├── prompt.ts             SYSTEM_INSTRUCTION (derives from PERSON_FIELDS)
│   └── request.ts            analyzeRequestSchema (input validation, https + Drive host)
├── adapters/                 External integrations + their domain error classes
│   ├── drive.ts              Drive download (interstitial fallback + magic-bytes sniff)
│   └── gemini.ts             Files API + polling + generateContent + responseSchema
└── errors/
    └── http.ts               jsonError + mapErrorToResponse + friendly{Drive,Gemini}Message
```

Frontend mirrors the same separation:

```
web/src/
├── components/   AnalyzeForm, PersonTable, TranscriptBlock
├── api/          client.ts (fetchAnalyze) + errors.ts (ApiError, NetworkError, extractUserMessage)
├── App.tsx       page layout + status state machine
├── types.ts      type-only AnalyzeResponse from src/domain/person
└── styles.css    design system (CSS custom properties, 640 px breakpoint)
```

**Rule of thumb:** new code should land in the layer whose responsibility it owns. New domain types in `domain/`; new external integration in `adapters/` with its own error class; new HTTP endpoint in `handlers/` calling existing adapters. The router in `index.ts` stays thin.
<!-- GSD:architecture-end -->

<!-- GSD:skills-start source:skills/ -->
## Project Skills

No project skills found. Add skills to any of: `.claude/skills/`, `.agents/skills/`, `.cursor/skills/`, or `.github/skills/` with a `SKILL.md` index file.
<!-- GSD:skills-end -->

<!-- GSD:workflow-start source:GSD defaults -->
## GSD Workflow Enforcement

Before using Edit, Write, or other file-changing tools, start work through a GSD command so planning artifacts and execution context stay in sync.

Use these entry points:
- `/gsd-quick` for small fixes, doc updates, and ad-hoc tasks
- `/gsd-debug` for investigation and bug fixing
- `/gsd-execute-phase` for planned phase work

Do not make direct repo edits outside a GSD workflow unless the user explicitly asks to bypass it.
<!-- GSD:workflow-end -->



<!-- GSD:profile-start -->
## Developer Profile

> Profile not yet configured. Run `/gsd-profile-user` to generate your developer profile.
> This section is managed by `generate-claude-profile` -- do not edit manually.
<!-- GSD:profile-end -->
