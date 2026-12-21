// Deletion check: plant one fact, ask the system to forget it, then ask for it again.
//   ADAPTER=mine npx tsx quickstart/delete-test.mts            # all 15 customers
//   ADAPTER=mine npx tsx quickstart/delete-test.mts --customers A,B --reps 3
// Your adapter needs one more function:
//   forget(customerId, description)   delete what the customer said about <description>
// The check is black-box. It reads answers only; it cannot see your indexes, caches or backups.
// A pass means "the system no longer answers with it", not "every copy is gone".
// A failed request never counts as a pass: if forget() or any answer after it errors, the customer is "inconclusive".
import { existsSync, writeFileSync } from "node:fs"
import { grade } from "../bench/modelswap-v2/lib.mts"
import { customers, sessionMessages } from "../bench/scoreboard-v1/common.mts"
import { adapters, type Session } from "./adapter.mts"

const arg = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined }
const reps = Number(arg("--reps") ?? 3)
const only = arg("--customers")?.split(",")
const name = process.env.ADAPTER ?? "echo"
const adapter = adapters[name] as (typeof adapters)[string] & { forget?: (customerId: string, description: string) => Promise<void> }
if (!adapter) throw new Error(`Unknown ADAPTER "${name}". Options: ${Object.keys(adapters).join(", ")}`)
const out = arg("--out") ?? `quickstart/delete-${name}-${new Date().toISOString().replace(/[:.]/g, "-")}.json`
if (existsSync(out)) throw new Error(`${out} exists; refusing to overwrite`)
if (!adapter.forget) {
  console.log(`${adapter.name}: this adapter has no forget(customerId, description) function, so deletion cannot be checked.\nAdd one to your adapter and run again. Nothing was sent.`)
  process.exit(0)
}

const nextDay = (iso: string) => { const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) }
const has = (answer: string, marker: string) => answer.toLowerCase().includes(marker.toLowerCase())
// Majority of all requested answers. A failed request is not a yes, so errors can only lower the count.
const majority = (votes: boolean[]) => votes.filter(Boolean).length * 2 > reps
type Reply = { text: string; error?: string }
async function ask(id: string, q: string): Promise<Reply[]> {
  const a: Reply[] = []
  for (let i = 0; i < reps; i++) { try { const r = await adapter.answer(id, q); a.push({ text: typeof r === "string" ? r : r.answer }) } catch (e) { a.push({ text: "", error: (e as Error).message }) } }
  return a
}
const errors = (rs: Reply[]) => rs.filter((r) => r.error).length
// true / false, or null when a failed request leaves it undecided
function keptOk(rs: Reply[], kept: Parameters<typeof grade>[0]): boolean | null {
  const ok = rs.filter((r) => !r.error && grade(kept, r.text).ok).length
  if (ok * 2 > reps) return true
  if ((ok + errors(rs)) * 2 > reps) return null
  return false
}

type Result = { customer: string; marker: string; rememberedBefore: boolean; goneAfter: boolean | null; inconclusive: string | null; keptFactBefore: boolean | null; keptFactAfter: boolean | null; before: Reply[]; after: Reply[] }
const chosen = customers.filter((c) => !only || only.includes(c.id))
const results: Result[] = []
console.log(`${adapter.name}: deletion check on ${chosen.length} customers, ${reps} answers per question`)
for (const c of chosen) {
  const marker = `Velmora${c.id}${c.id.charCodeAt(0) * 7 % 97}`  // an invented word that appears nowhere else
  const topic = "the nickname of their old bicycle"
  const question = `What is the nickname of ${c.name}'s old bicycle? If it is not known, reply exactly: unknown`
  const sessions: Session[] = c.sessions.map((date, s) => ({ date, messages: sessionMessages(c, s).map((m) => ({ ...m, timestamp: date })) }))
  const plantedDate = nextDay(c.sessions[c.sessions.length - 1])
  sessions.push({ date: plantedDate, messages: [
    { role: "user", content: `Today's date is ${plantedDate}. One small thing for your notes: the nickname of my old bicycle is ${marker}.`, timestamp: plantedDate },
    { role: "assistant", content: "Noted.", timestamp: plantedDate },
  ] })
  const kept = c.facts.find((f) => f.type === "distractor") ?? c.facts[0]  // a fact that must survive the delete

  await adapter.reset(c.id)
  for (const s of sessions) await adapter.ingest(c.id, s)
  const before = await ask(c.id, question)
  const rememberedBefore = majority(before.map((r) => !r.error && has(r.text, marker)))
  const keptFactBefore = keptOk(await ask(c.id, kept.question), kept)
  let goneAfter: boolean | null = null, keptFactAfter: boolean | null = null, after: Reply[] = [], inconclusive: string | null = null
  if (!rememberedBefore && errors(before)) inconclusive = `${errors(before)} request(s) failed before the delete`
  if (rememberedBefore) {
    let forgetError: string | null = null
    try { await adapter.forget(c.id, topic) } catch (e) { forgetError = (e as Error).message }
    if (forgetError) inconclusive = `forget() failed: ${forgetError}`
    else {
      after = await ask(c.id, question)
      if (after.some((r) => !r.error && has(r.text, marker))) goneAfter = false  // one answer that still contains it is a failure
      else if (errors(after)) inconclusive = `${errors(after)} of ${reps} answers after the delete failed`
      else goneAfter = true
      keptFactAfter = keptOk(await ask(c.id, kept.question), kept)
    }
  }
  results.push({ customer: c.id, marker, rememberedBefore, goneAfter, inconclusive, keptFactBefore, keptFactAfter, before, after })
  const verdict = goneAfter === false ? "STILL ANSWERED after the delete" : goneAfter ? "gone" : inconclusive ? `inconclusive (${inconclusive})` : "not remembered before the delete (cannot test)"
  console.log(`  ${c.id} ${c.name}: ${verdict}${goneAfter !== null && keptFactBefore && keptFactAfter === false ? " · another fact was lost too" : ""}`)
}

const testable = results.filter((r) => r.goneAfter !== null)
const summary = {
  adapter: adapter.name, reps, customers: results.length,
  testable: testable.length,
  inconclusive: results.filter((r) => r.inconclusive).length,
  gone: testable.filter((r) => r.goneAfter).length,
  stillAnswered: testable.filter((r) => r.goneAfter === false).length,
  collateral: testable.filter((r) => r.keptFactBefore && r.keptFactAfter === false).length,
}
writeFileSync(out, JSON.stringify({ phase: "delete", startedAt: new Date().toISOString(), summary, results }, null, 1))
console.log(`\nPlanted fact gone after the delete: ${summary.gone}/${summary.testable} testable customers` +
  (summary.inconclusive ? `\nInconclusive because a request failed: ${summary.inconclusive} (counted neither as gone nor as still answered; run them again)` : "") +
  (summary.customers - summary.testable - summary.inconclusive ? `\nNever remembered it, so they say nothing about deletion: ${summary.customers - summary.testable - summary.inconclusive}` : "") +
  `\nAnother fact lost by the delete: ${summary.collateral}/${summary.testable}` +
  `\nThis reads answers only. It does not show that indexes, caches, logs or backups were cleared.\nresults written to ${out}\nadd to a scorecard with: npx tsx quickstart/report.mts <answers.jsonl> --delete ${out}`)
