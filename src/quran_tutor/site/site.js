/* Runs the app without a server, for GitHub Pages. It answers the page's /api/ requests in the browser.

   data/ holds the Arabic text, grammar and references. Translations, word meanings and tajweed
   colours belong to others, so they are loaded from Quran.com when they are shown and never saved. */

import { createSymbols } from './symbols.js';
import { createTutor, refOf, verseOf } from './lessons.js';

const CONTENT = document.querySelector('meta[name=content-api]').content;
const HADITHS = 'https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/editions';
const VERSE_AUDIO = 'https://verses.quran.com/';
const PAGE = 50; // verses in one request
const HADITHS_PER_PAGE = 10;
const REQUESTS = 6; // at the same time
const FILLER = new Set('a an the and but then so of to in for by from with is are was were my your his her its our their'.split(' '));

const pad = (n) => String(n).padStart(3, '0');
const online = window.fetch.bind(window);

/* ---------- Loading ---------- */

function once(load) {
  const saved = new Map();
  return (...key) => {
    const name = key.join('|');
    if (!saved.has(name)) {
      const loading = load(...key);
      saved.set(name, loading);
      loading.catch(() => saved.delete(name)); // try again next time
    }
    return saved.get(name);
  };
}

const file = once(async (name) => {
  const response = await online(`data/${name}.json`);
  if (!response.ok) throw new Error(`${name} returned ${response.status}`);
  return response.json();
});

let running = 0;
const queue = [];
async function download(url) {
  if (running >= REQUESTS) await new Promise((resolve) => { queue.push(resolve); });
  running += 1;
  try {
    for (let attempt = 0; ; attempt += 1) {
      const response = await online(url).catch(() => null);
      if (response?.ok) return await response.json();
      const temporary = !response || [403, 429].includes(response.status) || response.status >= 500; // jsDelivr says 403 when busy
      if (!temporary || attempt === 2) throw new Error(`${url} returned ${response?.status}`);
      await new Promise((resolve) => { setTimeout(resolve, 800 * 2 ** attempt); });
    }
  } finally {
    running -= 1;
    queue.shift()?.();
  }
}

const info = await file('info');
const symbols = createSymbols(info.tables);
const surahName = (id) => info.surahs[id - 1].name;

/* ---------- Verses from the content service ---------- */

const query = (lang) => `language=${lang}&words=true&word_fields=text_uthmani_tajweed&translations=${info.translations[lang][0]}&audio=${info.reciter}`;
const pageOf = once(async (surah, page, lang) => (await download(`${CONTENT}/verses/by_chapter/${surah}?${query(lang)}&per_page=${PAGE}&page=${page}`)).verses);
const single = once(async (surah, number, lang) => (await download(`${CONTENT}/verses/by_key/${surah}:${number}?${query(lang)}`)).verse);
const plainText = (html) => {
  const page = new DOMParser().parseFromString(html, 'text/html');
  page.querySelectorAll('sup').forEach((note) => note.remove());
  return page.body.textContent.trim();
};

/* The service's words joined with our Arabic text and corrected meanings. */
async function prepare(surah, number, lang, raw) {
  const verse = (await file(`quran/${surah}`))[number - 1];
  const theirs = raw.words.filter((w) => w.char_type_name === 'word');
  if (theirs.length !== verse.length) throw new Error(`${surah}:${number} does not line up`);
  return {
    number,
    juz: raw.juz_number,
    page: raw.page_number,
    audio: new URL(raw.audio.url, VERSE_AUDIO).href,
    segments: raw.audio.segments.filter((s) => s.length >= 3).map((s) => s.slice(-3)),
    translation: plainText(raw.translations[0].text),
    credit: info.translations[lang][1],
    words: verse.map(({ text, fixes }, i) => ({
      id: surah * 1e6 + number * 1000 + i + 1,
      position: i + 1,
      coloured: symbols.colourWord(text, theirs[i].text_uthmani_tajweed),
      meaning: fixes?.[lang] ?? (theirs[i].translation.text || null),
      say: theirs[i].transliteration.text,
      audio: `https://audio.qurancdn.com/wbw/${pad(surah)}_${pad(number)}_${pad(i + 1)}.mp3`,
    })).map((w) => ({ ...w, parts: symbols.withFamilies(w.coloured) })),
  };
}

const verseAt = once(async (surah, number, lang) => prepare(surah, number, lang, await single(surah, number, lang)));

