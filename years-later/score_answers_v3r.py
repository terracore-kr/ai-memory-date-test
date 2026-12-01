"""(v3r: 세기 답에서 단위가 붙은 숫자를 세지 않게 고침 — 나머지는 lhbench-v0/score_answers.py 와 같다)
답변 채점 — 모델 호출 없음(채점용 AI를 쓰지 않는다. 같은 답은 언제나 같은 점수).
python3 score_answers_v3r.py <questions.json> <answers.jsonl> [--split open|sealed|all]
answers.jsonl 한 줄: {"qid": "...", "answer": "시스템이 낸 답 문장"}

판정
- 값 질문: 답에 accept 의 한 묶음이 모두 들어 있으면 정답. (대소문자·문장부호 무시, 낱말 첫머리 기준)
    · 정답 표현과 reject(옛 값·다른 값)가 함께 들어 있으면 정답으로 치지 않고 '다른 값도 언급'으로 따로 센다.
      (정답률 = 정답 표현만 있는 답의 비율. 답은 값만 간결하게 내는 것을 전제로 한다.)
    · accept 는 없고 reject 만 있으면 '옛 값으로 답함'.
- 세기 질문: 답에 나온 숫자가 정답 숫자와 같으면 정답. 숫자가 여러 개면 맨 처음 숫자로 본다(연도 꼴 네 자리는 건너뜀).
- 답이 없거나 "모른다"는 오답. 답하지 않은 질문도 오답으로 센다."""
import json, sys, re
from collections import defaultdict
WORDS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split())}
def norm(t): return " " + re.sub(r"[^a-z0-9]+", " ", str(t).lower()).strip() + " "
def has(ans_n, phrase):
    """구절이 낱말 단위로 들어 있는가. 끝 낱말의 복수형(s, es)만 허용한다.
    "train" 은 "trains" 와 맞고 "training"·"strain" 과는 안 맞는다. "450" 은 "4500" 과 안 맞는다."""
    p = norm(phrase).strip()
    return re.search(r"(?<![a-z0-9])" + re.escape(p) + (r"" if p[-1:].isdigit() else r"(?:s|es)?") + r"(?![a-z0-9])", ans_n) is not None
def any_alt(ans_n, alts): return any(all(has(ans_n, p) for p in alt) for alt in alts)
def first_number(ans):
    """답에서 세기 숫자를 찾는다. 낱말 단위로 보고, 숫자에 글자가 붙은 낱말("5Ks", "10K", "X-T4" 의 T4)과 연도 꼴 네 자리는 건너뛴다.
    (2026-11-13: "A few 5Ks and a couple of shorter races" 가 정답 5 로 채점된 일이 있었다.)"""
    for tok in re.findall(r"[a-z0-9]+", str(ans).lower()):
        if tok.isdigit():
            if len(tok) == 4 and 1900 <= int(tok) <= 2099: continue
            return int(tok)
        if tok in WORDS: return WORDS[tok]
    return None
def judge(q, ans):
    if ans is None or not str(ans).strip(): return "no_answer"
    if q["type"] == "count": return "correct" if first_number(ans) == int(q["answer"]) else "wrong"
    a = norm(ans); ok = any_alt(a, q["accept"]); rj = any_alt(a, q.get("reject") or [])
    return "correct_mixed" if ok and rj else "correct" if ok else "stale" if rj else "wrong"
def main():
    qs = json.load(open(sys.argv[1])); split = sys.argv[sys.argv.index("--split") + 1] if "--split" in sys.argv else "open"
    ans = {}
    for l in open(sys.argv[2]):
        if l.strip(): r = json.loads(l); ans[r["qid"]] = r.get("answer")
    T = defaultdict(lambda: defaultdict(int)); detail = []
    for q in qs:
        if split != "all" and q["split"] != split: continue
        v = judge(q, ans.get(q["qid"])); detail.append({"qid": q["qid"], "type": q["type"], "verdict": v})
        for k in (q["type"], "ALL"): T[k][v] += 1; T[k]["n"] += 1
    print(f"split={split}  questions={T['ALL']['n']}")
    for k in ["ALL"] + sorted(x for x in T if x != "ALL"):
        s = T[k]; n = s["n"]
        print(f"  {k:<15} n={n:>3}  accuracy {s['correct']/n*100:5.1f}%  | also-mentions-other-value {s['correct_mixed']/n*100:4.1f}%  stale {s['stale']/n*100:4.1f}%  wrong {s['wrong']/n*100:4.1f}%  no answer {s['no_answer']/n*100:4.1f}%")
    return detail
if __name__ == "__main__": main()
