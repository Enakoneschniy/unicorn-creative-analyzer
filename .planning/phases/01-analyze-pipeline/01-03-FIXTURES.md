# Phase 1 Verification Fixtures

Source: customer test brief (assignment from Unicorn Pro), verified during Phase 0 Drive download. Media types confirmed by magic-bytes sniff against the actual downloaded bytes.

| # | URL | Expected media | Filename (from Content-Disposition) | Size |
|---|---|---|---|---|
| 1 | https://drive.google.com/file/d/1vd8C8tLUnZo4-rfozcQ_oDGqVc4ZRW3W/view | video | multiethnic female young.mp4 | 7.4 MB |
| 2 | https://drive.google.com/file/d/1jITp26v4aN8fdWa6lsiQnY4zjo7KEOxe/view | image | couple asian male young multiethnic female middle-aged.png | 2.4 MB |
| 3 | https://drive.google.com/file/d/1RecmQXu2U-p_p1XPGrqRmialbSa63eDx/view | video | multiethnic female middle-aged.mp4 | 14.0 MB |
| 4 | https://drive.google.com/file/d/1eFbqsGVh0zatfhhD94bfU-Yz7ow9uBSL/view | video | asian female middle-aged.mp4 | 19.7 MB |
| 5 | https://drive.google.com/file/d/1e6VM-74qJ4GPIwRS2aPmL0TUKogeSlbT/view | video | couple latina female older asian male older.mp4 | 4.6 MB |
| 6 | https://drive.google.com/file/d/1hJGB8OQGvEfJL-EsS61IOZzOpoefaDyQ/view | video | couple asian female middle-aged multiethnic male older.mp4 | 3.3 MB |

**ANL-04 coverage:** 5 videos + 1 image. At least one image AND at least one video — gate satisfied.

**Notes for the executor:**
- File 2 (image) — use as the canonical "transcript must be `null`" probe.
- Files 1, 3, 4, 5, 6 (videos) — at least one of them is expected to contain speech; others may be music-only. Per CONTEXT D-04, transcript is `null` when no speech.
- File 4 is the largest at 19.7 MB — most likely to exercise the Files API `PROCESSING → ACTIVE` polling path. Run it first when verifying Plan 2's polling behaviour, before the full 6-file pass.
- All 6 are public Drive share-URLs verified working in Phase 0. If a URL fails in this phase, the failure is in Gemini upload/analyze, not in Drive download — log and document honestly per CLAUDE.md "честность в README".
