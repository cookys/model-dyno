# Exam description — the SWE board's canonical exam

This document describes the software-engineering exam behind every score on this
board: what the tasks are, how they are graded, and how the versions relate.
It is published verbatim into `public-bundles/EXAM-DESCRIPTION.md` on every
release; the exam data itself (task ids and per-task verdicts) lives in each
bundle's `benches.json`, and the version list rides `index.json` →
`exam_versions`.

## What the exam is

- **34 tasks**, each a self-contained software-engineering assignment extracted
  from a real, completed engineering workspace and then **de-identified**: no
  customer names, no private project names, no task prose from the source
  material. The model under test reads the same tree a developer would, must
  produce a patch, and the patch is graded by an automated verifier.
- A companion set of **seeded tasks** (authored in-repo, same de-identification
  rules) is used when an original task must be replaced. Seeded tasks are
  flip-validated before entering an exam: the broken tree must FAIL, the
  reference fix must PASS, and an unrelated wrong fix must also FAIL.
- Grading is fully automated — a verifier injects gold tests and runs the
  project's own build/test tooling. **No human judging anywhere.** Verifiers are
  calibrated against the harness (a calibrated-verifier receipt is required
  before any score is accepted), and gold-test injection is idempotent.

## Current version

**v1.1.1 — exam id `34t-559c010f`, frozen 2026-08-26, restored 2026-12-10.**
34 tasks. This is the version the board's "current" rows are scored against.

## Version history and comparability

| Version | Exam id | Frozen | What changed |
|---|---|---|---|
| v1.0 | `40t-6604ff64` | 2026-06-27 | Initial 40-task rebaseline. |
| v1.1 | `34t-4885e69a` | 2026-08-08 | Retired 6 unpassable-by-construction tasks (missing build manifests / empty verification setup). 40 → 34 tasks. |
| v1.1.1 | `34t-559c010f` | 2026-08-26 | PATCH: one task's verifier made idempotent (membership unchanged — same 34 tasks). **Current.** |
| v1.1.2 | `34t-5da1edf9` | 2026-11-19 | Interim redaction patch. Retired 2026-12-10. |
| v1.2 | `34t-34f2284b` | 2026-11-22 | Interim "seeded" exam: 8 redacted tasks replaced by 8 seeded ones. Superseded. |
| v1.3 | `34t-199acc57` | 2026-11-24 | Interim fully-seeded exam (26 further replacements). Superseded. |

Comparability rules:

- Scores are comparable **within a version**. A membership change bumps the
  version (major-ish "MINOR" bump); a verifier-only change bumps a patch level.
- 2026-12-10: an earlier redaction of some tasks was reversed by the operator's
  decision, so the exam hash reads back to v1.1.1 exactly, and v1.1.1 is current
  again. v1.2 / v1.3 keep their historical records but are no longer current.
- Where a version replaced tasks, only the unchanged tasks carry scores across
  versions; the board never mixes them silently.

## What is published

- Per bundle: task **ids**, per-task **verdicts**, aggregate scores, and the
  run's harness identity — never task content, never the private source repos.
- `index.json`: `current_exam*`, `exam_versions` (with freeze dates and the
  `current` flag), and one entry per published model cell.
- `task-domains.json`: language/domain breakdown of the exam's tasks.

## Reproducing a score

Every published score comes from the canonical runner in the source repo at a
pinned version, against one exam version id, with the verifier-calibration gate
enforced. Bundles carry the content digests that tie the published rows to that
run; a bundle whose digest does not match its manifest is rejected by the site.
