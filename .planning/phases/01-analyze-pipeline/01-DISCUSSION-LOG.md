# Phase 1: Analyze Pipeline - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-20
**Phase:** 01-analyze-pipeline
**Areas discussed:** Gemini model, Prompt strategy, Schema placeholder, Files API lifecycle

---

## Gemini model

| Option | Description | Selected |
|---|---|---|
| gemini-2.5-flash (Recommended) | Newest flash tier. Better vision reasoning than 2.0, identical speed/cost. Sweet spot for classification + transcription. ~$0.30/1M input tokens, near-instant for our 6 test files. | ✓ |
| gemini-2.0-flash | What you wrote in the plan. Proven, slightly cheaper, marginally less accurate on fine-grained visual labels (e.g. ethnicity, age range). | |
| gemini-2.5-pro | Best vision quality, biggest reasoning budget. ~5–10× cost of flash, 2–3× latency. Overkill for 7 categorical labels + ASR but the safest bet if a creative is ambiguous. | |

**User's choice:** gemini-2.5-flash (Recommended)
**Notes:** None — cost is negligible for the test, latency matters more than the marginal quality bump from `pro`.

---

## Prompt strategy

| Option | Description | Selected |
|---|---|---|
| System instruction + zero-shot (Recommended) | Rules live in `systemInstruction` (person-in-focus only, null cases, original language). User message = just the file reference. Cleanest separation, model gives systemInstruction more weight than inline text. `responseSchema` handles shape so we don't need examples for that. | ✓ |
| Inline rules in user prompt | Everything in one user message. Slightly simpler code (no separate systemInstruction field). Marginally less rule adherence in practice. | |
| Few-shot with 2 examples | Add 2 example pairs (input → expected JSON) in history. Helps for edge cases (no person in frame, music-only video). Costs ~500–1000 tokens per call — negligible €-wise but more code to maintain examples in sync with schema. | |

**User's choice:** System instruction + zero-shot
**Notes:** None.

---

## Schema placeholder

| Option | Description | Selected |
|---|---|---|
| Marketer-relevant set (Recommended) | `gender`, `age_range`, `ethnicity`, `hair_color`, `body_type`, `expression`, `setting`. Covers what dating-vertical ad reviewers actually want to filter on. All 7 are reliably detectable by Gemini from a single frame. | ✓ |
| Filename-derived set | Mirrors the labels embedded in customer's test file names: `gender`, `age_range`, `ethnicity`, `relationship_context`, `hair_color`, `expression`, `attire`. Higher chance of matching the real list because customer's own naming convention hints at their schema. | |
| Demographic-focused set | `gender`, `age_range`, `ethnicity`, `hair_color`, `eye_color`, `body_type`, `emotion`. Pure visual demographics, easier for Gemini to be confident on, but `setting`/`attire` info is lost. | |

**User's choice:** Marketer-relevant set
**Notes:** None.

---

## Files API lifecycle

| Option | Description | Selected |
|---|---|---|
| Poll 2s×15, skip cleanup (Recommended) | Upload returns immediately. For video, poll status every 2s for up to 30s until `ACTIVE`. Don't delete after — Gemini auto-expires uploaded files in 48h. ~15 subrequests max per video, well within CF Worker limits. Images skip polling entirely (already ACTIVE on upload). | ✓ |
| Poll + explicit delete | Same polling, but call `DELETE /v1beta/files/{name}` after generate completes. Cleaner but extra subrequest + extra failure point if delete fails. No real €/quota savings. | |
| Aggressive poll (1s×60, then delete) | Poll every 1s for up to 60s. Best for marginal cases where a 19 MB video takes longer. ~60 subrequests in worst case. Overkill for our 6 test files (all under 20 MB). | |

**User's choice:** Poll 2s×15, skip cleanup
**Notes:** None.

---

## Claude's Discretion

The following implementation details were deferred to the planner (recorded in CONTEXT.md → Claude's Discretion section):

- The exact `gemini.ts` module shape (functions vs class).
- Whether to inline the JSON `responseSchema` literal vs generate from Zod via `zod-to-json-schema`.
- The wording of the system instruction (capture rules D-04, iterate against test files).
- Whether to expose raw Gemini timings in the response (`elapsedMs`).

## Deferred Ideas

Items raised during analysis but explicitly out of Phase 1 scope (captured in CONTEXT.md → Deferred):

- Retry-with-backoff on transient Gemini errors.
- Per-attribute confidence scores (v2 — V2-02).
- Streaming response (v2 — V2-03).
- KV cache by Drive fileId (v2 — V2-04).
- Enum tightening for the 7 fields once customer confirms canonical value set.
- `elapsedMs` field in the response (optional, planner may include).
