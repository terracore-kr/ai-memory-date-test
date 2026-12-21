// Export the 360 questions for use in any evaluation tool, with no model calls.
//   npx tsx quickstart/export.mts                 # writes quickstart/questions-360.jsonl
//   npx tsx quickstart/export.mts --out my.jsonl
// One line per question: {qid, customer, customerName, type, question, sessions}.
// "sessions" is the full conversation history for that customer, in date order, the same messages run.mts sends.
// Answer keys are not exported. Feed the sessions into your memory system once per customer, ask the questions,
// then write one line per answer as {"qid", "customer", "rep", "answer"} and score it with score.mts or report.mts.
import { existsSync, writeFileSync } from "node:fs"
import { customers, sessionMessages } from "../bench/scoreboard-v1/common.mts"

const i = process.argv.indexOf("--out")
const out = i > 0 ? process.argv[i + 1] : "quickstart/questions-360.jsonl"
if (existsSync(out)) throw new Error(`${out} exists; refusing to overwrite`)
const lines: string[] = []
for (const c of customers) {
  const sessions = c.sessions.map((date, s) => ({ date, messages: sessionMessages(c, s).map((m) => ({ ...m, timestamp: date })) }))
  for (const f of c.facts) lines.push(JSON.stringify({ qid: f.id, customer: c.id, customerName: c.name, type: f.type, question: f.question, sessions }))
}
writeFileSync(out, lines.join("\n") + "\n")
console.log(`${lines.length} questions from ${customers.length} customers written to ${out}`)
