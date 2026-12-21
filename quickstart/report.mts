// Turn an answers file from quickstart/run.mts into a one-page scorecard (HTML). No model calls.
//   npx tsx quickstart/report.mts quickstart/answers-....jsonl [--out scorecard.html] [--name "my system 1.2"] [--delete delete-....json]
import { readFileSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { grade } from "../bench/modelswap-v2/lib.mts"
import { customers, TYPES, type Fact } from "../bench/scoreboard-v1/common.mts"

const file = process.argv[2]
if (!file || file.startsWith("--")) throw new Error("usage: npx tsx quickstart/report.mts <answers.jsonl> [--out file.html] [--name label]")
const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const raw = readFileSync(file, "utf8")
const lines = raw.trim().split("\n").map((l) => JSON.parse(l))
const header = lines.find((l) => l.phase === "header") ?? {}
const rows = lines.filter((l) => l.qid)
const name = arg("--name") ?? header.adapter ?? "unnamed system"
const out = arg("--out") ?? file.replace(/\.jsonl$/, "") + "-scorecard.html"

const LABEL: Record<string, [string, string]> = {
  date: ["Date said", "When did the customer say it?"],
  corrected: ["Corrected facts", "The customer changed a fact. Which value is current?"],
  days: ["Days between", "How many days passed between two things the customer said?"],
  order: ["Which came first", "Order of two events"],
  count: ["Counting", "How many times, or how many items"],
  distractor: ["Someone else's fact", "A fact about another person is mixed in"],
  apply: ["Apply a condition", "\"Only on business trips\" and similar"],
  none: ["No answer exists", "The right answer is \"unknown\""],
}
const ORDER = ["date", "corrected", "days", "order", "count", "distractor", "apply", "none"].filter((t) => TYPES.includes(t))

// How a wrong answer went wrong. Reads only the answer text; it does not see your retrieval.
function failure(f: Fact, answers: string[]): string {
  const a = answers.map((x) => String(x).toLowerCase())
  if (a.every((x) => x.startsWith("error"))) return "The system returned an error"
  const most = (test: (x: string) => boolean) => a.filter(test).length * 2 > a.length
  if (f.kind === "unknown") return "Answered, where the right answer was \"unknown\""
  if (most((x) => x.includes("unknown"))) return "Said \"unknown\", but the answer was in the conversation"
  if (f.kind === "date") return "Gave a different date"
  if (f.kind === "number") return "Gave a different number"
  if (f.kind === "yesno") return "Gave the opposite answer"
  if ((f.mustNot ?? []).length && most((x) => (f.mustNot ?? []).some((b) => x.includes(b.toLowerCase())))) {
    return f.type === "corrected" ? "Gave the old value, or both values" : f.type === "distractor" ? "Gave the other person's fact" : "Gave the value it was told not to use"
  }
  return "Gave something else"
}
const expected = (f: Fact): string =>
  f.kind === "date" ? f.date! : f.kind === "number" ? String(f.number) : f.kind === "yesno" ? (f.yes ? "yes" : "no") : f.kind === "unknown" ? "unknown" : (f.must ?? []).map((g) => g.join(" / ")).join(" + ")

type Row = { f: Fact; pass: boolean; answers: string[]; why?: string; shown?: boolean }
const results: Row[] = []
let errors = 0
for (const c of customers) for (const f of c.facts) {
  const answers = rows.filter((r) => r.qid === f.id).map((r) => String(r.answer))
  if (!answers.length) continue
  errors += answers.filter((x) => x.startsWith("ERROR")).length
  const votes = answers.map((x) => grade(f, x).ok)
  const pass = votes.filter(Boolean).length * 2 > votes.length
  const ev = rows.filter((r) => r.qid === f.id && typeof r.evidence === "boolean").map((r) => r.evidence as boolean)
  const shown = ev.length ? ev.filter(Boolean).length * 2 > ev.length : undefined
  results.push({ f, pass, answers, why: pass ? undefined : failure(f, answers), shown })
}
if (!results.length) throw new Error("no scored answers in this file")

const by = (t: string) => results.filter((r) => r.f.type === t)
const total = results.length, ok = results.filter((r) => r.pass).length
const full = customers.reduce((n, c) => n + c.facts.length, 0)
const partial = total < full
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!)
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0)