async function versesBetween(surah, first, last, lang) {
  const numbers = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  if (numbers.length <= 5) return Promise.all(numbers.map((n) => verseAt(surah, n, lang)));
  const pages = [];
  for (let page = Math.ceil(first / PAGE); page <= Math.ceil(last / PAGE); page += 1) pages.push(pageOf(surah, page, lang));
  const raw = (await Promise.all(pages)).flat();
  return Promise.all(raw.filter((v) => v.verse_number >= first && v.verse_number <= last).map((v) => prepare(surah, v.verse_number, lang, v)));
}

/* ---------- Pages ---------- */

async function surah(id, lang) {
  const count = info.surahs[id - 1]?.verses;
  if (!count) throw Object.assign(new Error('Surah not found'), { status: 404 });
  const verses = await versesBetween(id, 1, count, lang);
  return { source: info.translations[lang][1], verses };
}

/* Same grouping as words.py: glosses that differ only in small words are one meaning. */
function meaningKey(text) {
  const plain = text.toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^\p{L}\p{N}_\s'’-]/gu, ' ');
  return plain.split(/\s+/).filter((w) => w && !FILLER.has(w)).join(' ') || plain.trim();
}

async function occurrences(id, { entry, group }) {
  if (entry === undefined) return { total: 0, groups: [] };
  const groups = (await file('usage'))[entry]; // [[count, word, word, ...], ...], the commonest first
  const order = [group, ...groups.keys()].filter((g, i, all) => all.indexOf(g) === i);
  const shown = await Promise.all(order.slice(0, 12).map(async (g) => {
    const [count, ...examples] = groups[g];
    const [s, v, p] = refOf(examples[0]);
    return {
      meaning: meaningKey((await verseAt(s, v, 'en')).words[p - 1].meaning),
      here: g === group,
      count,
      examples: await Promise.all(examples.map(async (e) => {
        const [es, ev, ep] = refOf(e);
        return { word_id: e, surah: es, verse: ev, parts: symbols.withFamilies([[symbols.plain((await file(`quran/${es}`))[ev - 1][ep - 1].text), null]]) };
      })),
    };
  }));
  // The page shows twelve and says how many more there are.
  return { total: groups.reduce((n, [count]) => n + count, 0), groups: [...shown, ...order.slice(12).map(() => ({}))] };
}

async function word(id) {
  const [s, v, p] = refOf(id);
  const ours = (await file(`quran/${s}`))[v - 1]?.[p - 1];
  if (!ours) throw Object.assign(new Error('Word not found'), { status: 404 });
  const [en, ur, hi] = await Promise.all(['en', 'ur', 'hi'].map(async (lang) => (await verseAt(s, v, lang)).words[p - 1]));
  return {
    id, surah: s, verse: v, position: p, parts: en.parts, transliteration: en.say, audio: en.audio,
    meanings: { en: en.meaning, ur: ur.meaning, hi: hi.meaning },
    root: ours.root ? [...ours.root].join(' ') : null,
    lemma: ours.lemma ?? null,
    grammar: ours.grammar.map(([text, kind]) => ({ text, label: info.grammar[kind][0], details: info.grammar[kind][1] })),
    rules: symbols.explainRules(en.coloured),
    ...symbols.readWord(ours.text),
    occurrences: await occurrences(id, ours),
  };
}

async function hadithCard(collection, key, number, book, lang) {
  const text = async (language) => (await download(`${HADITHS}/${language}-${collection}/${key}.json`)).hadiths[0].text.trim();
  const [arabic, english, urdu] = await Promise.all([text('ara'), text('eng'), lang === 'ur' ? text('urd').catch(() => '') : '']);
  return {
    kind: 'hadith', label: `${collection === 'bukhari' ? 'Sahih al-Bukhari' : 'Sahih Muslim'} ${number}`, book, arabic,
    text: urdu || english, text_language: urdu ? 'ur' : 'en',
    url: number.startsWith('Introduction') ? null : `https://sunnah.com/${collection}:${number.split('.')[0]}`,
  };
}

async function hadiths(prophet, start, lang) {
  const list = (await file('hadiths'))[prophet];
  const books = await file('hadith_books');
  return {
    total: list.length,
    hadiths: await Promise.all(list.slice(start, start + HADITHS_PER_PAGE).map(
      ([collection, key, number, book]) => hadithCard(collection, key, number, books[book], lang),
    )),
  };
}

/* ---------- The chat: backend/ answers with the names of its sources, and their texts are loaded here ---------- */

