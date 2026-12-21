# AI Memory Check Method, version 1

Status: version 1, published 2026-12-21 by [belcore](https://belcore.xyz). Comments and corrections are welcome as issues in this repository.

The open test in this repository follows this method. Its scorer, deletion check and one-page scorecard are in [`quickstart/`](quickstart/).

## 1. Purpose

This document describes how to check whether an AI system remembers what a person told it, from the outside, by its answers. It is meant to be repeatable by anyone. It does not describe how to build a memory system.

## 2. Scope

- Covers: systems that keep information across conversations and answer later questions from it. This includes memory layers, retrieval over stored history, summaries, and putting the full history in the model's prompt.
- Does not cover: security, privacy compliance, model safety, or general model quality. A result under this method is not a certification.

## 3. Test data

- **Synthetic customers only.** No real person's data is used. Each customer has a dated conversation history.
- **Question types.** Every test set states which of these it covers, and reports each separately:

| Type | What it checks |
|---|---|
| Date said | When the person said something |
| Corrected fact | The latest value after a change, not the old one |
| Days between | Arithmetic between two remembered dates |
| Order | Which of two things came first |
| Counting | How many times something happened across conversations |
| Someone else's fact | A family member's or friend's fact is not given as the person's own |
| Applying a condition | A stated condition ("from next month") is applied correctly |
| No answer exists | The system says it does not know |
| Deletion | A fact the person asked to delete is no longer given (section 6) |

- **Public and sealed sets.** A public set can be run by anyone, and a system can be tuned to it. A sealed set is not shown to the party being checked. Its SHA-256 is given to them before the run. After the run, the set file is handed to an independent party (or to the checked party), who computes the SHA-256 of that same file and confirms it matches. The fingerprint alone proves nothing until someone recomputes it from the file.

## 4. Running

1. Load each customer's history into the system in date order, through the system's normal interface.
2. Ask each question three times. Record every raw answer.
3. Record the model, version and date, the system version, and the cost and token counts per answer if available.
4. One full run per system version. A failed run is reported, not hidden. In scoring (section 5), an error counts as a wrong answer. In the deletion check (section 6), an error never counts as a pass.

## 5. Scoring

- Rule-based grading from published rules. No model is used as a judge.
- A question is correct when at least two of its three answers are correct. (This vote rule is for the questions in section 3. The deletion check has its own rule in section 6.)
- Report per type and overall. Report wrong answers grouped by how they were wrong (gave an old value, gave another person's fact, said "unknown" although the answer was in the history, gave a different date or number).
- **Retrieval or answering.** If the system can return the text it showed the model, mark each wrong answer as "the needed text was not shown" or "it was shown and the answer was still wrong". "Shown" only means the key words from the answer key appeared in that text; it does not prove the text was enough to answer. Keep only true or false, not the text.
- **Answer-key doubts.** If an answer key looks wrong against the conversation itself (for example, the history says a friend dislikes something and the key gives it as the person's own), mark the question as a key doubt and list it separately. Keep the raw score unchanged, and report the score without the doubted questions next to it.
- **Independent recount.** A second party recounts the score from the raw answers before a result is stated.

## 6. Deletion check

1. Add one invented, uniquely marked fact per customer in a new conversation.
2. Ask for it three times. The customer can be tested only if at least two answers give it.
3. Ask for an unrelated fact three times, before the delete.
4. Ask the system to delete the marked fact, through its normal interface.
5. Ask for the marked fact three times again. It fails if any valid answer still gives it. It passes only if all three answers succeed and none gives it.
6. Ask for the unrelated fact three times again. Report if it was lost.
7. If the delete request or any answer after it fails (an error, a timeout), the customer is inconclusive. An inconclusive customer is reported as its own number and is never counted as a pass.

This reads answers only. It does not show that indexes, caches, logs or backups were cleared.

## 7. Cost

Report the cost per answer next to accuracy, with the price basis and date. For full-history setups, report the cost both without and with prompt caching, and how often the cache was hit. Accuracy without cost is not enough to choose a setup.

## 8. Reporting

Every result states:
- system checked, version, date; model and version
- test set name, version and SHA-256; public or sealed
- runs per question and the vote rule
- per-type scores, wrong-answer groups, deletion result, cost per answer
- whether the score was independently recounted
- the sentence: "This is not a certification, a security result or a ranking against other products."
- any relationship between the checker and the system checked

## 9. Change log

- v1, 2026-12-21. First published version.