// Optional section: was the needed text in front of the model? Only when the adapter returned `shown`.
const traced = results.filter((r) => r.shown !== undefined && r.f.ev.length > 0)
const evHtml = !traced.length ? "" : (() => {
  const w = traced.filter((r) => !r.pass), n = (rs: Row[]) => rs.length
  return `<h2>Retrieval or answering?</h2><table>
<tr><td><b>Wrong, and the needed text was not shown to the model</b><span class="sub">Look at what your system stores and selects</span></td><td class="num">${n(w.filter((r) => !r.shown))}</td></tr>
<tr><td><b>Wrong, although the needed text was shown</b><span class="sub">Look at how the model uses what it is given</span></td><td class="num">${n(w.filter((r) => r.shown))}</td></tr>
<tr><td><b>Right, but the needed text was not shown</b><span class="sub">A right answer with nothing under it</span></td><td class="num">${n(traced.filter((r) => r.pass && !r.shown))}</td></tr>
</table><div class="sub2">Checks only whether the marker words for each question were in the shown text, not whether dates or order came with them. ${traced.length} questions traced.</div>`
})()

// Optional deletion section, from quickstart/delete-test.mts
const delFile = arg("--delete")
const del = delFile ? JSON.parse(readFileSync(delFile, "utf8")).summary as { customers: number; testable: number; gone: number; stillAnswered: number; collateral: number; inconclusive?: number } : null
const delHtml = !del ? "" : `<h2>Deletion check</h2><table>
<tr><td><b>Planted fact gone after a delete request</b><span class="sub">One invented fact per customer, deleted, then asked for again</span></td><td class="num">${del.gone}/${del.testable}</td></tr>
<tr><td><b>Still answered after the delete</b></td><td class="num">${del.stillAnswered}/${del.testable}</td></tr>
<tr><td><b>Another fact lost by the delete</b></td><td class="num">${del.collateral}/${del.testable}</td></tr>${del.inconclusive ? `
<tr><td><b>Inconclusive: a request failed</b><span class="sub">Not counted as gone. Run these customers again.</span></td><td class="num">${del.inconclusive}</td></tr>` : ""}
</table><div class="sub2">${del.customers - del.testable - (del.inconclusive ?? 0) ? `${del.customers - del.testable - (del.inconclusive ?? 0)} of ${del.customers} customers never remembered the planted fact, so they say nothing about deletion. ` : ""}Answers only: this does not show that indexes, caches, logs or backups were cleared.</div>`

const typeRows = ORDER.filter((t) => by(t).length).map((t) => {
  const r = by(t), p = r.filter((x) => x.pass).length, w = pct(p, r.length)
  const tone = w >= 90 ? "good" : w >= 60 ? "mid" : "low"
  return `<tr><td><b>${LABEL[t][0]}</b><span class="sub">${LABEL[t][1]}</span></td><td class="bar"><div class="track"><div class="fill ${tone}" style="width:${w}%"></div></div></td><td class="num">${p}/${r.length}</td></tr>`
}).join("")

const wrong = results.filter((r) => !r.pass)
const causes = new Map<string, Row[]>()
for (const r of wrong) causes.set(r.why!, [...(causes.get(r.why!) ?? []), r])
const causeRows = [...causes.entries()].sort((a, b) => b[1].length - a[1].length).map(([why, rs]) => {
  const types = [...new Set(rs.map((r) => LABEL[r.f.type][0]))].join(", ")
  return `<tr><td>${esc(why)}</td><td class="num">${rs.length}</td><td class="sub2">${esc(types)}</td></tr>`
}).join("")

