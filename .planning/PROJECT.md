# Unicorn Creative Analyzer

## What This Is

An internal performance-marketing tool for Unicorn Pro's dating-vertical team. A marketer pastes a public Google Drive URL for an ad creative (image or short video), the backend downloads it, sends it to Gemini, and returns a structured analysis: parameters of the person in focus (table) and a transcript of any speech (videos only).

Built as a paid technical assessment for Unicorn Pro — deliverables are a public URL, a GitHub repo, and a README. The user-visible deadline is **2026-05-22 EOD**, with a stated effort budget of ~5–6 hours.

## Core Value

**Given a public Drive URL of one of the 6 reference creatives, the tool must return a well-formed `{ person, transcript }` JSON within a single click.** If everything else is rough, this end-to-end path must work cleanly on all 6 test files.

## Requirements

### Validated

<!-- Shipped and confirmed valuable. -->

- ✓ **DRIVE-01**: Download public Google Drive file from share-URL — verified on all 6 reference creatives (initialization phase)
- ✓ **DRIVE-02**: Detect MIME type via magic-bytes when Drive returns generic content-type — phase 0
- ✓ **DRIVE-03**: Cloudflare Worker scaffold with Static Assets binding (single deploy, single URL) — phase 0

### Active

<!-- Current scope. Building toward these. -->

- [ ] **API-01**: `POST /api/analyze` accepts `{ url }`, validates with Zod, returns `{ person, transcript }`
- [ ] **GEMINI-01**: Single Gemini call (Files API + structured output) returns both person params and transcript
- [ ] **GEMINI-02**: Prompt enforces rules — only person *in focus*, ignore background figures; empty/null person when no one is in frame; transcript in original language; null transcript when no speech
- [ ] **GEMINI-03**: `responseSchema` guarantees JSON shape (7 person params + transcript)
- [ ] **SCHEMA-01**: Zod schema mirrors the 7 person parameters once the customer confirms the exact list (currently placeholder fields)
- [ ] **UI-01**: Frontend renders person params as a table and transcript as a block; loading + error states; raw JSON details
- [ ] **DEPLOY-01**: Public URL on Cloudflare Workers (`*.workers.dev`) with `GEMINI_API_KEY` set as secret
- [ ] **README-01**: README covers architecture decisions, AI tool usage, "what next with +5 hours", per-file test results
- [ ] **TEST-01**: All 6 reference creatives analyzed end-to-end; failures documented honestly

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
