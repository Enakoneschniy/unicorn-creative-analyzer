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

- [ ] **UI-01**: Web UI accepts a Drive URL, calls `/api/analyze`, renders person parameters as a table and transcript as a code block. Loading and error states present. Raw JSON in a collapsible `<details>`. **Stack: React 19 + Vite + TypeScript** per customer assignment table (modern framework required).

### Ship (SHIP)

- [ ] **SHIP-01**: Public `*.workers.dev` URL with `GEMINI_API_KEY` set as a Wrangler secret in production
- [ ] **SHIP-02**: README covers (a) architecture decisions, (b) how AI tools were used during the build, (c) what would be done next with +5 hours, (d) per-file test result table for all 6 reference creatives
- [ ] **SHIP-03**: All 6 reference creatives analysed end-to-end against the deployed URL; failures (if any) documented honestly in the README

## v2 Requirements

Acknowledged but deferred — not in the test deadline scope. Captured for the README "+5 hours" section.

### Future polish

- **V2-01**: Frame-by-frame timeline (Gemini already supports `videoMetadata` segments)
- **V2-02**: Confidence scores per person attribute
- **V2-03**: Streaming response (transcript first, then person parameters)
- **V2-04**: Server-side caching by Drive `fileId` (Workers KV) to avoid re-analysing the same creative
- **V2-05**: A11y polish on the frontend (keyboard nav, screen reader labels, contrast tokens)
- **V2-06**: Vitest unit tests for `extractFileId`, `sniffContentType`, prompt-output Zod validation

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
| Multi-language UI | English/Ukrainian in markup is enough for the test |
| Sentry / structured metrics | Over-engineering; `console.log` + `wrangler tail` is enough |
| Vitest unit tests in v1 | 6 reference files act as the integration test inside the 5–6h budget |

## Traceability

Which phases cover which requirements. Phase 0 is the setup work already shipped before formal planning.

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
| UI-01 | Phase 2 | Pending |
| SHIP-01 | Phase 3 | Pending |
| SHIP-02 | Phase 3 | Pending |
| SHIP-03 | Phase 3 | Pending |

**Coverage:**
- v1 requirements: 12 total
- Mapped to phases: 12
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-20*
*Last updated: 2026-05-20 after initial definition*
