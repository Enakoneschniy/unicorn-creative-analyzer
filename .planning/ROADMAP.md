# Roadmap: Unicorn Creative Analyzer

## Overview

Phase 0 delivered the Worker scaffold and Drive download (verified on all 6 reference creatives). Phases 1 and 2 wired Gemini into the analyze endpoint and built the React + Vite SPA. Phase 2.5 (inserted post-Phase 2) hardened the codebase — layered architecture, 114 unit + integration tests, ESLint + Prettier, JSDoc + TypeDoc, GitHub Actions CI. Phase 3 (in progress) ships the deployable public URL and finalises the README. Hard deadline is 2026-05-22 EOD.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.5): Urgent insertions or quality blocks between integer phases

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 0: Scaffold** — Worker scaffold + Drive download — Complete
- [x] **Phase 1: Analyze Pipeline** — Gemini integration + POST /api/analyze endpoint — Complete
- [x] **Phase 2: Frontend** — React + Vite SPA (form, table, transcript, error UX) — Complete
- [x] **Phase 2.5: Quality Hardening (INSERTED)** — Layered architecture, 114 tests, lint, CI — Complete
- [ ] **Phase 3: Ship** — Auto-deploy via Cloudflare → GitHub, README, end-to-end test all 6 creatives against the deployed URL

## Phase Details

### Phase 0: Scaffold (Complete)
**Goal**: Working Cloudflare Worker that downloads any public Drive file and detects its MIME type
**Depends on**: Nothing
**Requirements**: DRIVE-01, DRIVE-02, DRIVE-03
**Success Criteria** (what must be TRUE):
  1. Worker downloads all 6 reference creatives without error
  2. MIME type is correctly identified for JPEG, PNG, and video files via magic-bytes
  3. Single `wrangler deploy` serves both `/api/*` and the static frontend from one URL
**Plans**: Complete

### Phase 1: Analyze Pipeline (Complete)
**Goal**: POST /api/analyze returns a Zod-valid `{ person, transcript }` JSON for any of the 6 reference creatives in a single Gemini call
**Depends on**: Phase 0
**Requirements**: ANL-01, ANL-02, ANL-03, ANL-04, ANL-05
**Success Criteria** (what must be TRUE):
  1. `POST /api/analyze` with a valid Drive URL returns HTTP 200 with `{ person, transcript }` matching the Zod schema
  2. `POST /api/analyze` with a missing or malformed URL returns HTTP 400 with a JSON error body
  3. For an image with no person, `person` is `null`; for an image or silent video, `transcript` is `null`
  4. For a video with speech, `transcript` contains the spoken text in the original language
  5. The Zod schema and Gemini `responseSchema` are defined once in the domain layer — updating a field name in one place propagates everywhere
**Plans**: 3 plans
- [x] 01-01-PLAN.md — Schema single-source-of-truth (PERSON_FIELDS + Zod + geminiResponseSchema + SYSTEM_INSTRUCTION)
- [x] 01-02-PLAN.md — Gemini client module (Files API upload + polling + generateContent + GeminiError)
- [x] 01-03-PLAN.md — Wire into handleAnalyze + verify all 6 reference creatives end-to-end
**Effort**: ~2 hours
**Key risks (addressed)**: Gemini structured-output edge cases (covered by D-04 rules + Zod validation); Files API upload timeouts (2 s × 15 polling + 504 mapping); 7 person-parameter names are placeholders until customer confirms (PERSON_FIELDS const = one-line update)

### Phase 2: Frontend (Complete)
**Goal**: A single-page UI that accepts a Drive URL, calls /api/analyze, and shows the result as a formatted table and transcript block
**Depends on**: Phase 1
**Requirements**: UI-01
**Success Criteria** (what must be TRUE):
  1. Submitting a valid Drive URL triggers the API call and renders person parameters as an HTML table with labeled rows
  2. A transcript block appears when the response includes non-null transcript text
  3. A loading indicator is visible between submit and response; an error message is shown on non-200 response
  4. A collapsible `<details>` element shows the raw JSON response
