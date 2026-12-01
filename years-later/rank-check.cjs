'use strict';
const fs = require('node:fs');
const path = require('node:path');

function evidenceRanks(groups, rankedIds, validIds) {
  if (!Array.isArray(rankedIds)) throw new Error('Search must return a ranked array of turn IDs');
  const ranks = new Map();
  for (const id of rankedIds) {
    if (!Number.isSafeInteger(id) || !validIds.has(id) || ranks.has(id)) {
      throw new Error('Invalid or repeated turn ID: ' + id);
    }
    ranks.set(id, ranks.size + 1);
  }
  return groups.map(group => {
    const positions = group.map(id => ({ id, rank: ranks.get(id) ?? null }));
    const found = positions.filter(item => item.rank !== null).sort((a, b) => a.rank - b.rank);
    return { group, rank: found.length ? found[0].rank : null, positions };
  });
}

function summarize(rows, cutoff = 160) {
  const groups = rows.flatMap(row => row.evidence);
  const observed = groups.map(x => x.rank).filter(rank => rank !== null).sort((a, b) => a - b);
  const middle = Math.floor(observed.length / 2);
  const median = observed.length ? (observed.length % 2 ? observed[middle] : (observed[middle-1] + observed[middle])/2) : null;
  const within = rank => rank !== null && rank <= cutoff;
  const byType = {};
  for (const row of rows) {
    const type = byType[row.type] ??= { questions: 0, complete: 0, evidenceGroups: 0, inside: 0 };
    type.questions++;
    type.complete += Number(row.evidence.every(x => within(x.rank)));
    type.evidenceGroups += row.evidence.length;
    type.inside += row.evidence.filter(x => within(x.rank)).length;
  }
  const inside = groups.filter(x => within(x.rank)).length;
  return {
    cutoff, questions: rows.length, medianObservedEvidenceRank: median,
    observedEvidenceGroups: observed.length, unrankedEvidenceGroups: groups.length - observed.length,
    evidenceGroups: groups.length, inside, insideFraction: groups.length ? inside / groups.length : null,
    questionsWithAllEvidenceInside: rows.filter(row => row.evidence.every(x => within(x.rank))).length,
    byType,
    outside: rows.flatMap(row => row.evidence.filter(x => !within(x.rank)).map(x => ({ qid: row.qid, type: row.type, ...x }))),
  };
}

async function check(dataset, search) {
  const questions = JSON.parse(fs.readFileSync(path.join(dataset,'questions.json'),'utf8'));
  const customerData = new Map();
  const rows = [];
  for (const q of questions) {
    if (!customerData.has(q.customer)) {
      const sessions = fs.readFileSync(path.join(dataset,'customers',q.customer+'.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
      customerData.set(q.customer, { sessions, ids: new Set(sessions.flatMap(session => session.turns.map(turn => turn.id))) });
    }
    const { sessions, ids } = customerData.get(q.customer);
    const ranking = await search({ question: q.question, qid: q.qid, customer: q.customer, questionDate: q.question_date, sessions });
    rows.push({ qid: q.qid, type: q.type, evidence: evidenceRanks(q.evidence_turn_groups, ranking, ids) });
  }
  return rows;
}

async function main() {
  const [set, adapter, output] = process.argv.slice(2);
  if (!['practice','fresh-v1','fresh-v2'].includes(set) || !adapter || !output) {
    throw new Error('Usage: node rank-check.cjs <practice|fresh-v1|fresh-v2> <local-adapter.cjs> <new-report.json>');
  }
  const search = require(path.resolve(adapter));
  if (typeof search !== 'function') throw new Error('Adapter must export a search function');
  const report = summarize(await check(path.join(__dirname,'data',set),search));
  fs.writeFileSync(output, JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  const { outside, ...summary } = report;
  console.log(JSON.stringify({ ...summary, outsideGroups: outside.length },null,2));
}

module.exports = { check, summarize, evidenceRanks };
if (require.main === module) main().catch(err => { console.error(err.message); process.exitCode=1; });
