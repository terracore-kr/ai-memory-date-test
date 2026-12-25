# Changelog

All notable changes to this repository. Newest first.

## 2026-12

- **2026-12-26** Added the date test as an [Inspect task](inspect/) and a [promptfoo config](promptfoo/), and published the questions as a [Hugging Face dataset](https://huggingface.co/datasets/belcore/ai-memory-date-test).
- **2026-12-21** README: moved our own memory API results to a record section near the end; the test and outside results come first.
- **2026-12-21** Added [METHOD.md](METHOD.md), the AI Memory Check Method version 1: test data, running, scoring, the deletion check, cost and what every result must state.
- **2026-12-21** Deletion check: a failed request (forget or any answer after it) is now reported as inconclusive and never counted as gone. Before this fix, three failed answers after a delete could be read as a pass. Earlier deletion results are unaffected only if the run had no errors.
- **2026-12-21** Quickstart: `export.mts` writes the 360 questions with their conversation histories for use in any evaluation tool.
- **2026-12-20** Quickstart: one command (`check.mts`) that writes a one-page scorecard, a deletion check, an HTTP adapter, and an optional split of wrong answers into retrieval and answering.
- **2026-12-07** README: offer a free memory audit to the first three teams that run the tests.
- **2026-12-05** Years Later: run it on your own system and submit results. Adds a three-function adapter, a dry-run mode, an offline scorer with per-file checksums, and a results submission template.
- **2026-12-01** Years Later: add an offline evidence-rank check and reference ranks for the R-9k baseline.
- **2026-12-01** Add *Years Later*, a three-year customer-history memory test (29 synthetic customers, 1,161 questions).

## 2026-11

- **2026-11-29** README: add outside results from Korely and SAWM & Basira, re-scored and matching.
- **2026-11-29** Add Zenodo metadata for archived releases.
- **2026-11-29** README: link the paper and add a citation file.
- **2026-11-28** README: invite outside results and list the tests coming next.
- **2026-11-28** README: add a pointer for teams who want the test run for them.
- **2026-11-27** Add *portability-v1*: does exported memory still answer correctly after a move.
- **2026-11-26** README: describe the initial defect as date handling and add scope caveats.
- **2026-11-24** Add technical report v1 (PDF).
- **2026-11-24** Add quickstart: test your own memory system.
- **2026-11-24** Add the reproducible AI memory date benchmark.