**Plans**: completed inline (no per-plan artifacts — small scope)
**Effort**: ~1 hour (initial Vite scaffold + components + restyle to unicorn.pro visual language + sticky-footer polish + user-friendly error mapping)
**Notes**: Stack switched from vanilla HTML/JS to React 19 + Vite mid-build after re-reading the customer's "modern framework" requirement. Design tokens (brand cyan #1AB8E4, Inter Display, pill buttons) extracted from unicorn.pro via Playwright DOM inspection. Friendly server-side error mapping ensures the UI never displays raw `DriveError` / `GeminiError` / Zod messages.
**UI hint**: yes

### Phase 2.5: Quality Hardening (INSERTED, Complete)
**Goal**: Raise the floor on architecture, observability, and confidence before shipping — converts the working prototype into a production-shaped codebase
**Depends on**: Phase 2
**Requirements**: QUAL-01, QUAL-02, QUAL-03, QUAL-04
**Success Criteria** (what must be TRUE):
  1. `src/` is organised in layers (`handlers/`, `domain/`, `adapters/`, `errors/`) with strict dependency flow; the domain layer compiles without touching HTTP or Gemini code
  2. `npm test` passes 114 unit + integration tests across domain, adapters, handlers, errors, api client, and React components
  3. `npm run lint` and `npm run format:check` both exit clean on every file in `src/` and `web/src/`
  4. `.github/workflows/ci.yml` runs format → lint → type-check → test → build on push and PR
  5. `npm run docs` produces a TypeDoc site under `docs/`
**Effort**: ~2 hours
**Key risks (addressed)**: Refactor must be behaviour-preserving (verified by passing tests post-refactor and a fresh end-to-end check on the deployed URL); tests must not require live Gemini (use mocked fetch in `web/src/api/client.test.ts` and pure-function tests in `src/adapters/drive.test.ts`)
**Notes**: This phase was inserted between Phase 2 and Phase 3 once the working end-to-end was verified and there was time left in the budget to harden it. It directly covers the "Senior thinking" evaluation dimension (architectural decisions, edge cases, AI workflow, code review evidence).

### Phase 3: Ship
**Goal**: The tool is publicly accessible at a Cloudflare URL, all 6 reference creatives pass end-to-end, the README satisfies the three mandatory assessment sections, and the repo deploys automatically from `main` on every push
**Depends on**: Phase 2.5
**Requirements**: SHIP-01, SHIP-02, SHIP-03
**Success Criteria** (what must be TRUE):
  1. The deployed URL returns a working UI and responds to `POST /api/analyze` with `GEMINI_API_KEY` set as a Wrangler secret (not in code or `.env`)
  2. All 6 reference creatives return a well-formed `{ person, transcript }` against the live URL; any failures are documented in the README test-result table
  3. README contains: (a) architecture decisions section, (b) AI tool usage section, (c) "+5 hours" next-steps section, (d) per-file test result table
  4. `SETUP-CLOUDFLARE.md` documents the one-time dashboard config (subdomain + GitHub integration)
**Plans**: inline (no per-plan artifacts)
**Estimated effort**: ~45 minutes
**Key risks**: Gemini API key exposure if accidentally committed (mitigated by `.gitignore` + secret review pass + the QUAL-02 leak-protection tests); a file that genuinely fails Gemini analysis on the deployed URL must be documented honestly rather than omitted

## Progress

**Execution Order:** 1 → 2 → 2.5 → 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 0. Scaffold | -/- | Complete | 2026-05-20 |
| 1. Analyze Pipeline | 3/3 | Complete | 2026-05-20 |
| 2. Frontend | inline | Complete | 2026-05-20 |
| 2.5. Quality Hardening | inline | Complete | 2026-05-20 |
| 3. Ship | inline | In progress | — |
