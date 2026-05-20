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
- ✓ **UI-01 (in progress)**: Frontend renders person params as a table and transcript as a block; React 19 + Vite scaffold green, smoke-tested locally — Phase 2 (pending: end-to-end browser test on the 6 URLs)

### Active

<!-- Current scope. Building toward these. -->

- [ ] **UI-01-verify**: Open SPA in a browser against `wrangler dev` and run a real submit through the form for at least one image and one video; capture screenshot for the README test table
- [ ] **DEPLOY-01**: Public URL on Cloudflare Workers (`*.workers.dev`) with `GEMINI_API_KEY` set as secret
- [ ] **README-01**: README covers architecture decisions, AI tool usage, "what next with +5 hours", per-file test results
- [ ] **TEST-01**: All 6 reference creatives analyzed end-to-end against the deployed URL; failures documented honestly

### Out of Scope

<!-- Explicit boundaries. Includes reasoning to prevent re-adding. -->

- Auth / user accounts — internal tool, anonymous use; assignment doesn't require it
- File upload UI — Drive URL is the explicit input; matches existing team workflow
- Multiple creatives per request — assignment asks for single-URL flow
- Custom frame extraction for video — assignment explicitly says Gemini handles this
- Caching / DB persistence — single-shot tool; no measurable value at MVP
- Multi-language transcript translation — assignment says return in original language
- Production observability (Sentry, structured metrics) — over-engineering for a test; `console.log` + `wrangler tail` is enough
- Test suite — within 5–6h budget, the 6 reference files are the integration test

## Context

- **Assignment phrasing**: «краще зробити меншу частину якісно» — quality over coverage. README must honestly note any gaps.
- **Cloudflare hint**: assignment explicitly mentions Cloudflare unfamiliarity is fine and should be documented in README — meaning Workers is the expected platform.
- **Test files are labelled**: file names from the customer encode dataset attributes (e.g. `couple asian male young multiethnic female middle-aged.png`). The exact set of 7 person parameters is not currently in the prompt I have — the customer needs to confirm. Placeholder fields in `src/schema.ts` mirror likely candidates (gender, age range, ethnicity, hair, eyes, body, emotion). **Update before deploy.**
- **Single Gemini call, not two**: chosen deliberately for latency + cost. Documented in README as an architectural decision.
- **Gemini Files API**: required for video; image flow can use either inline or Files API. We use Files API uniformly to keep the request shape simple.
- **Prior work in this session**: scaffold and Drive download verified on all 6 files before formal planning was set up. Those phases are recorded as Validated.

## Constraints

- **Tech stack**: Cloudflare Workers (TypeScript strict), Zod, vanilla HTML/JS frontend, Gemini API (`gemini-2.0-flash` or `gemini-2.5-flash`). No NestJS, no Prisma, no React unless trivially helpful.
- **Timeline**: 2026-05-22 EOD; ~3–4 hours of effort remain after this planning step.
- **Budget**: €250 fixed. No third-party paid services beyond Gemini API + Cloudflare free tier.
- **Memory**: Worker memory budget — 100 MB hard cap on downloaded file size.
- **Secrets**: `GEMINI_API_KEY` only via `wrangler secret` and `.dev.vars` (gitignored). Never committed.
- **Deliverable shape**: Public URL + GitHub repo + README with 3 mandatory sections.

## Key Decisions

<!-- Decisions that constrain future work. Add throughout project lifecycle. -->

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Cloudflare Workers + Static Assets (single Worker for API + SPA) | Assignment hints at Cloudflare; one URL, one deploy, no CORS, simplest topology | ✓ Good (initial scaffold + Drive verified) |
| viem-of-the-day: viem → not relevant here, we picked vanilla `fetch` for Gemini | Workers' native fetch + REST keeps the Worker tiny and avoids SDK runtime quirks | — Pending |
| Single Gemini call (vision + transcript together) instead of two | Lower latency, half the cost, simpler error handling | — Pending until validated end-to-end |
| Gemini Files API for all uploads (image and video) | Required for video; using it for images too keeps one code path | — Pending |
| Zod schema mirrors Gemini `responseSchema` | Belt-and-suspenders: Gemini guarantees shape, Zod validates at runtime | — Pending |
| Wrangler 4 + Node 24 LTS (forced Node upgrade) | Wrangler 4 hard-requires Node 22+; one-time `.nvmrc` lock for reproducibility | ✓ Good |
| Magic-bytes MIME sniff over declared `Content-Type` | Drive often returns `application/octet-stream`; correct MIME is required for Gemini | ✓ Good (validated on 6 files) |
| Single source of truth for 7 person fields (`PERSON_FIELDS` const in `src/schema.ts`) | Customer hasn't confirmed final list; one const drives Zod + Gemini `responseSchema` + system instruction. Rename = one-line change. | ✓ Good (Phase 1 ANL-05 verified) |
| Single Gemini call wired via Files API + 2 s × 15 polling for video | Phase 1 D-09..D-11 — one code path for image and video; cleanup skipped (auto-expires 48 h). | ✓ Good (6/6 reference creatives 200 OK end-to-end) |
| Frontend = **React 19 + Vite** (was vanilla HTML/JS — corrected mid-build) | Customer assignment table explicitly requires modern framework. Original kickoff doc said vanilla was OK, conflict found and resolved in favour of customer spec. React is in author's strong stack. | ✓ Good (Phase 2 — SPA builds to `dist/`, smoke-test green) |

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
*Last updated: 2026-05-20 after initialization*
