# Requirements: Unicorn Creative Analyzer

**Defined:** 2026-05-20
**Core Value:** Given a public Drive URL of one of the 6 reference creatives, the tool returns a well-formed `{ person, transcript }` JSON in a single click.

## v1 Requirements

Requirements for the test assessment deliverable. Each maps to roadmap phases.

### File Ingestion (DRIVE)

- [x] **DRIVE-01**: Download public Google Drive file given a `https://drive.google.com/file/d/{id}/view` URL — verified on all 6 reference creatives
- [x] **DRIVE-02**: Detect MIME type via magic-bytes (JPEG/PNG/GIF/WebP/MP4/MOV/WebM) when Drive returns generic `application/octet-stream`
- [x] **DRIVE-03**: Cloudflare Worker scaffold with Static Assets binding — one URL serves both `/api/*` and the SPA

### Analyze Pipeline (ANL)

- [x] **ANL-01**: `POST /api/analyze` accepts `{ url: string }`, validates with Zod, returns `{ person, transcript }` JSON
- [x] **ANL-02**: Single Gemini call (via Files API) returns both visual person parameters and audio transcript in one request
- [x] **ANL-03**: Gemini prompt enforces the assignment rules — analyse only the person *in focus*, ignore background figures and passers-by
- [x] **ANL-04**: Gemini returns `null` person when nobody is in frame; `null` transcript when no speech is present (image, music-only, silence); transcript in the original language for non-English
- [x] **ANL-05**: Gemini `responseSchema` and matching Zod schema lock the JSON shape to the 7 person parameters (placeholder until the customer confirms the exact list)

### Frontend (UI)

- [x] **UI-01**: Web UI accepts a Drive URL, calls `/api/analyze`, renders person parameters as a table and transcript on a dark code surface. Loading / error / empty / success states. Raw JSON in a collapsible `<details>`. **Stack: React 19 + Vite + TypeScript** per the customer's "modern framework" assignment table.

### Quality (QUAL)

Added during Phase 2.5 (quality hardening) — the project would not be shipped without these even though the assignment did not name them explicitly. They capture the "Senior thinking" evaluation block.

- [x] **QUAL-01**: Layered backend (`src/handlers/` → `src/adapters/` → `src/domain/`; `src/errors/` as translation seam). Domain free of HTTP / Gemini concerns. Swapping the model provider is local to `adapters/gemini.ts`.
- [x] **QUAL-02**: 114 Vitest unit + integration tests across domain Zod schemas, Drive helpers (`extractFileId`, `sniffContentType`, parser pure functions), Gemini schema + status mapper + `analyzeWithGemini` integration (fetch-mocked), handler integration (`handleAnalyze` end-to-end with fetch routing), error-translation table, SPA API client (mocked fetch), and React components (`PersonTable`, `TranscriptBlock`, `AnalyzeForm` via user-event).
- [x] **QUAL-03**: ESLint 9 (flat config) + Prettier + JSDoc on every exported symbol + TypeDoc generation (`npm run docs`).
- [x] **QUAL-04**: GitHub Actions CI (`.github/workflows/ci.yml`) runs format → lint → type-check → test → build on every push and PR to `main`. Concurrency cancels in-flight runs on the same branch.

### Ship (SHIP)

- [ ] **SHIP-01**: Public Cloudflare URL with `GEMINI_API_KEY` set as a Wrangler secret — initial deploy live; auto-deploy via Cloudflare → GitHub on `main` push wired up (see `SETUP-CLOUDFLARE.md`)
- [ ] **SHIP-02**: README covers (a) architecture decisions, (b) how AI tools were used during the build, (c) what would be done next with +5 hours, (d) per-file test result table for all 6 reference creatives
- [ ] **SHIP-03**: All 6 reference creatives analysed end-to-end against the deployed URL; failures (if any) documented honestly in the README

## v2 Requirements

Acknowledged but deferred — not in the test deadline scope. Captured for the README "+5 hours" section.

### Future polish

- **V2-01**: Frame-by-frame timeline (Gemini already supports `videoMetadata` segments)
- **V2-02**: Confidence scores per person attribute
- **V2-03**: Streaming response (transcript first, then person parameters)
- **V2-04**: Server-side caching by Drive `fileId` (Workers KV) to avoid re-analysing the same creative
- **V2-05**: Full WCAG 2.1 AA pass (we added `aria-live` and corrected `lang`; keyboard-only nav and contrast audit still pending)
- **V2-06**: Retry-with-backoff on transient Gemini 5xx (3 of 6 files needed one manual retry during verification)
- **V2-07**: Cross-platform integration test against live Gemini (current 114 unit + integration tests are pure / mocked)

## Out of Scope

Explicitly excluded. Documented to prevent scope creep.

| Feature | Reason |
|---------|--------|
| Auth / user accounts | Internal tool, anonymous use; assignment does not require it |
| File upload UI | Drive URL is the explicit input; matches team workflow |
| Multiple creatives per request | Assignment specifies single-URL flow |
| Custom video frame extraction | Assignment explicitly says Gemini handles this |
| Persistent storage (DB / KV beyond optional cache) | Single-shot tool; no measurable MVP value |
| Transcript translation | Assignment says return in original language |
| Multi-language UI | English markup is enough for the test |
| Sentry / structured metrics | Over-engineering; `console.log` + `wrangler tail` is enough |
| E2E browser tests (Playwright) | Out of time budget; the 6 reference file pass against the deployed URL is the integration test |

## Traceability

Which phases cover which requirements. Phase 0 is the setup work already shipped before formal planning. Phase 2.5 ("quality hardening") wraps the architectural refactor + tests + lint + CI work in one block.

| Requirement | Phase | Status |
|-------------|-------|--------|
| DRIVE-01 | Phase 0 | Complete |
| DRIVE-02 | Phase 0 | Complete |
| DRIVE-03 | Phase 0 | Complete |
| ANL-01 | Phase 1 | Complete |
| ANL-02 | Phase 1 | Complete |
| ANL-03 | Phase 1 | Complete |
| ANL-04 | Phase 1 | Complete |
| ANL-05 | Phase 1 | Complete |
| UI-01 | Phase 2 | Complete |
| QUAL-01 | Phase 2.5 | Complete |
| QUAL-02 | Phase 2.5 | Complete |
| QUAL-03 | Phase 2.5 | Complete |
| QUAL-04 | Phase 2.5 | Complete |
| SHIP-01 | Phase 3 | In progress |
| SHIP-02 | Phase 3 | In progress |
| SHIP-03 | Phase 3 | Pending |

**Coverage:**
- v1 requirements: 16 total (12 original + 4 QUAL added at Phase 2.5)
- Mapped to phases: 16
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-20*
*Last updated: 2026-05-20 after Phase 2.5 (added QUAL category)*
