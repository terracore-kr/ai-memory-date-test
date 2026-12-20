// Connect a memory system over HTTP, without editing TypeScript.
//   MEMORY_URL=http://localhost:8000 ADAPTER=http npx tsx quickstart/run.mts
// Your service answers three POST requests with JSON bodies:
//   POST {MEMORY_URL}/reset   {"customerId": "A"}
//   POST {MEMORY_URL}/ingest  {"customerId": "A", "session": {"date": "2026-03-01", "messages": [{"role","content","timestamp"}]}}
//   POST {MEMORY_URL}/answer  {"customerId": "A", "question": "..."}   ->  {"answer": "plain text, or unknown"}
//        optional: also return "shown" (the memory text given to the model) to split retrieval from answering
// Optional: MEMORY_TOKEN is sent as "Authorization: Bearer ...". MEMORY_NAME labels the results.
import type { MemoryAdapter } from "./adapter.mts"

const base = (process.env.MEMORY_URL ?? "").replace(/\/$/, "")
async function post(path: string, body: unknown): Promise<any> {
  if (!base) throw new Error("set MEMORY_URL to your service, e.g. http://localhost:8000")
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", ...(process.env.MEMORY_TOKEN ? { authorization: `Bearer ${process.env.MEMORY_TOKEN}` } : {}) },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${path}`)
  const text = await res.text()
  return text ? JSON.parse(text) : {}
}

export const http: MemoryAdapter = {
  name: process.env.MEMORY_NAME ?? `http ${base || "(MEMORY_URL not set)"}`,
  async reset(customerId) { await post("/reset", { customerId }) },
  async ingest(customerId, session) { await post("/ingest", { customerId, session }) },
  async answer(customerId, question) {
    const data = await post("/answer", { customerId, question })
    if (typeof data.answer !== "string") throw new Error("/answer must return {\"answer\": \"...\"}")
    return typeof data.shown === "string" ? { answer: data.answer, shown: data.shown } : data.answer
  },
  // Used only by delete-test.mts. Your service deletes what the customer said about `description`.
  //   POST {MEMORY_URL}/forget  {"customerId": "A", "description": "the nickname of their old bicycle"}
  async forget(customerId, description) { await post("/forget", { customerId, description }) },
}