const KEY = 'groq-key'; // the visitor's own key, only in this browser
const REMEMBERED = 3; // questions, so that a follow-up question works
const chats = new Map();

async function chatSource(source, language) {
  if (source.kind === 'hadith') return hadithCard(source.collection, source.key, source.number, source.book, language);
  const lang = info.translations[language] ? language : 'en';
  const verse = await verseAt(source.surah, source.verse, lang);
  return {
    kind: 'quran', label: `${surahName(source.surah)} ${source.surah}:${source.verse}`, surah: source.surah, verse: source.verse,
    words: verse.words.map((w) => w.parts), text: verse.translation, text_language: lang, credit: verse.credit,
  };
}

async function finishAnswer(result, message, thread) {
  const sources = await Promise.all(result.sources.map((s) => chatSource(s, result.language).catch(() => ({ // the answer is still useful
    ...s, label: s.kind === 'quran' ? `${surahName(s.surah)} ${s.surah}:${s.verse}` : `${s.collection === 'bukhari' ? 'Sahih al-Bukhari' : 'Sahih Muslim'} ${s.number}`,
    words: [], arabic: '', url: null, text: 'This text could not be loaded. Check your connection, then ask again.', text_language: 'en',
  }))));
  const answer = result.paragraphs.map((p) => p.text).join(' ') || '(showed the requested text)';
  chats.set(thread, [...(chats.get(thread) ?? []), { question: message, answer: answer.slice(0, 400) }].slice(-REMEMBERED));
  return { ...result, sources };
}

/* Gives the page the same lines as the full app: { step }, { error } or { result }. */
function chat({ message, thread }) {
  const encoder = new TextEncoder();
  const body = new ReadableStream({
    async start(page) {
      const give = (event) => page.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      const handleLine = async (line) => {
        const event = JSON.parse(line);
        if (event.limit || event.key) $ownKey.open = true;
        give(event.result ? { result: await finishAnswer(event.result, message, thread) } : event);
      };
      try {
        const key = localStorage.getItem(KEY);
        const response = await online(`${CONTENT}/chat`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, history: chats.get(thread) ?? [], ...(key && { key }) }),
        });
        if (!response.ok) throw new Error((await response.json()).message);
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let waiting = '';
        let ended = false;
        while (!ended) {
          const { done, value = '' } = await reader.read();
          const lines = (waiting + value).split('\n');
          waiting = lines.pop();
          for (const line of lines) if (line) await handleLine(line);
          ended = done;
        }
      } catch (error) {
        console.error(error);
        give({ error: 'The answer could not be loaded. Check your connection, then try again.' });
      }
      page.close();
    },
  });
  return new Response(body, { headers: { 'Content-Type': 'application/x-ndjson' } });
}

const $ownKey = document.createElement('details');
$ownKey.className = 'own-key';
$ownKey.innerHTML = `
  <summary></summary>
  <p>Every visitor gets a few free questions each day. To ask more, make a free key at
    <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com</a> and paste it here.
    It is saved only in this browser. With each question it goes through our server to Groq, and we do not keep it.</p>
  <form><input type="password" autocomplete="off" placeholder="Paste your key here" aria-label="Your Groq key" required pattern="[A-Za-z0-9_\\-]{20,200}" title="The key from console.groq.com">
    <button class="primary">Save key</button> <button type="button" class="plain" hidden>Remove key</button></form>`;
function showOwnKey() {
  const saved = Boolean(localStorage.getItem(KEY));
  $ownKey.querySelector('summary').textContent = saved ? 'Using your own Groq key' : 'Use your own free key';
  $ownKey.querySelector('[type=button]').hidden = !saved;
}
$ownKey.querySelector('form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = $ownKey.querySelector('input');
  localStorage.setItem(KEY, input.value.trim());
  input.value = '';
  $ownKey.open = false;
  showOwnKey();
});
$ownKey.querySelector('[type=button]').addEventListener('click', () => { localStorage.removeItem(KEY); showOwnKey(); });
document.querySelector('#chat').after($ownKey);
showOwnKey();