// Up to three examples (one when the deletion section is shown), one per cause first.
const maxExamples = (del ? 1 : 0) + (traced.length ? 1 : 0) >= 2 ? 0 : del || traced.length ? 1 : 3
const examples: Row[] = []
for (const rs of [...causes.values()].sort((a, b) => b.length - a.length)) if (examples.length < maxExamples) examples.push(rs[0])
for (const r of wrong) if (examples.length < maxExamples && !examples.includes(r)) examples.push(r)
const exampleRows = examples.map((r) =>
  `<tr><td>${esc(r.f.question.length > 120 ? r.f.question.slice(0, 117) + "…" : r.f.question)}</td><td>${esc(expected(r.f))}</td><td>${esc(r.answers[0].slice(0, 90))}</td></tr>`).join("")

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>AI memory scorecard: ${esc(name)}</title><style>
@page{size:A4;margin:14mm}
*{box-sizing:border-box}
body{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#16202b;font-size:9.2pt;line-height:1.32;max-width:182mm;margin:0 auto;padding:0}
h1{font-size:17pt;margin:0}
.kicker{font-size:8.5pt;letter-spacing:.08em;text-transform:uppercase;color:#5b6b7b}
.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #16202b;padding-bottom:2mm;margin-bottom:2.5mm}
.score{font-size:30pt;font-weight:700;line-height:1;white-space:nowrap;flex-shrink:0;margin-left:6mm}
.score small{font-size:11pt;font-weight:400;color:#5b6b7b}
h2{font-size:9.6pt;margin:2.8mm 0 .8mm;text-transform:uppercase;letter-spacing:.05em;color:#33475b}
table{width:100%;border-collapse:collapse}
td,th{padding:.7mm 1.5mm;border-bottom:1px solid #dde3ea;vertical-align:top;text-align:left}
th{font-size:8.5pt;color:#5b6b7b;font-weight:600}
.sub{display:block;font-size:7.8pt;color:#5b6b7b}
.sub2{font-size:8.5pt;color:#5b6b7b}
.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;width:17mm}
.bar{width:44%}
.track{background:#edf1f5;height:3.2mm;border-radius:2mm;margin-top:1.2mm}
.fill{height:100%;border-radius:2mm}
.good{background:#2f7d5b}.mid{background:#c7902b}.low{background:#b8463c}
.ex td{font-size:8.8pt}
.note{font-size:7.6pt;color:#5b6b7b;margin-top:2.4mm;border-top:1px solid #dde3ea;padding-top:2mm}
.warn{background:#fff6e0;border:1px solid #e3c577;padding:2mm 3mm;font-size:9pt;margin-bottom:3mm}
</style></head><body>
<div class="top"><div><div class="kicker">AI Memory Date Test · scorecard</div><h1>${esc(name)}</h1>
<div class="sub2">${header.startedAt ? "Run " + esc(String(header.startedAt).slice(0, 10)) + " · " : ""}majority of ${esc(String(header.reps ?? "?"))} answers per question · ${new Set(results.map((r) => r.f.id[0])).size} synthetic customers</div></div>
<div class="score">${ok}<small> / ${total}</small></div></div>
${partial ? `<div class="warn">Partial run: ${total} of ${full} questions. Scores from a subset are not comparable with full runs.</div>` : ""}
<h2>What your memory kept</h2>
<table>${typeRows}</table>
<h2>How the wrong answers went wrong (${wrong.length})</h2>
${wrong.length ? `<table><tr><th>What happened</th><th class="num">Questions</th><th>Where</th></tr>${causeRows}</table>` : "<p>No wrong answers.</p>"}
${evHtml}
${delHtml}
${examples.length ? `<h2>Examples</h2><table class="ex"><tr><th>Question</th><th>Expected</th><th>First answer</th></tr>${exampleRows}</table>` : ""}
<div class="note">
<b>For reference.</b> Sending the whole conversation with every question, with no memory system, scored 300/360 in the published run (16/30 on "date said"). Published runs are in the repository README; they are not a ranking.<br>
<b>What this is not.</b> A self-run on public, synthetic data. It is not a certification, a security result, or a comparison between products. The questions are public, so a system can be tuned to them.${errors ? `<br><b>Errors.</b> ${errors} answers were errors and count as wrong.` : ""}<br>
<b>Check it.</b> answers file sha256 ${createHash("sha256").update(raw).digest("hex").slice(0, 32)}… · re-score with <code>npx tsx quickstart/score.mts</code> · test and scorer: github.com/terracore-kr/ai-memory-date-test
</div></body></html>`
writeFileSync(out, html)
console.log(`${name}: ${ok}/${total}${partial ? " (partial run)" : ""} · ${wrong.length} wrong in ${causes.size} groups\nscorecard written to ${out}`)
