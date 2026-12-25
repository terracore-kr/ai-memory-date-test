# AI Memory Date Test

**Created and maintained by [belcore](https://belcore.xyz) (Terracore).** Paper: [Remembering When: A Preregistered Test of Dates in AI Memory Systems](paper/remembering-when-v1.pdf) (technical report v1, November 2026). If you use this test, please [cite it](#citation).

> **New (December 2026): [Years Later](years-later/), a three-year memory test.** 29 synthetic customers, three years of history each (thousands of turns per customer), 1,161 questions about current values, prior values, counts and old events. Full conversations, questions, scorer and baseline scores are in [`years-later/`](years-later/). Paper: [The Evidence Was at Rank 500](https://doi.org/10.5281/zenodo.24699845). **[Run it on your own memory system](years-later/README.md#run-it-on-your-own-memory-system)** with three functions, and [submit your answers](../../issues/new?template=submit-years-later.yml) to be re-scored and listed.

> **Free memory audit for the first three teams.** We run these tests against your memory system, on synthetic data only, and send a report: whether your own test set has answer-key errors, which wrong answers came from retrieval and which from answering, and what a delete actually removes. Pricing and details: [belcore.xyz/audit](https://belcore.xyz/audit) · founder@getbelcore.com

Does an AI memory system remember when something was said, not just what?

15 synthetic customers, 360 questions covering corrections, dates, order, counting, and questions with no answer. Predictions were recorded before each corresponding run, including the ones that turned out wrong. Raw model answers and scoring code let you re-score the results or run the same questions on your own memory system.

**Run it on your own memory system in about 10 minutes.** Write three functions, run one command. The reference full-transcript run costs about $0.71 with gpt-4.1-mini. [Jump to the steps](#test-your-own-memory-system).

**Ran the test? Tell us in one line.** A score, a question that looked wrong, or "it broke at step 2" all help. You don't need to share your answer file or name your system. [Open an issue](https://github.com/terracore-kr/ai-memory-date-test/issues/new) (public) or email founder@getbelcore.com. We won't publish anything you email without your permission. To be listed in the results table, send your raw answers as described below.

**How we check.** The method behind this test, written so anyone can repeat it: [METHOD.md](METHOD.md) (AI Memory Check Method, version 1).

**What this is not.** It is not a ranking of memory products. It is not an independent evaluation: the test was written and run by the Belcore team, and Belcore is one of the systems tested. A passing score is not a security or compliance result.

## Results from other systems

Outside teams ran the test on their own systems and sent their raw answers. Both are first runs. If you run the test on your memory system, [open a results issue](../../issues/new?template=submit-results.yml) with your raw answer file. We re-score it with the same scorer and add it here, with your system name and version, whatever the score.

| System | Version | Overall | Date said | Corrected facts | Submitted by | Re-scored |
|---|---|---:|---:|---:|---|---|
| Korely (self-hosted) | 1.0.36 | 331/360 | 30/30 | 60/60 | [verdana86, #1](../../issues/1) | yes, matches |
| SAWM & Basira Liquid Memory (production API) | 2026-11-28 | 339/360 | 30/30 | 60/60 | [ulookme, #4](../../issues/4) | yes, matches |
| *(yours here)* | | | | | | |

Results in this table are self-run by each submitter on their own setup. They are not comparable to each other as a ranking.

## Test your own memory system

You need Node.js 22 or newer. No install step: `npx` fetches what it needs.

1. **Check the harness (free).** This uses an adapter that always answers "unknown".
   ```sh
   npx tsx quickstart/run.mts
   npx tsx quickstart/score.mts quickstart/answers-echo-*.jsonl
   ```
2. **Connect your system.** Edit [`quickstart/adapter.mts`](quickstart/adapter.mts). You write three functions: `reset`, `ingest` (called once per session, in date order; every message has a timestamp) and `answer` (returns plain text, or "unknown").
3. **Estimate, then run.**
   ```sh
   ADAPTER=mine npx tsx quickstart/run.mts --dry-run
   ADAPTER=mine npx tsx quickstart/run.mts
   npx tsx quickstart/score.mts quickstart/answers-mine-*.jsonl
   ```
   Each question is asked three times and scored by majority. Use `--customers A,B` to try a small subset first.

For a reference point, `ADAPTER=full-transcript` sends the whole conversation with every question through any OpenAI-compatible endpoint (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, `MODEL`). The dry run prints its estimated cost (about $0.71 with gpt-4.1-mini).

The scorer prints the three counting questions separately. Two of them ("how many trainers, counting the current one" and "how many clubs, courses, trips and groups") are ambiguous and drive most counting errors; read the counting row with that in mind.

To share a score, open a [results issue](../../issues/new?template=submit-results.yml). Please do not rerun until you get a better number.

**Already use an evaluation tool?** The same 360 questions and scoring rules are available as:

- [Inspect](inspect/): `inspect eval date_test.py`
- [promptfoo](promptfoo/): `npx promptfoo@latest eval`
- [Hugging Face dataset](https://huggingface.co/datasets/belcore/ai-memory-date-test): questions, dated sessions and a Python grader

The Inspect and promptfoo versions put the whole history in the prompt and ask each question once, so as shipped they test a model rather than a memory system, and their scores are not directly comparable with the three-run majority score above. Each folder explains how to connect a memory system.

**Prefer that we run it for you?** Give us a test endpoint and we run the full test and send a report: scores by question type and every wrong answer grouped by cause. Details: [belcore.xyz/audit](https://belcore.xyz/audit)

### One command, one page

```sh
ADAPTER=mine npx tsx quickstart/check.mts
```

This runs the 360 questions, runs the deletion check if your adapter can forget, and writes a one-page scorecard (HTML, prints on one A4 page):

- **What your memory kept.** Score by question type.
- **How the wrong answers went wrong.** Gave a different date, gave the old value, said "unknown" although the answer was in the conversation, and so on. Read from the answers only.
- **Retrieval or answering?** Shown if your adapter returns the memory text it put in front of the model (`{ answer, shown }`). Each wrong answer is marked as "the needed text was not shown" or "it was shown and the answer was still wrong". Only true or false is kept; the text is not saved.
- **Deletion check.** Shown if your adapter has `forget(customerId, description)`. One invented fact per customer is stored, deleted, and asked for again. It also checks that another fact survived the delete.

No TypeScript needed if your system speaks HTTP:

```sh
MEMORY_URL=http://localhost:8000 ADAPTER=http npx tsx quickstart/check.mts
```

Your service answers `POST /reset`, `/ingest`, `/answer` and, optionally, `/forget`. The request bodies are in [`quickstart/adapter-http.mts`](quickstart/adapter-http.mts).

**Using an evaluation tool instead?** `npx tsx quickstart/export.mts` writes the 360 questions, each with its customer's full conversation history, to one JSONL file (no answer keys). Run them in the tool you already use, save one line per answer as `{"qid", "customer", "rep", "answer"}`, and score that file with `score.mts` or `report.mts`.

**What the scorecard is not.** A self-run on public, synthetic data. It is not a certification or a security result, and it is not a comparison between products. The questions are public, so a system can be tuned to them. The deletion check reads answers only: it does not show that indexes, caches, logs or backups were cleared.

## Re-score offline

Use Node.js 22 or newer. These commands read saved answers and need no model credentials.

```sh
npx tsx bench/scoreboard-v1/score-memory.mts
npx tsx bench/scoreboard-v1/score-product.mts
npx tsx bench/scoreboard-v1/fix2/score.mts
npx tsx bench/scoreboard-v1/ts2/score.mts
npx tsx bench/scoreboard-v1/ts3/score.mts
npx tsx bench/portability-v1/score.mts
```

The portable memory scorer reproduces answer scores and answer-based predictions. The original trial 1 result also records an audit of frozen memories and prompt inputs. The experimental store's construction code and frozen store are withheld. Preregistration copies omit internal links and implementation details. Predictions, scoring criteria, and recorded results are retained.

## Run a new test

- The [synthetic conversations](bench/scoreboard-v1/sessions.json) and questions in [dataset A–C](bench/modelswap-v2/data.mts) and [dataset D–O](bench/scale-v1/data.mts) constitute the test.
- The November trial builders and answer runners are in [`bench/scoreboard-v1/`](bench/scoreboard-v1/). Run paid experiments in a fresh copy so the original artifacts are preserved, and use `--dry-run` before making model calls. The runners use `tsx`, `js-tiktoken`, and the `ai` SDK.
- The [initial API runner](bench/scoreboard-v1/run-product.mts) and [ts3 runner](bench/scoreboard-v1/ts3/run.mts) send the test to an API. Use your own test key through `BELCORE_API_KEY`. Historical variants document request shapes and scoring. A live API replay can measure today's deployment.

## Coming next

- **Long histories.** The same question types over three years of dated conversation per customer.
- **Changes that take effect later.** "Family drivers only, starting next month": does the system answer the old value before that date and the new value after it?

Each new test gets its preregistration posted here before it runs.

## Record: testing our own memory API

Kept as a record of how our own product was measured, broke and was fixed with this test. Our evaluations of other systems never compare it with or recommend it over them.

| Measure | Initial trial 2 | fix2, no message timestamps | ts2, timestamps | ts3, timestamps |
|---|---:|---:|---:|---:|
| Overall | 287/360 | 299/360 | 312/360 | 290/360 |
| Date said | 0/30 | 14/30 | 30/30 | 30/30 |
| Corrected facts | 60/60 | 60/60 | 60/60 | 60/60 |
| Days between | 0/30 | 0/30 | 16/30 | 0/30 |
| Counting | 39/45 | 38/45 | 15/45 | 19/45 |

The initial run exposed a date-handling defect in the product. Subsequent runs changed the product and reused the same synthetic test questions. The ts3 date and correction scores were high, and overall accuracy, interval arithmetic, and counting fell short of the preregistered expectations. ts3 had 0 server errors in 1,080 full-run requests. ts1 stopped at 972 recorded answers with six HTTP 502 errors. It has no final score. After reviewing ts3, we restored the production deployment used for ts2. The archived scores are unchanged.

See [initial results](bench/scoreboard-v1/RESULT-product.txt), [fix2](bench/scoreboard-v1/fix2/RESULT.txt), [ts2](bench/scoreboard-v1/ts2/RESULT.txt), and [ts3](bench/scoreboard-v1/ts3/RESULT.txt). The historical ts3 result title retains an earlier version label. The [ts3 preregistration](bench/scoreboard-v1/ts3/PREREG.md) records what the final run measured.

## Citation

If you use the AI Memory Date Test, please cite:

```bibtex
@techreport{yu2026rememberingwhen,
  title       = {Remembering When: A Preregistered Test of Dates in AI Memory Systems},
  author      = {Yu, Evelyn},
  institution = {belcore (Terracore)},
  year        = {2026},
  month       = nov,
  type        = {Technical report},
  number      = {v1},
  url         = {https://github.com/terracore-kr/ai-memory-date-test}
}
```

MIT licensed. See [LICENSE](LICENSE).
