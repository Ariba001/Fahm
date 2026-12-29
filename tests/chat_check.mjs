/* Run by test_online_chat.py. The online chat with its real search data and a pretend Groq. */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const [folder, evals] = process.argv.slice(2);
const { default: worker, ChatRoom } = await import(`${folder}/worker.js`);
const { excerpt, findErrors, namedSources, numbered, onlyReferences, search, searchPhrases } = await import(`${folder}/chat.js`);
const { default: shared } = await import(`${folder}/shared.js`);
const SITE = 'https://ariba001.github.io';

/* Cloudflare's database, played by the SQLite in Node. */
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(fs.readFileSync(`${folder}/chat.sql`, 'utf8'));
let queries = 0;
const prepare = (sql, values = []) => ({
  bind: (...given) => prepare(sql, given),
  all: async () => { queries += 1; return { results: sqlite.prepare(sql).all(...values).map((row) => ({ ...row })) }; },
  first: async () => { queries += 1; return sqlite.prepare(sql).get(...values) ?? null; },
  run: async () => { queries += 1; sqlite.prepare(sql).run(...values); },
});
const db = { prepare, batch: (list) => Promise.all(list.map((query) => query.all())) };

/* Groq, answering each step from a script. */
const listed = (prompt) => [...prompt.matchAll(/^\[(\d+)\](?!.*\(nearby\))/gm)].map((m) => +m[1]);
const plan = {
  language: 'en', question: 'What do the Quran and hadith say about patience?', about_islam: true, overview: false, person: '',
  topics: ['patience and steadfastness', 'patience at the first stroke of a calamity'], use_quran: true, use_hadith: true, personal_ruling: false,
};
const good = {
  Plan: () => plan,
  Selection: (prompt) => ({ relevant: listed(prompt).slice(0, 2) }),
  Answer: (prompt) => ({ enough: true, paragraphs: [
    { text: 'God is with those who are patient.', sources: listed(prompt).slice(0, 2) },
    { text: 'It matters most when a hardship first arrives.', sources: listed(prompt).slice(2, 3) }] }),
  AnswerReview: () => ({ approved: true, problems: [], wrong: [] }),
  Translated: (prompt) => ({ paragraphs: [...prompt.matchAll(/^(\d+)\. /gm)].map((m) => `ترجمہ ${m[1]}`) }),
};
let answers;
let asked;
let refuse; // responses to give before a real answer
const start = (changes = {}) => { answers = { ...good, ...changes }; asked = []; refuse = []; queries = 0; };
globalThis.fetch = async (url, { headers, body }) => {
  assert.equal(url, 'https://api.groq.com/openai/v1/chat/completions');
  const sent = JSON.parse(body);
  const { name, strict } = sent.response_format.json_schema;
  assert.ok(strict);
  const prompt = sent.messages[0].content;
  assert.doesNotMatch(prompt, /undefined|\[object|\{\w+\}/);
  asked.push({ name, prompt, model: sent.model, key: headers.Authorization, size: body.length });
  if (refuse.length) return refuse.shift();
  return Response.json({ choices: [{ message: { content: JSON.stringify(answers[name](prompt)) } }] });
};

let env = { SITES: SITE, GROQ_API_KEY: 'gsk_ours', FREE_EACH: '1000', FREE_TOTAL: '1000', CHAT: db };
const CHATS = { newUniqueId: () => 1, get: () => ({ fetch: (request) => new ChatRoom({ waitUntil: () => {} }, { ...env, CHATS }).fetch(request) }) };
const post = (body, { address = '1.2.3.4', origin = SITE } = {}) => worker.fetch(new Request('https://fahm.example/chat', {
  method: 'POST', headers: { Origin: origin, 'CF-Connecting-IP': address }, body: typeof body === 'string' ? body : JSON.stringify(body),
}), { ...env, CHATS }, { waitUntil: () => {} });
const run = async (message, more, visitor) => {
  const response = await post({ message, ...more }, visitor);
  assert.equal(response.status, 200);
  const events = (await response.text()).trim().split('\n').map((line) => JSON.parse(line));
  return { steps: events.filter((e) => e.step).map((e) => e.step), ...events.at(-1) };
};
const names = () => asked.map((a) => a.name);

// A whole answer: exact sources by number, within the free limits of Groq and Cloudflare.
start();
let { steps, result } = await run('What about patience?');
assert.deepEqual([steps[0], steps.at(-1)], ['plan', 'write']);
assert.deepEqual(result.paragraphs.map((p) => p.sources), [[1, 2], [3]]);
assert.deepEqual(result.sources.map((s) => s.kind), ['quran', 'quran', 'hadith']);
assert.deepEqual(Object.keys(result.sources[2]), ['kind', 'collection', 'key', 'number', 'book']);
assert.ok(result.written_by_ai && !result.doubts.length);
assert.ok(queries <= 45 && asked.length === 5);
for (const model of new Set(asked.map((a) => a.model))) {
  assert.ok(asked.filter((a) => a.model === model).reduce((sum, a) => sum + a.size / 4, 0) < 6000);
}

// A follow-up question knows the earlier ones.
start();
await run('And in hardship?', { history: [{ question: 'What about patience?', answer: 'It is praised.' }] });
assert.match(asked[0].prompt, /User: What about patience\?\nAssistant: It is praised\./);

// References and unrelated questions.
start();
({ result } = await run('Show me 2:255'));
assert.deepEqual(result.sources, [{ kind: 'quran', surah: 2, verse: 255 }]);
({ result } = await run('bukhari 1'));
assert.deepEqual([result.sources[0].collection, result.sources[0].number], ['bukhari', '1']);
({ result } = await run('show 2:999'));
assert.match(result.paragraphs[0].text, /could not find/);
assert.equal(asked.length, 0);
({ result } = await run('What does 2:255 teach us?'));
assert.deepEqual([result.sources[0].surah, result.sources[0].verse], [2, 255]);
start({ Plan: () => ({ ...plan, about_islam: false }) });
({ result } = await run('Who won the football?'));
assert.deepEqual([names(), result.paragraphs[0].text], [['Plan'], shared.OFF_TOPIC.en]);

// Nothing found is said, and a personal ruling points to a scholar.
start({ Selection: () => ({ relevant: [] }), Plan: () => ({ ...plan, personal_ruling: true, language: 'ur' }) });
({ result } = await run('Is my divorce valid?'));
assert.ok(!names().includes('Answer') && !result.sources.length);
assert.deepEqual([result.paragraphs[0].text, result.advice], [shared.NOT_FOUND.ur, shared.SCHOLAR.ur]);

// A bad draft is fixed, or never shown.
let drafts = 0;
start({ Answer: (prompt) => { const a = good.Answer(prompt); drafts += 1; if (drafts === 1) a.paragraphs[0].sources = [99]; return a; } });
({ steps, result } = await run('Patience?'));
assert.ok(steps.includes('retry') && result.written_by_ai);
assert.match(asked.filter((a) => a.name === 'Answer')[1].prompt, /do not exist: \[99\]/);
start({ Answer: () => ({ enough: true, paragraphs: [{ text: 'No source here.', sources: [] }] }) });
({ result } = await run('Patience?'));
assert.ok(!result.written_by_ai && result.sources.length);
assert.equal(result.paragraphs[0].text, shared.SOURCES_ONLY.en);
start({ AnswerReview: () => ({ approved: false, problems: ['Unclear.'], wrong: [] }) });
({ result } = await run('Patience?'));
assert.deepEqual([result.doubts, names().filter((n) => n === 'Answer').length], [['Unclear.'], 2]);

// A doubted paragraph is never shown, and other languages are translated after the check.
const three = (prompt) => { const a = good.Answer(prompt); a.paragraphs.unshift({ text: 'A wrong claim.', sources: [listed(prompt)[3]] }); return a; };
start({ Answer: three, AnswerReview: () => ({ approved: false, problems: ['Unsupported.'], wrong: [1] }) });
({ steps, result } = await run('Patience?'));
assert.ok(!steps.includes('retry') && !result.doubts.length && asked.at(-1).prompt.includes('1. A wrong claim.'));
assert.deepEqual([result.paragraphs.map((p) => p.sources), result.sources.length], [[[1, 2], [3]], 3]);
start({ Answer: () => ({ enough: true, paragraphs: [{ text: 'A wrong claim.', sources: [1] }] }), AnswerReview: () => ({ approved: false, problems: ['Unsupported.'], wrong: [1] }) });
({ steps, result } = await run('Patience?'));
assert.ok(steps.includes('retry') && result.paragraphs[0].text === shared.SOURCES_ONLY.en);
start({ Plan: () => ({ ...plan, language: 'ur', personal_ruling: true }) });
({ result } = await run('صبر کیا ہے؟'));
assert.deepEqual([names().slice(-3), result.language], [['Answer', 'AnswerReview', 'Translated'], 'ur']);
assert.ok(/صبر کیا ہے؟/.test(asked.at(-1).prompt) && asked.at(-1).prompt.includes('patien = صبر') && !asked.at(-1).prompt.includes('orphan'));
assert.deepEqual(result.paragraphs, [{ text: 'ترجمہ 1', sources: [1, 2] }, { text: 'ترجمہ 2', sources: [3] }]);
answers.Translated = () => ({ paragraphs: ['ایک'] }); // one is missing
({ result } = await run('صبر کیا ہے؟'));
assert.deepEqual([result.language, result.paragraphs[0].text, result.advice], ['en', 'God is with those who are patient.', shared.SCHOLAR.en]);

// The whole story of a prophet, still within 50 database queries.
start({ Plan: () => ({ ...plan, overview: true, person: 'Ibrahim', topics: Array.from({ length: 9 }, (_, n) => `Ibrahim episode ${n}`) }) });
await run('Tell me the story of prophet Ibrahim');
const choices = asked.find((a) => a.prompt.includes('You select Quran verses')).prompt;
for (const words of [/argument with Abraham/, /givest life to the dead/, /coolness and peace/, /guests/]) assert.match(choices, words);
assert.ok(choices.includes('Abraham episode 7') && !choices.includes('Abraham episode 8') && queries <= 45, `${queries} queries`);

// Groq: a short wait, an unreadable reply, a used-up limit, a refused key.
start();
refuse = [new Response('{}', { status: 429, headers: { 'Retry-After': '0.01' } }), new Response('{}', { status: 400 })];
assert.ok((await run('Patience?')).result.written_by_ai);
start();
refuse = [new Response('{}', { status: 429, headers: { 'Retry-After': '3000' } })];
assert.equal((await run('Patience?')).limit, true);
start();
refuse = [new Response('{}', { status: 401 })];
const wrong = await run('Patience?', { key: 'gsk_theirs' });
assert.ok(wrong.key && /did not accept/.test(wrong.error));
start();
refuse = [new Response('gsk_ours', { status: 401 })];
const ours = await run('Patience?');
assert.ok(!ours.limit && !JSON.stringify(ours).includes('gsk_'));

// Free questions: some for each visitor, some for everyone, and none for a reference or an own key.
sqlite.exec('DELETE FROM used');
env = { ...env, FREE_EACH: '2', FREE_TOTAL: '3' };
start();
for (let i = 0; i < 2; i += 1) assert.ok((await run('Patience?')).result);
for (let i = 0; i < 5; i += 1) assert.match((await run('Patience?')).error, /your 2 free questions/);
assert.ok((await run('2:255')).result);
const calls = asked.length;
assert.ok((await run('Patience?', { key: 'gsk_theirs' })).result);
assert.ok(asked.slice(calls).every((a) => a.key === 'Bearer gsk_theirs') && asked.slice(0, calls).every((a) => a.key === 'Bearer gsk_ours'));
assert.ok((await run('Patience?', {}, { address: '2001:db8:1:2::1' })).result); // the third for everyone
assert.match((await run('Patience?', {}, { address: '5.6.7.8' })).error, /Today’s free questions/);
const saved = JSON.stringify(sqlite.prepare('SELECT * FROM used').all());
assert.ok(!/1\.2\.3\.4|2001|gsk_|atience/.test(saved), saved);
sqlite.exec("DELETE FROM used; INSERT INTO used VALUES ('2020-01-01', 'old', 9)");
await Promise.all(Array.from({ length: 8 }, () => run('Patience?', {}, { address: '9.9.9.9' })));
assert.deepEqual(sqlite.prepare('SELECT count FROM used ORDER BY count').all().map((r) => r.count), [2, 2]); // even all at once, and the old day is gone

// Only our site, and only questions.
assert.equal((await post({ message: 'hi' }, { origin: 'https://evil.example' })).status, 403);
for (const bad of ['', '[]', 'null', { message: '' }, { message: 'x'.repeat(501) }, { message: 5 }, { message: 'a', history: 'b' }, { message: 'a', history: [{}] }, { message: 'a', key: 'a b\n' }]) {
  assert.equal((await post(bad)).status, 422, JSON.stringify(bad));
}
assert.equal((await post('x'.repeat(13000))).status, 413);
const before = await worker.fetch(new Request('https://fahm.example/chat', { method: 'OPTIONS', headers: { Origin: SITE } }), env, {});
assert.deepEqual([before.status, before.headers.get('Access-Control-Allow-Origin'), before.headers.get('Access-Control-Allow-Headers')], [204, SITE, 'Content-Type']);

// The small parts, as in test_chat_agent.py.
const verse = await namedSources(db, '2:153');
const errors = (text, sources = [1]) => findErrors([{ text, sources }], verse).join();
assert.equal(errors('Seek help through patience and prayer.'), '');
assert.equal(errors('It says "seek help in steadfastness and prayer".'), '');
assert.match(errors('It says "patience is the key to all relief".'), /quotation/);
assert.match(errors('As 3:200 also says.'), /verse number/);
assert.match(errors('قُلْ هُوَ ٱللَّهُ أَحَدٌ'), /vowelled/);
assert.equal(errors('یہ براہِ راست والدین کے حقِ مالی معاونت سے متعلق ہے'), '');
assert.equal(errors('من يكذب يُعَدّ من الظالمين ويُلقى عليه اللوم'), '');
const pair = await namedSources(db, '94:5-6 with Sahih Muslim 8a and Bukhari hadith 13');
assert.deepEqual(pair.map((s) => s.verse ?? s.number), [5, 6, '8a', '13']);
assert.ok(onlyReferences('Show me 2:255 please') && !onlyReferences('Explain 2:255') && !onlyReferences('show me'));
assert.deepEqual(searchPhrases(['दान', 'charity', ' ', 'giving to the poor']), ['charity', 'giving to the poor']);
const near = await numbered(db, await namedSources(db, '37:104 37:102 2:1'), []);
const places = near.map((s) => `${s.surah}:${s.verse}`);
assert.ok(places.includes('37:103') && places.includes('2:3') && !places.some((p) => p.startsWith('1:')) && new Set(places).size === places.length);
const long = `${'Nothing here. '.repeat(80)}The strong man controls his anger. ${'Nothing here. '.repeat(80)}`;
assert.ok(excerpt(long, ['strong', 'anger']).includes('controls his anger') && excerpt(long, ['strong']).length <= shared.EXCERPT);
for (const odd of ['"', 'NEAR(', 'a* OR ^b', '؟', 'the of', "x' --"]) await search(db, 'quran', [odd], 5);

// Search quality, on the topics of evals/search.py.
const scores = {};
for (const [kind, table, name] of [['quran', 'quran', "surah || ':' || verse"], ['hadith', 'hadiths', "collection || ' ' || number"]]) {
  const topics = JSON.parse(fs.readFileSync(`${evals}/${kind}_topics.json`));
  const refs = new Map(sqlite.prepare(`SELECT id, ${name} AS ref FROM ${table}`).all().map((r) => [r.id, r.ref]));
  scores[kind] = 0;
  for (const [topic, expected] of Object.entries(topics)) {
    const [ids] = await search(db, kind, [topic], 5);
    if (ids.some((id) => expected.includes(refs.get(id)))) scores[kind] += 1;
  }
}
console.log(`ok ${JSON.stringify(scores)}`);
