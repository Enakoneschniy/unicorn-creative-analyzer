# Roadmap: Unicorn Creative Analyzer

## Overview

Phase 0 delivered the Worker scaffold and Drive download (verified on all 6 reference creatives). Three active phases remain: wire Gemini into the analyze endpoint, build the minimal frontend, then deploy and document. Hard deadline is 2026-05-22 EOD with ~3–4 hours of effort available.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 0: Scaffold** - Worker scaffold + Drive download — Complete
- [ ] **Phase 1: Analyze Pipeline** - Gemini integration + POST /api/analyze endpoint
- [ ] **Phase 2: Frontend** - Web UI: URL input, person table, transcript block
- [ ] **Phase 3: Ship** - Deploy to Cloudflare Workers, README, end-to-end test all 6 creatives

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

### Phase 1: Analyze Pipeline
**Goal**: POST /api/analyze returns a Zod-valid `{ person, transcript }` JSON for any of the 6 reference creatives in a single Gemini call
**Depends on**: Phase 0
**Requirements**: ANL-01, ANL-02, ANL-03, ANL-04, ANL-05
**Success Criteria** (what must be TRUE):
  1. `POST /api/analyze` with a valid Drive URL returns HTTP 200 with `{ person, transcript }` matching the Zod schema
  2. `POST /api/analyze` with a missing or malformed URL returns HTTP 400 with a JSON error body
  3. For an image with no person, `person` is `null`; for an image or silent video, `transcript` is `null`
  4. For a video with speech, `transcript` contains the spoken text in the original language
  5. The Zod schema and Gemini `responseSchema` are defined once in `src/schema.ts` — updating a field name in one place propagates everywhere
**Plans**: 3 plans
- [x] 01-01-PLAN.md — Schema single-source-of-truth (PERSON_FIELDS + Zod + geminiResponseSchema + SYSTEM_INSTRUCTION)
- [x] 01-02-PLAN.md — Gemini client module (Files API upload + polling + generateContent + GeminiError)
- [x] 01-03-PLAN.md — Wire into handleAnalyze + verify all 6 reference creatives end-to-end
**Estimated effort**: ~1.5–2 hours
**Key risks**: Gemini structured-output edge cases (null fields, mixed-language speech); Files API upload timeouts on large video files; exact 7 person-parameter names are placeholders until customer confirms — schema must be in one file, not inlined in the prompt

### Phase 2: Frontend
**Goal**: A single-page UI that accepts a Drive URL, calls /api/analyze, and shows the result as a formatted table and transcript block
**Depends on**: Phase 1
**Requirements**: UI-01
**Success Criteria** (what must be TRUE):
  1. Submitting a valid Drive URL triggers the API call and renders person parameters as an HTML table with labeled rows
  2. A transcript block appears when the response includes non-null transcript text
  3. A loading indicator is visible between submit and response; an error message is shown on non-200 response
  4. A collapsible `<details>` element shows the raw JSON response
**Plans**: TBD
**Estimated effort**: ~45 minutes
**Key risks**: Vanilla JS DOM manipulation — keep it simple, no framework; ensure table renders gracefully when person is `null`
**UI hint**: yes

### Phase 3: Ship
**Goal**: The tool is publicly accessible at a `*.workers.dev` URL, all 6 reference creatives pass end-to-end, and the README satisfies the three mandatory assessment sections
**Depends on**: Phase 2
**Requirements**: SHIP-01, SHIP-02, SHIP-03
**Success Criteria** (what must be TRUE):
  1. The deployed URL returns a working UI and responds to `POST /api/analyze` with `GEMINI_API_KEY` set as a Wrangler secret (not in code or `.env`)
  2. All 6 reference creatives return a well-formed `{ person, transcript }` against the live URL; any failures are documented in the README test-result table
  3. README contains: (a) architecture decisions section, (b) AI tool usage section, (c) "+5 hours" next-steps section, (d) per-file test result table
**Plans**: TBD
**Estimated effort**: ~45 minutes
**Key risks**: Gemini API key exposure in wrangler.toml if not careful; a file that genuinely fails Gemini analysis must be documented honestly rather than omitted

## Progress

**Execution Order:** 1 → 2 → 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 0. Scaffold | -/- | Complete | 2026-05-20 |
| 1. Analyze Pipeline | 2/3 | In Progress|  |
| 2. Frontend | 0/TBD | Not started | - |
| 3. Ship | 0/TBD | Not started | - |
