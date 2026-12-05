"""Score one or more Years Later runs with the published scorer, and the majority over runs.

python3 quickstart/score_runs.py <set> <answers-r1.jsonl> [<answers-r2.jsonl> ...]

Each file is graded with score_answers_v3r.judge, the same rules as the
reference scores. With several files, a question counts as correct when more
than half of the runs are graded correct. Every scored question is included
(open and sealed splits). The sha256 lines let others check that a submitted
file is the one that was scored.
"""
import hashlib, json, os, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from score_answers_v3r import judge  # noqa: E402


def load(path):
    answers = {}
    with open(path) as f:
        for line in f:
            if line.strip():
                row = json.loads(line)
                answers[row["qid"]] = row.get("answer")
    return answers


def main():
    if len(sys.argv) < 3 or sys.argv[1] not in ("practice", "fresh-v1", "fresh-v2"):
        print(__doc__.strip())
        sys.exit(1)
    qs = json.load(open(os.path.join(HERE, "..", "data", sys.argv[1], "questions.json")))
    files = sys.argv[2:]
    runs = [load(p) for p in files]
    for p in files:
        print(f"sha256 {hashlib.sha256(open(p, 'rb').read()).hexdigest()}  {os.path.basename(p)}")

    per_run = [defaultdict(int) for _ in runs]
    majority = defaultdict(lambda: [0, 0])
    for q in qs:
        hits = 0
        for i, answers in enumerate(runs):
            ok = judge(q, answers.get(q["qid"])) == "correct"
            hits += ok
            per_run[i][q["type"]] += ok
            per_run[i]["ALL"] += ok
        for key in (q["type"], "ALL"):
            majority[key][0] += hits * 2 > len(runs)
            majority[key][1] += 1

    print(f"set={sys.argv[1]}  questions={majority['ALL'][1]}  runs={len(runs)}")
    for i, p in enumerate(files):
        print(f"  run {i + 1}: {per_run[i]['ALL']}/{majority['ALL'][1]}  {os.path.basename(p)}")
    label = "majority" if len(runs) > 1 else "score"
    for key in ["ALL"] + sorted(k for k in majority if k != "ALL"):
        right, n = majority[key]
        print(f"  {label} {key:<15} {right:>3}/{n:<3} {right / n * 100:5.1f}%")


if __name__ == "__main__":
    main()
