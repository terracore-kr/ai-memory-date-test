# Years Later — a long-history memory benchmark

Years Later evaluates whether a conversational assistant can find the specific evidence it needs across three years of synthetic customer histories. Questions cover current values, prior values, counts, old single events, and preferences or facts stated once.

## Datasets

| Set | Customers | Scored questions | Excluded at audit | Use in the paper |
|---|---:|---:|---:|---|
| practice | 9 | 367 | 38 | Development and diagnostics |
| fresh-v1 | 10 | 396 | 54 | Original unseen-customer comparison |
| fresh-v2 | 10 | 398 | 52 | Originally sealed for a separate comparison, opened and later reused for development |

Each customer JSONL file contains the full conversation, one session per line, with the session date and all turns. Turn IDs are zero-based within a customer and follow source conversation order. Each set's `questions.json` contains the question, category, reference answer, scorer alternatives, and evidence turn groups. IDs within a group are alternative source turns for that piece of evidence. An item can require several groups. `exclusions.json` lists the original audit exclusions and reasons. `data/practice/flags.json` lists five ambiguous count questions and 15 possible filler contamination cases. Flagged questions remain scored.

## Run it on your own memory system

You need Node.js 20+ and Python 3. Nothing to install.

1. **Check the harness (free).** The built-in adapter answers "unknown" to everything.
   ```sh
   node quickstart/run.cjs practice --customers gen02
   python3 quickstart/score_runs.py practice quickstart/answers-unknown-practice-r1.jsonl
   ```
2. **Connect your system.** Copy [`quickstart/adapter.cjs`](quickstart/adapter.cjs) and fill in three functions: `reset` (empty memory for one customer), `ingest` (called once per session, oldest first, with the session date and turns) and `answer` (returns a short answer, or "unknown"). Your adapter sees only the conversations, the question and the date the question is asked. It never sees the reference answers or the evidence labels.
3. **Count, then run.** `--dry-run` prints the sessions, turns and answer calls without calling anything, so you can estimate your own cost first.
   ```sh
   node quickstart/run.cjs practice --adapter ./my-adapter.cjs --dry-run
   node quickstart/run.cjs practice --adapter ./my-adapter.cjs --runs 3
   python3 quickstart/score_runs.py practice quickstart/answers-*-practice-r*.jsonl
   ```
   Each run writes its own file and never overwrites one. With three runs, a question counts as correct when at least two runs are correct, the same rule as the reference fresh-v2 score.

Use `practice` while you build. Run `fresh-v1` or `fresh-v2` once, at the end, and report that number: once you tune on a set, it becomes development data for you.

## Results from other systems

Open a [Years Later results issue](../../../issues/new?template=submit-years-later.yml) with every answers file you scored. We re-score them with the scorer below, with no model calls, and add the result here with your system name and version, whatever the score.

| System | Version | Set | Correct | Runs | Submitted by | Re-scored |
|---|---|---|---:|---:|---|---|
| R-9k reference (this repository) | text-embedding-3-small, gpt-4.1-mini | practice | 240/367 | 1 | maintainers | yes |
| R-9k reference (this repository) | text-embedding-3-small, gpt-4.1-mini | fresh-v2 | 279/398 | 3 | maintainers | reported in the paper; answer files not included |
| *(yours here)* | | | | | | |

Results are self-run by each submitter on their own setup. They show how a system did on this data, not a ranking of products.

## Re-score the included answers offline

Python 3, standard library only.

```sh
python3 score_answers_v3r.py data/practice/questions.json reference/practice-r9k.jsonl --split all
```

The scorer counts only `correct`. Value questions use accepted aliases and distinguish answers that also mention a rejected value. Count questions use the first eligible number. Missing answers count as incorrect. Use `--split all` to include every scored question in the selected file.

## Run R-9k or E1

Node.js 20+ is required. Install the pinned tokenizer with `npm install` and set `BENCH_GATEWAY_TOKEN` in your shell using your own Vercel AI Gateway credential. The following commands send synthetic turns and questions to the provider and may incur costs. The runner creates a new output file per run.

```sh
node run-baseline.cjs practice r9k practice-r9k-run.jsonl --run
node run-baseline.cjs practice e1 practice-e1-run.jsonl --run
python3 score_answers_v3r.py data/practice/questions.json practice-e1-run.jsonl --split all
```

Both conditions embed each trimmed user turn and the question independently. R-9k uses `text-embedding-3-small` (1,536 dimensions), and E1 uses `text-embedding-3-large` (3,072 dimensions). They rank by inner product, break ties by source order, and take up to 160 turns within a 9,000-token budget. Selected turns are returned to source order. The saved reference answer prompt includes the selected turns' source dates. Embedding input is the turn text alone. Both use GPT-4.1 mini at temperature 0 with a 200-token output limit and the same system prompt. New provider responses can differ.

The runner performs one repeat per invocation. The reported fresh-v2 R-9k score uses three runs. To reproduce that aggregation, use three distinct output files, grade each independently, and count a question correct if at least two runs are graded `correct`.

## Reference scores

| Set | Condition | Correct | Accuracy |
|---|---|---:|---:|
| practice | R-9k | 240/367 | 65.4% |
| practice | E1 | 263/367 | 71.7% |
| fresh-v2 | R-9k, three-run majority | 279/398 | 70.1% |
| fresh-v1 | G, gold evidence only | 360/396 | 90.9% |

G gives only the annotated evidence to the answer model. The G score is a reference measurement. The runnable conditions provided here are R-9k and E1.

## Limitations

These are LLM-generated synthetic English conversations. Some filler turns contain plausible facts missing from or conflicting with the generator's reference record. The flags identify reviewed candidates and do not establish causal effects. The counting rubric also leaves some scope questions unresolved. Results characterize these datasets and settings. Once a set has been opened or used for tuning, treat it as development data for that method.

## Citation and licenses

Belcore Research (Terracore). *The Evidence Was at Rank 500: A Preregistered Diagnosis of AI Memory over Three-Year Customer Histories*. Zenodo. [10.5281/zenodo.24699845](https://doi.org/10.5281/zenodo.24699845).

Dataset files, reference outputs, and reference scores are licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Code is licensed under the MIT License in `LICENSE-CODE`. Attribute Belcore Research (Terracore) and cite the paper for reuse of the data. See `LICENSE-DATA` for the scope. Verify the shipped files from the package root with `shasum -a 256 -c CHECKSUMS.txt`.

## Check your retrieval ranks offline

Export one function from a local CommonJS module. It receives the question and
customer conversation and returns a ranked array of unique turn IDs, best
first. The search function receives no reference answers or evidence labels.
A locally stored ranking is enough:

```js
const rankings = require('./my-rankings.json');
module.exports = ({ qid }) => rankings[qid];
```

Run `node rank-check.cjs practice ./my-adapter.cjs ./rank-report.json`.
The checker itself makes no network calls. Supply the full ranking to measure
the median and identify misses below rank 160. An omitted turn is reported as
unranked. For an evidence group with alternative turns, the best rank counts.
The inside fraction is over all evidence groups. Complete recall requires every
group in a question to be inside the rank cutoff. This rank-only check does not
apply a token budget or measure answer accuracy.

`reference/r9k-evidence-ranks.json` contains R-9k reference results computed
offline from saved vectors for practice and fresh-v1. There is no packaged
full-ranking reference for fresh-v2. E1 is the available alternative retrieval
baseline.

Want the full report (rank diagnosis, where answers break, what a ranking change would recover)? belcore.xyz/audit
