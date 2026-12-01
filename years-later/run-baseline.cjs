'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { getEncoding } = require('js-tiktoken');

const configs = {
  'r9k': { model: 'openai/text-embedding-3-small', dimensions: 1536 },
  'e1': { model: 'openai/text-embedding-3-large', dimensions: 3072 },
};
const encoding = getEncoding('o200k_base');
const root = __dirname;
const readLines = file => fs.readFileSync(file, 'utf8').trim().split('\n').map(JSON.parse);

function candidateTurns(sessions) {
  return sessions.flatMap(session => session.turns
    .filter(turn => turn.role === 'user' && turn.content.trim())
    .map(turn => {
      const text = turn.content.trim();
      const line = '[' + session.date + '] ' + text;
      return { id: turn.id, text, line, tokens: encoding.encode(line + '\n').length };
    }));
}

function select(turns, vectors, question) {
  const query = vectors.get(question.trim());
  const ranked = turns.map(turn => {
    const value = vectors.get(turn.text);
    let similarity = 0;
    for (let i = 0; i < query.length; i++) similarity += query[i] * value[i];
    return { turn, similarity };
  }).sort((a, b) => b.similarity - a.similarity || a.turn.id - b.turn.id);
  const chosen = [];
  let tokens = 0;
  for (const { turn } of ranked) {
    if (chosen.length === 160) break;
    if (tokens + turn.tokens > 9000) continue;
    chosen.push(turn);
    tokens += turn.tokens;
  }
  return chosen.sort((a, b) => a.id - b.id);
}

function answerBody(q, chosen, system) {
  const lines = chosen.map(turn => turn.line).join('\n');
  const prompt = "Today's date: " + q.question_date +
    '\n\nNotes from past conversations (oldest first):\n' + lines +
    '\n\nQuestion: ' + q.question;
  return {
    model: 'openai/gpt-4.1-mini', temperature: 0, max_completion_tokens: 200,
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
  };
}

async function request(endpoint, body, token) {
  const response = await fetch('https://ai-gateway.vercel.sh/v1/' + endpoint, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) throw new Error(endpoint + ' HTTP ' + response.status);
  return response.json();
}

async function embed(texts, config, token) {
  const vectors = new Map();
  for (let start = 0; start < texts.length; start += 96) {
    const input = texts.slice(start, start + 96);
    const result = await request('embeddings', { model: config.model, input }, token);
    if (result.data?.length !== input.length) throw new Error('Incomplete embedding batch');
    const seen = new Set();
    for (const { index, embedding } of result.data) {
      if (!Number.isInteger(index) || index < 0 || index >= input.length || seen.has(index) ||
          !Array.isArray(embedding) || embedding.length !== config.dimensions || !embedding.every(Number.isFinite)) {
        throw new Error('Invalid embedding response');
      }
      seen.add(index);
      vectors.set(input[index], Float32Array.from(embedding));
    }
  }
  return vectors;
}

async function main() {
  const [set, arm, output, authorization, ...rest] = process.argv.slice(2);
  if (!['practice', 'fresh-v1', 'fresh-v2'].includes(set) ||
      !Object.hasOwn(configs, arm || '') || !output || authorization !== '--run' || rest.length) {
    throw new Error('Usage: node run-baseline.cjs <practice|fresh-v1|fresh-v2> <r9k|e1> <output.jsonl> --run');
  }
  const token = process.env.BENCH_GATEWAY_TOKEN;
  if (!token) throw new Error('Set BENCH_GATEWAY_TOKEN in your shell');
  const dataset = path.join(root, 'data', set);
  const system = fs.readFileSync(path.join(root, 'system-prompt.txt'), 'utf8').trimEnd();
  const questions = JSON.parse(fs.readFileSync(path.join(dataset, 'questions.json'), 'utf8'));
  const customers = Map.groupBy ? Map.groupBy(questions, q => q.customer) : new Map(
    [...new Set(questions.map(q => q.customer))].map(customer => [customer, questions.filter(q => q.customer === customer)])
  );
  const file = fs.openSync(output, 'wx');
  let failed = 0;
  try {
    for (const [customer, group] of customers) {
      const turns = candidateTurns(readLines(path.join(dataset, 'customers', customer + '.jsonl')));
      const texts = [...new Set([...turns.map(turn => turn.text), ...group.map(q => q.question.trim())])];
      const vectors = await embed(texts, configs[arm], token);
      for (const q of group) {
        let answer = null;
        try {
          const result = await request('chat/completions', answerBody(q, select(turns, vectors, q.question), system), token);
          const choice = result.choices?.[0];
          if (choice?.finish_reason === 'stop' && typeof choice.message?.content === 'string') {
            answer = choice.message.content.trim() || null;
          }
        } catch (error) {
          if (/HTTP (401|402|403|429)$/.test(error.message)) throw error;
        }
        if (answer === null) failed++;
        fs.writeSync(file, JSON.stringify({ qid: q.qid, answer }) + '\n');
      }
    }
  } finally {
    fs.closeSync(file);
  }
  console.log('Questions:', questions.length, 'Missing answers:', failed);
}

module.exports = { candidateTurns, select, answerBody };
if (require.main === module) main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
