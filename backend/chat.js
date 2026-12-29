/* The chat for the site: the same steps as chat_agent.py, small enough for a free Worker.

     plan -> search the Quran and hadith -> choose -> write -> check -> answer

   Models only pick sources by number. The answer names its sources, and the page loads their
   exact texts itself. Prompts and messages come from shared.js, made from chat_agent.py. */

import shared from './shared.js';

const FAST = 'openai/gpt-oss-20b';
const STRONG = 'openai/gpt-oss-120b';
const PATIENCE = 75; // seconds one question may wait for Groq's limit for each minute
// Words that say nothing about the subject.
const FILLER = new Set(("a an the and or but of to in for by from with is are was were be been on at as it its his her their your our my he she "
  + 'they them him you i we us who whom which that this these those not no do does did what how when where so if then than have has had will '
  + "shall should can may about").split(' '));

/* A reason the learner should see. `limit` means the free questions are used up. */
export class Stop extends Error {
  constructor(message, more = {}) {
    super(message);
    this.more = more;
  }
}
class BadReply extends Error {}

const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, name) => values[name]);
const unique = (list) => [...new Set(list)];

/* ---------- Asking a model ---------- */

const sleep = (seconds) => new Promise((resolve) => { setTimeout(resolve, seconds * 1000); });

function createModels({ key, own, url, wait = sleep }) {
  let patience = PATIENCE;
  return async function ask(model, format, prompt, maxTokens = 1200) {
    let failures = 0;
    for (;;) {
      const response = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model, temperature: 0, max_tokens: maxTokens, reasoning_effort: 'low',
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_schema', json_schema: shared.SCHEMAS[format] },
        }),
      }).catch(() => null);
      if (response?.ok) {
        try { return JSON.parse((await response.json()).choices[0].message.content); } catch { /* cut short */ }
      } else if (response?.status === 401) {
        if (own) throw new Stop('Groq did not accept your key. Check it, or remove it.', { key: true });
        throw new Error('Groq refused the key of the site');
      } else if (response?.status === 429) {
        const seconds = Math.ceil(Number(response.headers.get('Retry-After')) || 10);
        if (seconds > patience) {
          throw new Stop(own ? 'Your Groq key has reached its limit. Try again later.'
            : 'The free questions are used up for now. Try again later, or use your own free Groq key.', { limit: true });
        }
        patience -= seconds;
        await wait(seconds);
        continue;
      }
      failures += 1;
      if (failures === 2) {
        if (!response || response.ok || response.status === 400) throw new BadReply(`${format}: no usable reply`);
        throw new Error(`Groq answered ${response.status}`);
      }
    }
  };
}

/* ---------- Sources ---------- */

