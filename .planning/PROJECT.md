# Unicorn Creative Analyzer

## What This Is

An internal performance-marketing tool for Unicorn Pro's dating-vertical team. A marketer pastes a public Google Drive URL for an ad creative (image or short video), the backend downloads it, sends it to Gemini, and returns a structured analysis: parameters of the person in focus (table) and a transcript of any speech (videos only).

Built as a paid technical assessment for Unicorn Pro — deliverables are a public URL, a GitHub repo, and a README. The user-visible deadline is **2026-05-22 EOD**, with a stated effort budget of ~5–6 hours.

## Core Value

**Given a public Drive URL of one of the 6 reference creatives, the tool must return a well-formed `{ person, transcript }` JSON within a single click.** If everything else is rough, this end-to-end path must work cleanly on all 6 test files.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

- ✓ **DRIVE-01**: Download public Google Drive file from share-URL — verified on all 6 reference creatives (Phase 0)
- ✓ **DRIVE-02**: Detect MIME type via magic-bytes when Drive returns generic content-type — Phase 0
- ✓ **DRIVE-03**: Cloudflare Worker scaffold with Static Assets binding (single deploy, single URL) — Phase 0
- ✓ **ANL-01**: `POST /api/analyze` accepts `{ url }`, validates with Zod, returns `{ person, transcript }` — Phase 1
- ✓ **ANL-02**: Single Gemini call (Files API + structured output) returns both person params and transcript — Phase 1
- ✓ **ANL-03**: Prompt enforces rules — only person *in focus*, ignore background figures — Phase 1 (SYSTEM_INSTRUCTION rule 1)
- ✓ **ANL-04**: Null person when nobody in frame; null transcript for image/silence; transcript in original language — Phase 1 (verified on 6 reference creatives, image probe → transcript:null)
- ✓ **ANL-05**: Single-source `PERSON_FIELDS` const drives Zod + Gemini `responseSchema` + system instruction — Phase 1
- ✓ **UI-01**: React 19 + Vite SPA renders person params as a table and transcript on a dark code surface; loading / error / empty / success states; raw JSON in a collapsible `<details>` — Phase 2
- ✓ **QUAL-01**: Layered architecture (`handlers/` · `domain/` · `adapters/` · `errors/`) with strict dependency flow inward — Phase 2.5
- ✓ **QUAL-02**: 114 Vitest unit tests covering domain Zod schemas, Drive helpers, Gemini schema/mappers + adapter integration, handler integration, error translation, SPA API client + components — Phase 2.5
- ✓ **QUAL-03**: ESLint 9 (flat config) + Prettier + JSDoc on every export + TypeDoc generation — Phase 2.5
- ✓ **QUAL-04**: GitHub Actions verify pipeline (format → lint → type-check → test → build) on every push and PR to `main` — Phase 2.5

### Active

<!-- Current scope. Building toward these. -->

- [ ] **SHIP-01**: Public URL on Cloudflare with `GEMINI_API_KEY` set as a Wrangler secret in production — initial deploy live at `unicorn-creative-analyzer.ceo-63e.workers.dev`; pending auto-deploy via Cloudflare → GitHub integration on `main` push
- [ ] **SHIP-02**: README covers architecture decisions, AI tool usage, "what next with +5 hours", per-file test results — first draft committed; final pass updates the test-result table against the production URL after auto-deploy
- [ ] **SHIP-03**: All 6 reference creatives analyzed end-to-end against the **deployed** URL; any failures documented honestly in the README

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- Auth / user accounts — internal tool, anonymous use; assignment doesn't require it
- File upload UI — Drive URL is the explicit input; matches existing team workflow
- Multiple creatives per request — assignment asks for single-URL flow
- Custom frame extraction for video — assignment explicitly says Gemini handles this
- Caching / DB persistence — single-shot tool; no measurable value at MVP
- Multi-language transcript translation — assignment says return in original language
- Production observability (Sentry, structured metrics) — over-engineering for a test; `console.log` + `wrangler tail` is enough
- E2E browser tests (Playwright suite) — out of time budget; covered by the 6 reference file pass against the deployed URL

## Context

