'use strict';
// Run Years Later on your own memory system.
//
//   node quickstart/run.cjs <set> [--adapter ./my-adapter.cjs] [--runs 3]
//                           [--customers gen02,gen03] [--dry-run]
//
// <set> is practice, fresh-v1 or fresh-v2. Without --adapter the built-in
// adapter answers "unknown" to everything, which checks the harness for free.
// Each run writes its own answers file and never overwrites an existing one.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const args = process.argv.slice(2);
const flag = name => {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
};

const set = args[0];
if (!['practice', 'fresh-v1', 'fresh-v2'].includes(set)) {
  console.error('usage: node quickstart/run.cjs <practice|fresh-v1|fresh-v2> [--adapter file] [--runs N] [--customers a,b] [--dry-run]');
  process.exit(1);
}
const adapterPath = flag('--adapter');
const adapter = adapterPath ? require(path.resolve(adapterPath)) : require('./adapter.cjs');
const runs = Number(flag('--runs') || 1);
const only = flag('--customers') ? new Set(flag('--customers').split(',')) : null;
const dryRun = args.includes('--dry-run');
const name = String(adapter.name || path.basename(adapterPath || 'unknown', '.cjs')).replace(/[^A-Za-z0-9._-]+/g, '-');

const dataDir = path.join(root, 'data', set);
// Only what a real system would see is passed on: the question text, the
// customer and the date. Reference answers and evidence labels stay here.
const questions = JSON.parse(fs.readFileSync(path.join(dataDir, 'questions.json'), 'utf8'))
  .filter(q => !only || only.has(q.customer))
  .map(q => ({ qid: q.qid, customer: q.customer, question: q.question, date: q.question_date }));
const customers = [...new Set(questions.map(q => q.customer))];
const readSessions = customer => fs.readFileSync(path.join(dataDir, 'customers', customer + '.jsonl'), 'utf8')
  .trim().split('\n').map(JSON.parse)
  .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

if (dryRun) {
  let sessions = 0, turns = 0, chars = 0;
  for (const c of customers) for (const s of readSessions(c)) {
    sessions++; turns += s.turns.length; chars += s.turns.reduce((n, t) => n + t.content.length, 0);
  }
  console.log(`set=${set} customers=${customers.length} sessions=${sessions} turns=${turns} characters=${chars}`);
  console.log(`questions=${questions.length} runs=${runs} answer calls=${questions.length * runs}`);
  console.log('No calls were made. Estimate your own cost from these counts.');
  process.exit(0);
}

const outFile = run => path.join(__dirname, `answers-${name}-${set}-r${run}.jsonl`);
for (let run = 1; run <= runs; run++) {
  if (fs.existsSync(outFile(run))) {
    console.error(`${outFile(run)} already exists. Move it away; runs are never overwritten.`);
    process.exit(1);
  }
}

(async () => {
  for (let run = 1; run <= runs; run++) {
    const out = outFile(run);
    const lines = [];
    for (const customer of customers) {
      await adapter.reset({ customer });
      for (const session of readSessions(customer)) await adapter.ingest({ customer, session });
      for (const q of questions.filter(x => x.customer === customer)) {
        const answer = await adapter.answer({ customer, question: q.question, date: q.date });
        lines.push(JSON.stringify({ qid: q.qid, answer: answer == null ? '' : String(answer) }));
      }
      console.log(`run ${run}: ${customer} done`);
    }
    fs.writeFileSync(out, lines.join('\n') + '\n');
    console.log(`wrote ${path.relative(root, out)} (${lines.length} answers)`);
  }
})().catch(error => { console.error(error); process.exit(1); });
