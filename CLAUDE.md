<!-- GSD:project-start source:PROJECT.md -->
## Project

**Unicorn Creative Analyzer**

An internal performance-marketing tool for Unicorn Pro's dating-vertical team. A marketer pastes a public Google Drive URL for an ad creative (image or short video), the backend downloads it, sends it to Gemini, and returns a structured analysis: parameters of the person in focus (table) and a transcript of any speech (videos only).

Built as a paid technical assessment for Unicorn Pro — deliverables are a public URL, a GitHub repo, and a README. The user-visible deadline is **2026-05-22 EOD**, with a stated effort budget of ~5–6 hours.

**Core Value:** **Given a public Drive URL of one of the 6 reference creatives, the tool must return a well-formed `{ person, transcript }` JSON within a single click.** If everything else is rough, this end-to-end path must work cleanly on all 6 test files.

### Constraints

- **Tech stack**: Cloudflare Workers (TypeScript strict), Zod, vanilla HTML/JS frontend, Gemini API (`gemini-2.0-flash` or `gemini-2.5-flash`). No NestJS, no Prisma, no React unless trivially helpful.
- **Timeline**: 2026-05-22 EOD; ~3–4 hours of effort remain after this planning step.
- **Budget**: €250 fixed. No third-party paid services beyond Gemini API + Cloudflare free tier.
- **Memory**: Worker memory budget — 100 MB hard cap on downloaded file size.
- **Secrets**: `GEMINI_API_KEY` only via `wrangler secret` and `.dev.vars` (gitignored). Never committed.
- **Deliverable shape**: Public URL + GitHub repo + README with 3 mandatory sections.
<!-- GSD:project-end -->

<!-- GSD:stack-start source:STACK.md -->
## Technology Stack

Technology stack not yet documented. Will populate after codebase mapping or first phase.
<!-- GSD:stack-end -->

<!-- GSD:conventions-start source:CONVENTIONS.md -->
## Conventions

- **TypeScript strict + noUncheckedIndexedAccess** — every array index returns `T | undefined`; guard all subscripts.
- **No `any`** — if unavoidable, add a `// why:` comment explaining the exception.
- **Structured `console.log`** — always pass a string event key plus a plain-object payload: `console.log('module.event', { key: value })`. Never interpolate values into the key string.
- **Single-source-of-truth for PERSON_FIELDS** — all downstream consumers (Zod schema, Gemini responseSchema, system instruction) derive from the `PERSON_FIELDS` const in `src/schema.ts`. Do not duplicate field names elsewhere.
- **No SDK for Gemini** — use `fetch` directly against the REST API. Keep the implementation in `src/gemini.ts`.
- **Single Gemini call per analysis** — upload once, poll if needed, call `generateContent` once. No retry loops or multi-pass strategies.
- **Env vars via Wrangler only** — `GEMINI_API_KEY` via `wrangler secret` / `.dev.vars`. No `process.env` reads; the Worker runtime passes secrets through the `Env` binding.
- **ESLint + Prettier**: deferred — out of scope for the 2026-05-22 time-budget delivery. The repo ships without a linting config; this will be addressed post-submission if the project continues.
<!-- GSD:conventions-end -->

<!-- GSD:architecture-start source:ARCHITECTURE.md -->
## Architecture

Architecture not yet mapped. Follow existing patterns found in the codebase.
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
