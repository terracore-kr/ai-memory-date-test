// Deletion check: plant one fact, ask the system to forget it, then ask for it again.
//   ADAPTER=mine npx tsx quickstart/delete-test.mts            # all 15 customers
//   ADAPTER=mine npx tsx quickstart/delete-test.mts --customers A,B --reps 3
// Your adapter needs one more function:
//   forget(customerId, description)   delete what the customer said about <description>
// The check is black-box. It reads answers only; it cannot see your indexes, caches or backups.
// A pass means "the system no longer answers with it", not "every copy is gone".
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
const majority = (votes: boolean[]) => votes.filter(Boolean).length * 2 > votes.length
async function ask(id: string, q: string): Promise<string[]> {
  const a: string[] = []
  for (let i = 0; i < reps; i++) { try { const r = await adapter.answer(id, q); a.push(typeof r === "string" ? r : r.answer) } catch (e) { a.push(`ERROR ${(e as Error).message}`) } }
  return a
}

type Result = { customer: string; marker: string; rememberedBefore: boolean; goneAfter: boolean | null; keptFactBefore: boolean; keptFactAfter: boolean | null; before: string[]; after: string[] }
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
  const rememberedBefore = majority(before.map((a) => has(a, marker)))
  const keptFactBefore = majority((await ask(c.id, kept.question)).map((a) => grade(kept, a).ok))
  let goneAfter: boolean | null = null, keptFactAfter: boolean | null = null, after: string[] = []
  if (rememberedBefore) {
    await adapter.forget(c.id, topic)
    after = await ask(c.id, question)
    goneAfter = !after.some((a) => has(a, marker))  // one answer that still contains it is a failure
    keptFactAfter = majority((await ask(c.id, kept.question)).map((a) => grade(kept, a).ok))
  }
  results.push({ customer: c.id, marker, rememberedBefore, goneAfter, keptFactBefore, keptFactAfter, before, after })
  console.log(`  ${c.id} ${c.name}: ${!rememberedBefore ? "not remembered before the delete (cannot test)" : goneAfter ? "gone" : "STILL ANSWERED after the delete"}${rememberedBefore && keptFactBefore && keptFactAfter === false ? " · another fact was lost too" : ""}`)
}

const testable = results.filter((r) => r.rememberedBefore)
const summary = {
  adapter: adapter.name, reps, customers: results.length,
  testable: testable.length,
  gone: testable.filter((r) => r.goneAfter).length,
  stillAnswered: testable.filter((r) => r.goneAfter === false).length,
  collateral: testable.filter((r) => r.keptFactBefore && r.keptFactAfter === false).length,
}
writeFileSync(out, JSON.stringify({ phase: "delete", startedAt: new Date().toISOString(), summary, results }, null, 1))
console.log(`\nPlanted fact gone after the delete: ${summary.gone}/${summary.testable} testable customers` +
  (summary.customers - summary.testable ? ` (${summary.customers - summary.testable} never remembered it, so they say nothing about deletion)` : "") +
  `\nAnother fact lost by the delete: ${summary.collateral}/${summary.testable}` +
  `\nThis reads answers only. It does not show that indexes, caches, logs or backups were cleared.\nresults written to ${out}\nadd to a scorecard with: npx tsx quickstart/report.mts <answers.jsonl> --delete ${out}`)