const VERSE_REF = /(?<![\d:])(\d{1,3}):(\d{1,3})(?:\s*-\s*(\d{1,3}))?(?![\d:])/g;
const HADITH_REF = /\b(bukhari|muslim)\b[\s,#:]*(?:hadith|no\.?|number)?\s*(\d{1,4}[a-z]?)\b/gi;
const REFERENCE_WORDS = new Set('show me open read please the verse verses ayah surah quran hadith and'.split(' '));

const idOf = (s) => `${s.kind} ${s.id}`;
const label = (s) => (s.kind === 'quran' ? `Quran ${s.surah}:${s.verse}, ${shared.SURAHS[s.surah - 1]}` : `${shared.COLLECTIONS[s.collection]} ${s.number}`);
const asVerse = (row) => ({ kind: 'quran', ...row });
const asHadith = (row) => ({ kind: 'hadith', ...row });
const byIds = (db, table, ids) => db.prepare(`SELECT * FROM ${table} WHERE id IN (SELECT value FROM json_each(?)) ORDER BY id`).bind(JSON.stringify(ids));

export async function namedSources(db, message) {
  const wanted = [
    ...[...message.matchAll(VERSE_REF)].slice(0, 5).map(([, surah, first, last]) => [asVerse, db
      .prepare('SELECT * FROM quran WHERE surah = ? AND verse BETWEEN ? AND ? ORDER BY verse')
      .bind(+surah, +first, Math.min(+(last ?? first), +first + shared.MAX_VERSES_SHOWN - 1))]),
    ...[...message.matchAll(HADITH_REF)].slice(0, 5).map(([, collection, number]) => [asHadith, db
      .prepare('SELECT * FROM hadiths WHERE collection = ? AND number IN (?, ?) ORDER BY id LIMIT 1')
      .bind(collection.toLowerCase(), number.toLowerCase(), `${number.toLowerCase()}a`)]),
  ];
  if (!wanted.length) return [];
  const answers = await db.batch(wanted.map(([, query]) => query));
  return answers.flatMap(({ results }, i) => results.map(wanted[i][0]));
}

export function onlyReferences(message) {
  const rest = message.replace(HADITH_REF, ' ').replace(VERSE_REF, ' ');
  return rest !== message && (rest.toLowerCase().match(/\p{L}+/gu) ?? []).every((word) => REFERENCE_WORDS.has(word));
}

const translatedNames = (text) => text.replace(/[A-Za-z]+/g, (word) => (Object.hasOwn(shared.NAMES, word.toLowerCase()) ? shared.NAMES[word.toLowerCase()] : word));

export function searchPhrases(topics, overview) {
  // eslint-disable-next-line no-control-regex
  const phrases = topics.filter((t) => t.trim() && /^[\x00-\x7f]*$/.test(t)).map(translatedNames);
  return phrases.slice(0, overview ? shared.OVERVIEW_TOPICS : shared.MAX_TOPICS);
}

const searchWords = (text) => unique(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !FILLER.has(word)).slice(0, 16);

/* Ids of the best matches for each phrase. */
export async function search(db, kind, phrases, limit) {
  const queries = phrases.map(searchWords).filter((words) => words.length);
  if (!queries.length) return [];
  const table = `${kind}_search`;
  // Plain ranking favours verses of a few words, which rarely explain a subject.
  const from = kind === 'quran' ? `${table} JOIN quran ON quran.id = ${table}.rowid` : table;
  const order = kind === 'quran' ? 'rank * (0.6 + 0.4 * min(length(quran.text), 240) / 240.0)' : 'rank';
  const answers = await db.batch(queries.map((words) => db
    .prepare(`SELECT ${table}.rowid AS id FROM ${from} WHERE ${table} MATCH ? ORDER BY ${order} LIMIT ?`)
    .bind(words.map((word) => `"${word}"`).join(' OR '), limit)));
  return answers.map(({ results }) => results.map((row) => row.id));
}

/* The part of a long hadith that has most of the words searched for. */
export function excerpt(text, words) {
  if (text.length <= shared.EXCERPT) return text;
  const starts = [0, ...[...text.matchAll(/[.!?]["')]*\s+/g)].map((m) => m.index + m[0].length)];
  const stems = words.map((word) => word.slice(0, Math.max(4, word.length - 3)));
  const lower = text.toLowerCase();
  let best = 0;
  let most = -1;
  for (const start of starts) {
    const part = lower.slice(start, start + shared.EXCERPT);
    const score = stems.filter((stem) => part.includes(stem)).length;
    if (score > most) [best, most] = [start, score];
  }
  return text.slice(best, best + shared.EXCERPT);
}

const isShort = (verse) => verse.text.length < shared.SHORT;
const around = (verse, all) => all.filter((v) => v.surah === verse.surah && Math.abs(v.id - verse.id) <= shared.NEARBY);
const neighbourIds = (verses) => unique(verses.flatMap(({ id }) => Array.from({ length: 2 * shared.NEARBY + 1 }, (_, i) => id - shared.NEARBY + i)));

/* Verses that name a person, one from each group of neighbours, across the Quran. */
async function mentions(db, person) {
  const name = translatedNames(person).trim();
  if (!name) return [];
  const { results } = await db.prepare('SELECT * FROM quran WHERE instr(text, ?) > 0 ORDER BY id').bind(name).all();
  const whole = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u');
  const named = results.filter((v) => whole.test(v.text));
  for (let gap = 1; ; gap += 1) { // widen the groups until the list is short enough
    const kept = [];
    for (const verse of named) if (!kept.length || verse.id - kept.at(-1).id > gap) kept.push(verse);
    if (kept.length <= shared.MAX_MENTIONS) return kept.map(asVerse);
  }
}

/* ---------- The steps ---------- */

async function research(kind, plan, db, ask) {
  const { overview } = plan;
  const limit = (overview ? shared.OVERVIEW_CANDIDATES : shared.CANDIDATES)[kind];
  const keep = (overview ? shared.OVERVIEW_KEEP : shared.KEEP)[kind];
  const rankings = await search(db, kind, plan.searched, limit);
  const ids = new Set();
  for (let rank = 0; rank < limit; rank += 1) { // take turns so that every topic is represented
    for (const ranking of rankings) if (rank < ranking.length && ids.size < limit) ids.add(ranking[rank]);
  }
  const rows = new Map((await byIds(db, kind === 'quran' ? 'quran' : 'hadiths', [...ids]).all()).results.map((row) => [row.id, row]));
  const words = searchWords(plan.searched.join(' '));
  const passages = new Map([...ids].map((id) => [id, kind === 'quran'
    ? { ...asVerse(rows.get(id)), shown: rows.get(id).text }
    : { ...asHadith(rows.get(id)), shown: excerpt(rows.get(id).text, words) }]));
  if (overview && kind === 'quran') {
    const named = await mentions(db, plan.person);
    const short = named.filter(isShort);
    const nearby = short.length ? (await byIds(db, 'quran', neighbourIds(short)).all()).results : [];
    for (const verse of named) {
      const shown = isShort(verse) ? around(verse, nearby).map((v) => v.text).join(' / ') : verse.text;
      if (!passages.has(verse.id)) passages.set(verse.id, { ...verse, shown });
    }
  }
  const candidates = [...passages.values()].map((c) => ({ ...c, shown: c.shown.slice(0, shared.EXCERPT) }));
  if (!candidates.length) return [];
  let instructions = shared.RESEARCH[kind];
  if (overview) instructions += fill(shared.OVERVIEW_PROMPT, { episodes: plan.topics.join('; ') });
  const prompt = fill(shared.SELECT_PROMPT, {
    instructions, question: plan.question, keep, listing: candidates.map((c, i) => `[${i + 1}] ${c.shown}`).join('\n'),
  });
  let picked;
  try {
    picked = (await ask(FAST, 'Selection', prompt)).relevant;
  } catch (error) {
    if (!(error instanceof BadReply)) throw error;
    console.warn(`The ${kind} researcher gave no usable reply`);
    return []; // the other researcher can still answer
  }
  const chosen = unique(picked).filter((n) => Number.isInteger(n) && n >= 1 && n <= candidates.length).slice(0, keep).map((n) => candidates[n - 1]);
  return kind === 'quran' ? chosen.map((c) => ({ ...c, shown: c.text.slice(0, shared.EXCERPT) })) : chosen;
}

/* All sources in a fixed order: named, then Quran, then hadith. Short verses bring their neighbours. */
export async function numbered(db, named, found) {
  const chosen = [...named.map((s) => ({ ...s, shown: s.text.slice(0, shared.EXCERPT) })), ...found];
  const known = new Map();
  for (const source of chosen) if (!known.has(idOf(source))) known.set(idOf(source), source);
  const short = [...known.values()].filter((s) => s.kind === 'quran' && isShort(s));
  const nearby = short.length ? (await byIds(db, 'quran', neighbourIds(short)).all()).results.map(asVerse) : [];
  const ordered = new Map();
  for (const source of known.values()) {
    for (const s of source.kind === 'quran' && isShort(source) ? around(source, nearby) : [source]) {
      const id = idOf(s);
      if (ordered.has(id) || (id !== idOf(source) && known.has(id))) continue;
      ordered.set(id, known.get(id) ?? { ...s, shown: s.text.slice(0, shared.EXCERPT), nearby: true });
    }
  }
  return [...ordered.values()]; // source n is at n - 1
}

const listSources = (sources, wanted = () => true) => sources
  .map((s, i) => (wanted(i + 1) ? `[${i + 1}] ${label(s)}${s.nearby ? ' (nearby)' : ''}: ${s.shown}` : null)).filter(Boolean).join('\n');

/* ---------- Checks that need no model, as in guards.py ---------- */

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}_\s]/gu, ' ').split(/\s+/).filter(Boolean).join(' ');

function vowelledArabic(text) {
  const full = text.split(/\s+/).map((word) => (word.match(/[\u064b-\u0650\u0652\u0670]/g) ?? []).length >= 2);
  return full.some((yes, i) => yes && full[i + 1]);
}

function inventedQuotes(text, texts) {
  const known = texts.map(plain);
  return [...text.matchAll(/[“"«]([^”"»]+)[”"»]/g)].map(([, quote]) => quote)
    .filter((quote) => quote.trim().split(/\s+/).length >= 4 && !known.some((k) => k.includes(plain(quote))));
}

export function findErrors(paragraphs, sources) {
  const errors = [];
  paragraphs.forEach(({ text, sources: cited }, i) => {
    const name = `Paragraph ${i + 1}`;
    const real = cited.filter((n) => sources[n - 1]).map((n) => sources[n - 1]);
    const missing = cited.filter((n) => !sources[n - 1]);
    if (!cited.length) errors.push(`${name} has no source`);
    if (missing.length) errors.push(`${name} cites sources that do not exist: [${missing.join(', ')}]`);
    if (inventedQuotes(text, real.map((s) => s.text)).length) errors.push(`${name} has a quotation that is not in its sources. Paraphrase it`);
    const verses = new Set(real.filter((s) => s.kind === 'quran').map((s) => `${s.surah}:${s.verse}`));
    if ([...text.matchAll(VERSE_REF)].some(([, s, v]) => !verses.has(`${+s}:${+v}`))) errors.push(`${name} mentions a verse number that is not one of its sources`);
  });
  if (vowelledArabic(paragraphs.map((p) => p.text).join(' '))) errors.push('Do not write vowelled Arabic text');
  return errors;
}

/* Answers are written and checked in English, where the models make the fewest mistakes.
   Gives null when the translation cannot be used. */
async function translate(texts, language, message, ask) {
  if (language === 'en') return texts;
  const english = texts.join(' ');
  const terms = (shared.TERMS[language] ?? []).filter(([start]) => new RegExp(`\\b${start}`, /^[A-Z]/.test(start) ? '' : 'i').test(english)).map((pair) => pair.join(' = '));
  const prompt = fill(shared.TRANSLATE_PROMPT, {
    language: shared.LANGUAGES[language], message, paragraphs: texts.map((t, i) => `${i + 1}. ${t}`).join('\n'),
    terms: terms.length ? `\n- Use these words where they fit: ${terms.join('; ')}.` : '',
  });
  try {
    const { paragraphs } = await ask(STRONG, 'Translated', prompt, 3000);
    if (paragraphs.length === texts.length && paragraphs.every((t) => t.trim()) && !vowelledArabic(paragraphs.join(' '))) return paragraphs;
  } catch (error) {
    if (!(error instanceof BadReply)) throw error;
  }
  console.warn(`The translation into ${language} could not be used`);
  return null;
}

/* ---------- One question ---------- */

const asReference = (s) => (s.kind === 'quran'
  ? { kind: 'quran', surah: s.surah, verse: s.verse }
  : { kind: 'hadith', collection: s.collection, key: s.key, number: s.number, book: s.book });
const reply = (language, texts, sources) => ({
  language, paragraphs: texts.map((text) => ({ text, sources: [] })), sources: sources.map(asReference), written_by_ai: false, doubts: [], advice: null,
});

/* Calls send({ step }) while working and gives back the answer. `allow` counts the question. */
export async function answerQuestion({ message, history }, { db, key, own, url, allow, send, wait }) {
  const named = await namedSources(db, message);
  if (onlyReferences(message)) { // needs no model, so it is not counted
    return reply('en', named.length ? [] : ['I could not find that reference. Check the number and try again.'], named);
  }
  await allow();
  const ask = createModels({ key, own, url, wait });

  const past = history.map((t) => `User: ${t.question}\nAssistant: ${t.answer}`).join('\n');
  const plan = await ask(STRONG, 'Plan', fill(shared.PLAN_PROMPT, { history: past || '(nothing)', message }));
  const { language } = plan;
  if (!plan.about_islam) return reply(language, [shared.OFF_TOPIC[language]], []);
  plan.topics = searchPhrases(plan.topics, plan.overview);
  // The question is searched too, because the model's phrases change from one time to the next.
  plan.searched = plan.overview && plan.topics.length ? plan.topics : [...searchPhrases([plan.question]), ...plan.topics];
  if (!plan.use_quran && !plan.use_hadith) plan.use_quran = plan.use_hadith = true;
  const searching = ['quran', 'hadith'].filter((kind) => plan[`use_${kind}`]);
  await send({ step: 'plan', searching });

  const advice = plan.personal_ruling ? shared.SCHOLAR[language] : null;
  const notFound = () => ({ ...reply(language, [shared.NOT_FOUND[language]], []), advice });
  const found = (await Promise.all(searching.map(async (kind) => {
    const chosen = await research(kind, plan, db, ask);
    await send({ step: `${kind}_researcher` });
    return chosen;
  }))).flat();
  const sources = await numbered(db, named, found);
  if (!sources.length) return notFound();

  const sourcesOnly = () => reply(language, [shared.SOURCES_ONLY[language]], sources.filter((s) => !s.nearby));
  let problems = [];
  for (let drafts = 1; ; drafts += 1) {
    const final = drafts >= shared.MAX_DRAFTS;
    const draft = await ask(STRONG, 'Answer', fill(shared.WRITE_PROMPT, {
      question: plan.question, sources: listSources(sources), length: shared.LENGTHS[plan.overview ? 'overview' : 'answer'],
      fixes: problems.length ? `\nYour last draft had these problems. Fix them:\n- ${problems.join('\n- ')}` : '',
    }), 3000);
    if (!draft.enough || !draft.paragraphs.length) return notFound();
    await send({ step: 'write' });
    problems = findErrors(draft.paragraphs, sources);
    if (problems.length) {
      if (final) return sourcesOnly();
      await send({ step: 'retry' });
      continue;
    }
    const cited = unique(draft.paragraphs.flatMap((p) => p.sources));
    const review = await ask(STRONG, 'AnswerReview', fill(shared.REVIEW_PROMPT, {
      question: plan.question,
      sources: listSources(sources, (n) => cited.some((c) => Math.abs(c - n) <= 1)),
      paragraphs: draft.paragraphs.map((p, i) => `${i + 1}. ${p.text} (sources [${p.sources.join(', ')}])`).join('\n'),
    }));
    if (!review.approved) problems = review.problems.length ? review.problems : ['The reviewer rejected the draft'];
    let { paragraphs } = draft;
    const good = paragraphs.filter((_, i) => !review.wrong.includes(i + 1));
    if (problems.length && good.length < paragraphs.length) { // the reviewer said where the errors are
      if (good.length >= shared.ENOUGH_PARAGRAPHS || (final && good.length)) [paragraphs, problems] = [good, []];
      else if (final) return sourcesOnly();
    }
    if (problems.length && !final) {
      await send({ step: 'retry' });
      continue;
    }
    const shown = unique(paragraphs.flatMap((p) => p.sources)); // only cited sources, in the order they appear
    const texts = await translate(paragraphs.map((p) => p.text), language, message, ask);
    return {
      ...reply(texts ? language : 'en', [], shown.map((n) => sources[n - 1])),
      paragraphs: paragraphs.map((p, i) => ({ text: (texts ?? paragraphs.map((q) => q.text))[i], sources: unique(p.sources).map((n) => shown.indexOf(n) + 1) })),
      written_by_ai: true, doubts: problems, advice: plan.personal_ruling ? shared.SCHOLAR[texts ? language : 'en'] : null,
    };
  }
}
