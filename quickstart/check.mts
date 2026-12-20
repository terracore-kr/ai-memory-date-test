// One command: run the test, run the deletion check if your adapter can forget, and write the scorecard.
//   ADAPTER=mine npx tsx quickstart/check.mts
//   MEMORY_URL=http://localhost:8000 ADAPTER=http npx tsx quickstart/check.mts --customers A,B
// Options are passed through: --reps N, --customers A,B, --name "my system 1.2", --dry-run
import { execFileSync } from "node:child_process"
import { adapters } from "./adapter.mts"

const args = process.argv.slice(2)
const arg = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined }
const pass = (keys: string[]) => keys.flatMap((k) => (arg(k) ? [k, arg(k)!] : []))
const name = process.env.ADAPTER ?? "echo"
if (!adapters[name]) throw new Error(`Unknown ADAPTER "${name}". Options: ${Object.keys(adapters).join(", ")}`)
const stamp = new Date().toISOString().replace(/[:.]/g, "-")
const answers = `quickstart/answers-${name}-${stamp}.jsonl`, del = `quickstart/delete-${name}-${stamp}.json`
const tsx = (script: string, extra: string[]) => execFileSync("npx", ["tsx", script, ...extra], { stdio: "inherit", env: process.env })

if (args.includes("--dry-run")) { tsx("quickstart/run.mts", ["--dry-run", ...pass(["--reps", "--customers"])]); process.exit(0) }
console.log("1/3  questions")
tsx("quickstart/run.mts", ["--out", answers, ...pass(["--reps", "--customers"])])
const canForget = typeof (adapters[name] as { forget?: unknown }).forget === "function"
if (canForget) { console.log("\n2/3  deletion check"); tsx("quickstart/delete-test.mts", ["--out", del, ...pass(["--reps", "--customers"])]) }
else console.log("\n2/3  deletion check skipped: this adapter has no forget() function")
console.log("\n3/3  scorecard")
tsx("quickstart/report.mts", [answers, ...(canForget ? ["--delete", del] : []), ...pass(["--name"])])