- **Assignment phrasing**: «краще зробити меншу частину якісно» — quality over coverage. README must honestly note any gaps.
- **Cloudflare hint**: assignment explicitly mentions Cloudflare unfamiliarity is fine and should be documented in README — meaning Workers is the expected platform.
- **Test files are labelled**: file names from the customer encode dataset attributes (e.g. `couple asian male young multiethnic female middle-aged.png`). The exact set of 7 person parameters is not currently in the prompt I have — the customer needs to confirm. Placeholder fields in `src/domain/person.ts` mirror likely candidates (gender, age_range, ethnicity, hair_color, body_type, expression, setting). **Update before deploy.**
- **Single Gemini call, not two**: chosen deliberately for latency + cost. Documented in README as an architectural decision.
- **Gemini Files API**: required for video; image flow can use either inline or Files API. We use Files API uniformly to keep the request shape simple.
- **Layered backend (post Phase 2.5)**: `handlers/` orchestrates a use case; `domain/` carries pure business types and the prompt (no HTTP, no Gemini); `adapters/` owns external integrations (Drive, Gemini) and their error classes; `errors/` translates internal errors to user-safe HTTP. Tests live next to the code.
- **Prior work in this session**: scaffold and Drive download verified on all 6 files before formal planning was set up. Those phases are recorded as Validated.

## Constraints

- **Tech stack**: Cloudflare Workers (TypeScript strict + `noUncheckedIndexedAccess`), Zod for validation, React 19 + Vite for the SPA (per the customer's "modern framework" requirement), Gemini 2.5 Flash. Native `fetch` everywhere — no Gemini SDK.
- **Timeline**: 2026-05-22 EOD.
- **Budget**: €250 fixed. No third-party paid services beyond Gemini API + Cloudflare free tier.
- **Memory**: Worker memory budget — 100 MB hard cap on downloaded file size.
- **Secrets**: `GEMINI_API_KEY` only via `wrangler secret` and `.dev.vars` (gitignored). Never committed.
- **Deliverable shape**: Public URL + GitHub repo + README with 3 mandatory sections.

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Cloudflare Workers + Static Assets (single Worker for API + SPA) | Assignment hints at Cloudflare; one URL, one deploy, no CORS, simplest topology | ✓ Good (initial scaffold + Drive verified) |
| Native `fetch` for Gemini (no SDK) | Workers' native fetch + REST keeps the Worker tiny and avoids SDK runtime quirks | ✓ Good |
| Single Gemini call (vision + transcript together) instead of two | Lower latency, half the cost, simpler error handling, one error boundary | ✓ Good (6/6 reference creatives) |
| Gemini Files API for all uploads (image and video) | Required for video; using it for images too keeps one code path | ✓ Good |
| Zod schema mirrors Gemini `responseSchema`; both derive from `PERSON_FIELDS` | Belt-and-suspenders — Gemini guarantees shape best-effort, Zod validates at runtime; the const eliminates dual-maintenance | ✓ Good |
| Wrangler 4 + Node 24 LTS (forced Node upgrade) | Wrangler 4 hard-requires Node 22+; one-time `.nvmrc` lock for reproducibility | ✓ Good |
| Magic-bytes MIME sniff over declared `Content-Type` | Drive often returns `application/octet-stream`; correct MIME is required for Gemini | ✓ Good (validated on 6 files) |
| Frontend = **React 19 + Vite** (after initial vanilla pass) | Customer assignment table explicitly requires modern framework; React is in the author's strong stack and stays consistent with the TypeScript posture across the codebase | ✓ Good |
| **Layered backend**: `handlers/` → `adapters/` → `domain/`, with `errors/` as the translation seam | Domain stays free of HTTP and Gemini concerns; swapping the model provider is local to `adapters/gemini.ts`; tests can be written against the domain without mocks | ✓ Good |
| **ESLint 9 (flat) + Prettier + TypeDoc + Vitest** as the quality stack | Quality stack stays under one config language (ESM JS); flat config is the long-term direction; Vitest's two-project setup (node + happy-dom) shares one config across Worker and SPA | ✓ Good |
| **CI verifies, Cloudflare deploys** — separation of concerns | GitHub Actions runs format / lint / type-check / test / build on every push; Cloudflare Workers Builds owns deployment via the GitHub integration. Two pipelines, two responsibilities, no race conditions. | ✓ Good |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-20 after Phase 2.5 (quality hardening)*