const tutor = once(async () => createTutor({
  course: await file('course'),
  duas: await file('duas'),
  loadJuz: (number) => file(`juz/${number}`),
  letterNames: Object.fromEntries(Object.entries(info.tables.letters).map(([c, [name]]) => [c, name])),
  surahName,
  storage: localStorage,
  live: {
    word: async (id, lang) => {
      const dua = (await file('duas')).shown[id];
      if (dua) return { parts: [[dua[0], null]], say: dua[1], audio: null, meaning: dua[2][lang] };
      const { parts, say, audio, meaning } = (await verseAt(...verseOf(id).split(':').map(Number), lang)).words[(id % 1000) - 1];
      return { parts, say, audio, meaning };
    },
    verse: async (verse, lang) => {
      if (verse.startsWith('0:')) return { audio: null, translation: (await file('duas')).duas.find((d) => `0:${d.id}` === verse).translation[lang], credit: null };
      const { audio, translation, credit } = await verseAt(...verse.split(':').map(Number), lang);
      return { audio, translation, credit };
    },
  },
}));

/* ---------- The /api/ requests ---------- */

const routes = [
  [/^surahs$/, () => info.surahs],
  [/^surahs\/(\d+)$/, ([id], { lang }) => surah(+id, lang)],
  [/^words\/(\d+)$/, ([id]) => word(+id)],
  [/^signs$/, () => info.signs],
  [/^recite$/, () => ({ available: false })],
  [/^adhkar$/, () => file('adhkar')],
  [/^reflect$/, () => file('reflect')],
  [/^reflect\/hadith\/(\d+)$/, async ([place], { lang }) => hadithCard(...(await file('reflect_hadiths'))[place], lang)],
  [/^reflect\/word\/(\d+)$/, async ([place], { lang }) => {
    const { surah: s, first: v, position } = (await file('reflect')).words[place];
    const { parts, say, audio, meaning } = (await verseAt(s, v, lang)).words[position - 1];
    const { root } = (await file(`quran/${s}`))[v - 1][position - 1];
    return { parts, say, audio, meaning, root: root ? [...root].join(' ') : null };
  }],
  [/^opening$/, () => file('opening')],
  [/^prophets$/, async () => Object.values(await file('prophets')).map(({ events, also_named, hadith_note, ...p }) => ({ ...p, events: events.length }))],
  [/^prophets\/([\w-]+)$/, async ([id]) => (await file('prophets'))[id]],
  [/^prophets\/([\w-]+)\/hadiths$/, ([id], { lang, start }) => hadiths(id, +start, lang)],
  [/^passages\/(\d+)\/(\d+)\/(\d+)$/, async ([s, first, last], { lang }) => (await versesBetween(+s, +first, +last, lang))
    .map((v) => ({ number: v.number, words: v.words.map((w) => w.parts), text: v.translation, credit: v.credit }))],
  [/^tutor$/, async (_, { lang }) => (await tutor()).progress(lang)],
  [/^tutor\/check$/, async (_, { lang }, body) => (body ? (await tutor()).place(body.answers) : (await tutor()).levelCheck(lang))],
  [/^tutor\/lesson$/, async (_, { lang }) => {
    navigator.storage?.persist?.(); // ask the browser not to clear the progress by itself
    return (await tutor()).start(lang);
  }],
  [/^tutor\/path$/, async (_, { lang }, body) => {
    await (await tutor()).choose(body);
    return (await tutor()).progress(lang);
  }],
  [/^tutor\/answer$/, async (_, { lang }, body) => (await tutor()).answer(body, lang)],
  [/^tutor\/unskip\/(\d+)\/(\d+)$/, async ([s, v]) => (await tutor()).unskip(`${s}:${v}`)],
  [/^tutor\/reset$/, async () => { (await tutor()).reset(); return {}; }],
  [/^tutor\/backup$/, async (_, __, body) => (body ? (await tutor()).restore(body.text) : { text: (await tutor()).backup() })],
];

async function handle(path, options) {
  const url = new URL(path, 'https://site.invalid');
  const name = url.pathname.slice('/api/'.length);
  if (name === 'chat') return chat(JSON.parse(options.body));
  const params = { lang: 'en', start: 0, ...Object.fromEntries(url.searchParams) };
  const json = (data, status) => new Response(JSON.stringify(data ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  for (const [pattern, answer] of routes) {
    const match = name.match(pattern);
    if (!match) continue;
    try {
      const data = await answer(match.slice(1), params, options?.body && JSON.parse(options.body));
      return data === undefined && !options ? json({}, 404) : json(data, 200);
    } catch (error) {
      if (!error.status) console.error(error);
      return json({ detail: error.message }, error.status ?? 503);
    }
  }
  return json({}, 404);
}

window.fetch = (path, options) => (typeof path === 'string' && path.startsWith('/api/') ? handle(path, options) : online(path, options));

await import('./app.js'); // only now, because it asks for the surahs at once
