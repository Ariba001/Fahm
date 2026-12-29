import { aboutHtml, aboutTitle, mountReciter } from './recite.js';
import { booksHtml } from './books.js';
import { namesHtml, nasheedButton, nasheedHtml } from './names.js';
import { namazGroups, namazHtml } from './namaz.js';
import { createTutor } from './tutor.js';

const $ = (selector, root = document) => root.querySelector(selector);
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => escapes[c]);

const settings = { mode: 'words', colours: true, lang: 'en', ...load() };
const audio = new Audio();
let surahs = [];
let current = { id: null, lang: null, verses: [] };
let canListen = false; // is the speech model installed?
let reciting = null; // { number, close }
let playing = null; // { verse, keepGoing }
let waiting = []; // the sounds to play after this one
const BACK = 5; // seconds

function load() {
  try { return JSON.parse(localStorage.getItem('settings')) ?? {}; } catch { return {}; }
}

async function get(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json();
}

const arabic = (parts) => parts
  .map(([text, family]) => (family ? `<span class="${family}">${esc(text)}</span>` : esc(text)))
  .join('');
const arabicNumber = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);

/* ---------- Settings ---------- */

function applySettings() {
  localStorage.setItem('settings', JSON.stringify(settings));
  document.body.classList.toggle('reading', settings.mode === 'reading');
  document.body.classList.toggle('colours', settings.colours);
  $('#colours').checked = settings.colours;
  $('#lang').value = settings.lang;
  for (const button of $('#mode').children) {
    button.setAttribute('aria-pressed', button.dataset.value === settings.mode);
  }
}

/* ---------- Home page: a closed mushaf that opens onto the surahs ---------- */

const pageHtml = (surah, verses, bismillah) => `
  <span class="sheet"><span class="cartouche ar" lang="ar">${esc(surah.arabic)}</span>
    <span class="lines ar" lang="ar">${bismillah ? `<span class="first">${esc(bismillah)}</span>` : ''}
      ${verses.map((text, i) => `${esc(text)} <span class="no">﴿${arabicNumber(i + 1)}﴾</span>`).join(' ')}</span></span>`;

// Line drawings for the doorways, 48 by 48.
const SECTIONS = [
  ['surahs', 'Surahs', 'Read word by word', '<path d="M24 15c-5-4-11-5-18-4v22c7-1 13 0 18 4 5-4 11-5 18-4V11c-7-1-13 0-18 4zv22M11 18c3 0 6 .6 8 2M11 25c3 0 6 .6 8 2M37 18c-3 0-6 .6-8 2M37 25c-3 0-6 .6-8 2"/>'],
  ['learn', 'Learn', 'Short daily lessons', '<path d="M24 3v5M18 13c0-3 2.5-5 6-5s6 2 6 5M15 13h18l3 8-4 17H16l-4-17zM12 21h24M18 43h12M20 38l-2 5M28 38l2 5"/><path d="M24 34c-3 0-4-2-4-4 0-3 4-4 4-7 0 3 4 4 4 7 0 2-1 4-4 4z"/>'],
  ['prophets', 'Prophets', 'Their stories', '<path d="M24 4l2.5 7.5L34 14l-7.5 2.5L24 24l-2.5-7.5L14 14l7.5-2.5zM3 40c7-1 10-10 17-10s9 6 14 6 7-3 11-3M11 43c8 0 12-3 18-3s9 2 14 2M9 8v4M7 10h4M39 22v4M37 24h4"/>'],
  ['adhkar', 'Adhkar', 'Daily duas', '<circle cx="24.0" cy="7.0" r="2.3"/><circle cx="30.0" cy="8.6" r="2.3"/><circle cx="34.4" cy="13.0" r="2.3"/><circle cx="36.0" cy="19.0" r="2.3"/><circle cx="34.4" cy="25.0" r="2.3"/><circle cx="30.0" cy="29.4" r="2.3"/><circle cx="24.0" cy="31.0" r="2.3"/><circle cx="18.0" cy="29.4" r="2.3"/><circle cx="13.6" cy="25.0" r="2.3"/><circle cx="12.0" cy="19.0" r="2.3"/><circle cx="13.6" cy="13.0" r="2.3"/><circle cx="18.0" cy="8.6" r="2.3"/><path d="M24 33.5v4M21 37.5h6l1.5 8h-9zM24 40v5"/>'],
  ['namaz', 'Namaz', 'How to pray', '<path d="M11 7h26v34H11zM15 37V21c0-5 5-7 9-11 4 4 9 6 9 11v16zM24 17v4M21.5 24a2.5 2.5 0 0 1 5 0v5h-5zM13 41v4M18.5 41v4M24 41v4M29.5 41v4M35 41v4M13 7V3M18.5 7V3M24 7V3M29.5 7V3M35 7V3"/>'],
  ['names', 'Names', 'The names of Allah', '<path d="M24 4l5.9 5.9h8.2v8.2L44 24l-5.9 5.9v8.2h-8.2L24 44l-5.9-5.9H9.9v-8.2L4 24l5.9-5.9V9.9h8.2z"/><circle cx="24" cy="24" r="9"/><path d="M24 18l1.7 4.3L30 24l-4.3 1.7L24 30l-1.7-4.3L18 24l4.3-1.7z"/>'],
  ['books', 'Books', 'Read the sources', '<path d="M7 9h9v32H7zM16 5h9v36h-9zM27.5 11l8.7-2.3 8 30-8.7 2.3zM7 15h9M7 35h9M16 12h9M16 34h9M29 16.8l8.7-2.3M33.8 34.7l8.7-2.3"/>'],
  ['ask', 'Ask', 'Answers with sources', '<path d="M40 5C27 7 17 17 14 31l3 3C31 31 40 19 40 5zM14 31L7 41M17 34c5-9 10-15 16-21M6 44h27"/>'],
];
const SHAMSA = `<svg viewBox="-50 -50 100 100" fill="none" stroke="currentColor">
  ${[0, 22.5, 45, 67.5].map((turn) => `<rect x="-31" y="-31" width="62" height="62" transform="rotate(${turn})" stroke-width="1.1"/>`).join('')}
  <circle r="29" fill="var(--cover)" stroke-width="1.5"/>
  ${[0, 45].map((turn) => `<rect x="-18" y="-18" width="36" height="36" transform="rotate(${turn})" stroke-width="1.5"/>`).join('')}
  <circle r="11" stroke-width="1.1"/><path d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2z" fill="currentColor" stroke="none"/></svg>`;
const ARCH = 'M5 137V62C5 38 34 28 50 4 66 28 95 38 95 62V137Z';

async function showHome() {
  document.title = 'Fahm: understand the Quran, word by word';
  const page = $('#home');
  $('.book')?.classList.remove('open');
  if (page.innerHTML) return;
  page.innerHTML = `
    <a class="book" href="#/surahs" aria-label="Open the surahs">
      <span class="leaf left"></span>
      <span class="turning">
        <span class="cover">${SHAMSA}</span>
        <span class="leaf right"></span>
      </span>
    </a>
    <h1>Fahm <span class="ar" lang="ar">فهم</span></h1>
    <p class="motto">Understand the Quran, word by word</p>
    <ul class="doors">${SECTIONS.map(([id, name, about, drawing]) => `
      <li class="to-${id}"><a href="#/${id}">
        <svg class="arch" viewBox="0 0 100 140" aria-hidden="true">
          <path class="wall" d="${ARCH}"/><path class="line" d="${ARCH}" transform="translate(8 11.5) scale(.84)"/>
          <g class="drawing" transform="translate(22 58) scale(1.16)">${drawing}</g></svg>
        <b>${name}</b><small>${about}</small></a></li>`).join('')}</ul>`;
  const pages = await get('/api/opening').catch(() => null); // seen while the book opens
  if (!pages) return;
  $('.book .left').innerHTML = pageHtml(surahs[1], pages[2], pages[1][0]);
  $('.book .right').innerHTML = pageHtml(surahs[0], pages[1]);
}

$('#home').addEventListener('click', (event) => {
  const book = event.target.closest('.book');
  if (!book || event.ctrlKey || event.metaKey || event.shiftKey || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  event.preventDefault();
  if (book.classList.contains('open')) return;
  book.classList.add('open');
  setTimeout(() => { if (book.classList.contains('open') && !$('#home').hidden) location.hash = '#/surahs'; }, 1700);
});

/* ---------- Surahs page ---------- */

function showIndex() {
  document.title = 'Surahs · Fahm';
  const page = $('#index');
  if (!page.innerHTML) {
    page.innerHTML = `
      <header><h1>Surahs</h1>
        <div class="segmented" id="place" role="group" aria-label="Where it was revealed">
          <button data-place="" aria-pressed="true">All</button>
          <button data-place="makkah" aria-pressed="false">Makkah</button>
          <button data-place="madinah" aria-pressed="false">Madinah</button>
        </div>
        <input id="find" type="search" placeholder="Surah name or 2:255" aria-label="Find a surah or verse"></header>
      <p id="continue"></p>
      <ol id="all-surahs"></ol>`;
    renderIndex();
  }
  const last = surahs.find((s) => s.id === settings.last);
  $('#continue').innerHTML = last ? `<a class="primary" href="#/${last.id}">Continue ${esc(last.name)}</a>` : '';
}

function renderIndex() {
  const place = $('#place [aria-pressed=true]').dataset.place;
  const { found, verse } = findSurahs($('#find').value);
  $('#all-surahs').innerHTML = found.filter((s) => !place || s.place === place).map((s) => `
    <li><a href="#/${s.id}${verse}">
      <span class="star">${s.id}</span>
      <span><b>${esc(s.name)}</b><small>${esc(s.meaning)}</small><small>${s.verses} verses</small></span>
      <span class="ar" lang="ar">${esc(s.arabic)}</span>
    </a></li>`).join('') || '<li class="empty">No surah matches. Try a name, a number, or 2:255.</li>';
}

$('#index').addEventListener('input', renderIndex);
$('#index').addEventListener('click', (event) => {
  const chosen = event.target.closest('[data-place]');
  if (!chosen) return;
  for (const button of $('#place').children) button.setAttribute('aria-pressed', button === chosen);
  renderIndex();
});
$('#index').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.target.id === 'find') $('#all-surahs a')?.click();
});

/* ---------- Surah list ---------- */

/* By name, number, or a verse such as 2:255. */
function findSurahs(text) {
  const query = text.trim().toLowerCase();
  const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const reference = query.match(/^(\d+)\s*:\s*(\d+)$/);
  const found = surahs.filter((s) => reference
    ? s.id === +reference[1]
    : !query || String(s.id) === query || s.arabic.includes(query)
      || (plain(query) && plain(s.name + s.meaning).includes(plain(query))));
  return { found, verse: reference ? `/${+reference[2]}` : '' };
}

function renderSurahs() {
  const { found, verse } = findSurahs($('#search').value);
  $('#surah-list').innerHTML = found.map((s) => `
    <li><a href="#/${s.id}${verse}" ${s.id === current.id ? 'aria-current="page"' : ''}>
      <span class="no">${s.id}</span>
      <span>${esc(s.name)}<small>${esc(s.meaning)}</small></span>
      <span class="ar" lang="ar">${esc(s.arabic)}</span>
    </a></li>`).join('') || '<li class="empty">No surah matches. Try a name, a number, or 2:255.</li>';
}

/* ---------- Reader ---------- */

function renderSurah(surah, data) {
  const { lang } = settings;
  const words = (verse) => verse.words.map((w) => `
    <button class="w" data-word="${w.id}" data-position="${w.position}" aria-pressed="false">
      <span class="ar" lang="ar">${arabic(w.parts)}</span>
      <span class="gloss" lang="${lang}">${esc(w.meaning)}</span>
    </button>`).join('');
  $('#reader').innerHTML = `
    <div class="title">
      <h1 class="ar" lang="ar">${esc(surah.arabic)}</h1>
      <p>${esc(surah.name)}, “${esc(surah.meaning)}”. ${surah.verses} verses, revealed in ${surah.place === 'makkah' ? 'Makkah' : 'Madinah'}.</p>
      <button data-play-surah>Listen to surah</button>
    </div>
    ${surah.bismillah ? '<p class="bismillah ar" lang="ar">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَـٰنِ ٱلرَّحِيمِ</p>' : ''}
    ${data.verses.map((v) => `
      <article class="verse" id="v${v.number}">
        <div class="verse-head"><b>${surah.id}:${v.number}</b>
          <button class="plain" data-play="${v.number}">Listen</button>
          ${canListen ? `<button class="plain" data-open-recite="${v.number}">Recite</button>` : ''}</div>
        <div class="words">${words(v)}<span class="end" lang="ar">﴿${arabicNumber(v.number)}﴾</span></div>
        <p class="meaning" lang="${lang}">${esc(v.translation)}</p>
      </article>`).join('')}
    <p class="source">Arabic text: <a href="https://tanzil.net">Tanzil Project</a>.
      Translation: ${esc(data.source)}, via Quran.com. Recitation: Mishary Alafasy.
      Grammar: <a href="https://corpus.quran.com">Quranic Arabic Corpus</a>.</p>
    <div id="player" role="group" aria-label="Listening" hidden>
      <b></b>
      <button data-player="previous">Previous verse</button>
      <button data-player="back">Back ${BACK} s</button>
      <button data-player="pause">Pause</button>
      <button data-player="next">Next verse</button>
      <button data-player="stop">Stop</button>
    </div>`;
}

function closeRecite() {
  reciting?.close();
  reciting = null;
}

function openRecite(number) {
  const same = reciting?.number === number;
  closeRecite();
  if (same) return;
  stop();
  const verse = current.verses.find((v) => v.number === number);
  const box = document.createElement('div');
  $(`#v${number}`).append(box);
  const unmount = mountReciter(box, {
    surah: current.id, verse: number, words: verse.words, lang: settings.lang, esc, arabic,
    findAudio: async (position) => (await get(`/api/words/${verse.words.find((w) => w.position === position).id}`)).audio,
  });
  reciting = { number, close: () => { unmount(); box.remove(); } };
}

async function route() {
  const isAsk = location.hash === '#/ask';
  const isProphets = location.hash.startsWith('#/prophets');
  const isLearn = location.hash === '#/learn';
  const isAdhkar = location.hash === '#/adhkar';
  const isNamaz = location.hash === '#/namaz';
  const isBooks = location.hash === '#/books';
  const isNames = location.hash === '#/names';
  const isHome = ['', '#/'].includes(location.hash);
  const isIndex = location.hash === '#/surahs';
  document.body.classList.toggle('asking', isAsk);
  document.body.classList.toggle('prophets', isProphets);
  document.body.classList.toggle('learning', isLearn);
  document.body.classList.toggle('adhkar', isAdhkar);
  document.body.classList.toggle('namaz-page', isNamaz);
  document.body.classList.toggle('books', isBooks);
  document.body.classList.toggle('names-page', isNames);
  document.body.classList.toggle('home', isHome);
  $('#home').hidden = !isHome;
  document.body.classList.toggle('choosing', isIndex);
  $('#index').hidden = !isIndex;
  if (isAdhkar && $('#adhkar').hidden) scrollTo(0, 0); // a change of language keeps the place
  $('#adhkar').hidden = !isAdhkar;
  $('#go-adhkar').toggleAttribute('aria-current', isAdhkar);
  if (isNamaz && $('#namaz').hidden) scrollTo(0, 0);
  $('#namaz').hidden = !isNamaz;
  $('#go-namaz').toggleAttribute('aria-current', isNamaz);
  $('#names').hidden = !isNames;
  $('#names').innerHTML = ''; // this also stops the nasheed
  $('#go-names').toggleAttribute('aria-current', isNames);
  $('#books').hidden = !isBooks;
  $('#go-books').toggleAttribute('aria-current', isBooks);
  $('#learn').hidden = !isLearn;
  $('#go-learn').toggleAttribute('aria-current', isLearn);
  tutor.close();
  closeRecite();
  $('#ask').hidden = !isAsk;
  $('#prophets').hidden = !isProphets;
  $('#go-ask').toggleAttribute('aria-current', isAsk);
  $('#go-prophets').toggleAttribute('aria-current', isProphets);
  $('#go-read').toggleAttribute('aria-current', !isAsk && !isProphets && !isLearn && !isAdhkar && !isNamaz && !isBooks && !isNames && !isHome);
  if (isHome) {
    stop();
    scrollTo(0, 0);
    return showHome();
  }
  if (isIndex) {
    stop();
    scrollTo(0, 0);
    return showIndex();
  }
  if (isLearn) {
    stop();
    document.title = 'Learn · Fahm';
    return tutor.open();
  }
  if (isProphets) {
    stop();
    return showProphets(location.hash.split('/')[2]);
  }
  if (isAdhkar) {
    stop();
    return showAdhkar();
  }
  if (isNamaz) {
    stop();
    document.title = 'Namaz · Fahm';
    $('#namaz').innerHTML = namazHtml(settings.lang, beadsHtml(namazGroups(settings.lang), 'Jump to a step'));
    followBeads();
    return;
  }
  if (isNames) {
    stop();
    document.title = 'Names of Allah · Fahm';
    $('#names').innerHTML = namesHtml(settings.lang, esc);
    scrollTo(0, 0);
    return;
  }
  if (isBooks) {
    stop();
    document.title = 'Books · Fahm';
    $('#books').innerHTML ||= booksHtml(esc);
    scrollTo(0, 0);
    return;
  }
  if (isAsk) {
    stop();
    document.title = 'Ask · Fahm';
    $('#question').focus();
    return;
  }
  const [, id = '1', verse, wordId] = location.hash.split('/');
  const surah = surahs.find((s) => s.id === +id) ?? surahs[0];
  if (current.id !== surah.id || current.lang !== settings.lang) {
    if (current.id !== surah.id) {
      stop();
      closePanel();
      if (!wordId) emptyPanel();
    }
    const { lang } = settings;
    let data;
    try {
      data = await get(`/api/surahs/${surah.id}?lang=${lang}`);
    } catch {
      $('#reader').innerHTML = '<p class="empty">This surah could not be loaded. Check your connection, then reload.</p>';
      return;
    }
    if (location.hash.split('/')[1] !== id) return; // moved on while loading
    current = { id: surah.id, lang, verses: data.verses };
    renderSurah(surah, data);
    renderSurahs();
    $('#surah-list [aria-current]')?.scrollIntoView({ block: 'nearest' });
    scrollTo(0, 0);
  }
  document.title = `${surah.name} · Fahm`;
  settings.last = surah.id; // for Continue on the Surahs page
  localStorage.setItem('settings', JSON.stringify(settings));
  if (verse) {
    const target = $(`#v${+verse}`);
    target?.scrollIntoView();
    // Lines change height when the Arabic font arrives, so settle the position again.
    if (document.fonts.status === 'loading') document.fonts.ready.then(() => target?.scrollIntoView());
  }
  if (wordId) showWord(+wordId);
}

/* ---------- Word panel ---------- */

const rows = (items, symbol, body) => `<ul class="rows">${items.map((item) => `
  <li><span class="ar" lang="ar">${symbol(item)}</span><div>${body(item)}</div></li>`).join('')}</ul>`;
const onCarrier = (mark) => `ـ${esc(mark.char)}`;
const named = (item) => `<strong>${esc(item.name)}</strong><p>${esc(item.how)}</p>`;
const stopSign = (s) => `<strong>${esc(s.name)}</strong> <span class="action ${s.action}">${esc(s.label)}</span><p>${esc(s.how)}</p>`;

function emptyPanel() {
  $('#word').innerHTML = `<h3>Tap any word</h3>
    <p class="note">You will see its letters, how to say it, its root, and what the same word means in other surahs.</p>`;
}

async function showWord(id) {
  let w;
  try { w = await get(`/api/words/${id}`); } catch {
    $('#word').innerHTML = '<p class="note">This word could not be loaded. Try again.</p>';
    return;
  }
  document.querySelectorAll('.w[aria-pressed=true]').forEach((el) => el.setAttribute('aria-pressed', 'false'));
  $(`.w[data-word="${id}"]`)?.setAttribute('aria-pressed', 'true');
  const lang = w.meanings[settings.lang] ? settings.lang : 'en';
  const { total, groups } = w.occurrences;
  const letters = (l) => `<strong>${esc(l.name)}</strong>${l.say ? `<em>${esc(l.say)}</em>` : ''}
    <p>${esc(l.how)}${l.marks.map((m) => `<br><strong>${esc(m.name)}:</strong> ${esc(m.how)}`).join('')}</p>`;
  const panel = $('#word');
  panel.innerHTML = `
    <button class="plain close" data-close>Close</button>
    <p class="big ar" lang="ar">${arabic(w.parts)}</p>
    <p class="say">${esc(w.transliteration)}</p>
    <p class="main" lang="${lang}">${esc(w.meanings[lang])}</p>
    <div class="actions">
      ${w.audio ? `<button class="plain" data-say="${esc(w.audio)}">Hear this word</button>` : ''}
    </div>
    <section id="study"><button class="primary" data-explain="${w.id}">Explain this word</button></section>
    ${w.stops.length ? `<section><h3>At this word</h3>${rows(w.stops, onCarrier, stopSign)}</section>` : ''}
    ${w.places.length ? `<section><h3>Page sign</h3>${rows(w.places, (p) => esc(p.char), named)}</section>` : ''}
    <section><h3>Letters</h3>${rows(w.letters, (l) => esc(l.display), letters)}</section>
    ${w.rules.length ? `<section><h3>Tajweed</h3>${rows(w.rules, (r) => `<span class="key ${r.family}">${esc(r.text)}</span>`, named)}</section>` : ''}
    <section><h3>Grammar</h3><dl class="facts">
      ${w.root ? `<div><dt>Root</dt><dd class="ar" lang="ar">${esc(w.root)}</dd></div>` : ''}
      ${w.lemma ? `<div><dt>Dictionary form</dt><dd class="ar" lang="ar">${esc(w.lemma)}</dd></div>` : ''}
      ${w.grammar.map((g) => `<div><dt>${esc(g.label)}${g.details ? `, ${esc(g.details)}` : ''}</dt><dd class="ar" lang="ar">${esc(g.text)}</dd></div>`).join('')}
    </dl></section>
    ${total > 1 ? `<section><h3>Meaning across the Quran</h3>
      <p class="note">Used ${total} times. Grouped by its English word-by-word translation.</p>
      ${groups.slice(0, 12).map((g, i) => `<details class="sense" ${i < 2 ? 'open' : ''}>
        <summary>${esc(g.meaning)} <span class="count">${g.count}×</span>${g.here ? ' <span class="here">here</span>' : ''}</summary>
        ${g.examples.map((e) => `<a href="#/${e.surah}/${e.verse}/${e.word_id}"><span>${esc(surahs[e.surah - 1].name)} ${e.surah}:${e.verse}</span><span class="ar" lang="ar">${arabic(e.parts)}</span></a>`).join('')}
      </details>`).join('')}
      ${groups.length > 12 ? `<p class="note">And ${groups.length - 12} rarer translations.</p>` : ''}
    </section>` : ''}`;
  panel.classList.add('open');
  panel.scrollTop = 0;
}

const steps = {
  collect: 'Finding every use of this word',
  read_context: 'Reading it in each verse',
  research_tafsir: 'Searching the commentary',
  write: 'Writing the explanation',
  check: 'Checking it against the verses',
  retry: 'Fixing what the reviewer found',
};

async function explainWord(id) {
  const box = $('#study');
  const { lang } = settings;
  const isCurrent = () => box.isConnected; // the learner may tap another word meanwhile
  const done = new Set();
  const progress = () => {
    // Steps report when they finish, so the next unfinished one is in progress.
    const order = ['collect', 'read_context', 'research_tafsir', 'write', ...(done.has('retry') ? ['retry'] : []), 'check'];
    const active = order.find((step) => !done.has(step));
    box.innerHTML = `<ul class="steps" role="status">${order.map((step) => `
      <li class="${done.has(step) ? 'done' : step === active ? 'active' : ''}">${steps[step]}</li>`).join('')}</ul>`;
  };
  const fail = (message) => {
    if (isCurrent()) box.innerHTML = `<p class="note">${esc(message)}</p><button class="primary" data-explain="${id}">Try again</button>`;
  };
  progress();
  try {
    await stream(`/api/words/${id}/explain?lang=${lang}`, null, (event) => {
      if (!isCurrent()) return;
      if (event.step) { done.add(event.step); progress(); }
      if (event.error) fail(event.error);
      if (event.result) box.innerHTML = studyHtml(event.result, lang);
    });
  } catch {
    fail('The explanation could not be loaded. Check that the server is running.');
  }
}

/* The agents send one JSON object per line while they work. */
async function stream(path, body, onEvent) {
  const response = await fetch(path, {
    method: 'POST',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  let last = {};
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) { last = JSON.parse(line); onEvent(last); }
  }
  if (!last.result && !last.error) throw new Error('The stream ended early');
}

function studyHtml(study, lang) {
  const places = (sense) => sense.usages.map((u) => `<a href="#/${u.surah}/${u.verse}/${u.word_id}">${u.surah}:${u.verse}</a>`).join(' ');
  return `
    <h3>What it means here</h3>
    <p lang="${lang}">${esc(study.here)}</p>
    ${study.tafsir ? `<blockquote>${esc(study.tafsir.quote)}<cite>${esc(study.tafsir.source)}</cite></blockquote>` : ''}
    ${study.senses.length > 1 ? `<h3>Its meanings</h3>
      <p lang="${lang}">${esc(study.link)}</p>
      <ul class="senses">${study.senses.map((s) => `<li>
        <p lang="${lang}"><strong>${esc(s.meaning)}</strong>${s.here ? ' <span class="here">here</span>' : ''}<br>${esc(s.explanation)}</p>
        <p class="places">${places(s)}</p></li>`).join('')}</ul>` : ''}
    ${study.doubts.length ? `<p class="doubt">The reviewer still had doubts: ${esc(study.doubts.join(' '))}</p>` : ''}
    <p class="note">Written by AI from ${study.studied} of ${study.total} uses. Check important points with a teacher.</p>`;
}

function closePanel() {
  $('#word').classList.remove('open');
}

/* ---------- Ask page ---------- */

let thread = crypto.randomUUID?.() ?? '00000000-0000-4000-8000-' + String(Date.now()).slice(-12);
let asking = false;
const starters = [
  'What do the Quran and hadith say about patience?',
  'How should we treat our neighbours?',
  'माता-पिता के बारे में क़ुरआन क्या कहता है?',
  'روزے کا مقصد کیا ہے؟',
  'Show me 2:255',
];
const chatSteps = {
  plan: 'Understanding the question',
  quran_researcher: 'Searching the Quran',
  hadith_researcher: 'Searching Bukhari and Muslim',
  write: 'Writing the answer',
  retry: 'Fixing what the reviewer found',
  verify: 'Checking it against the sources',
};

function newChat() {
  $('#chat').innerHTML = `<h1>Ask about the Quran and hadith</h1>
    <p class="note">Answers come only from the Quran, Sahih al-Bukhari and Sahih Muslim, and always show their sources. Ask in English, Urdu, Hindi or Arabic.</p>
    <div class="starters">${starters.map((q) => `<button data-ask="${esc(q)}" dir="auto">${esc(q)}</button>`).join('')}</div>`;
}

async function askQuestion(message) {
  if (asking || !message.trim()) return;
  asking = true;
  $('#ask-form button').disabled = true;
  if ($('.starters')) $('#chat').innerHTML = '';
  $('#chat').insertAdjacentHTML('beforeend', `<h2 class="asked" dir="auto">${esc(message)}</h2><div class="answer"></div>`);
  const box = $('#chat').lastElementChild;
  box.previousElementSibling.scrollIntoView();
  const done = new Set();
  let searching = ['quran', 'hadith'];
  const progress = () => {
    const order = ['plan', ...searching.map((s) => `${s}_researcher`), 'write', ...(done.has('retry') ? ['retry'] : []), 'verify'];
    const active = order.find((step) => !done.has(step));
    box.innerHTML = `<ul class="steps" role="status">${order.map((step) => `
      <li class="${done.has(step) ? 'done' : step === active ? 'active' : ''}">${chatSteps[step]}</li>`).join('')}</ul>`;
  };
  const fail = (text) => {
    box.innerHTML = `<p class="note">${esc(text)}</p><button class="plain" data-ask="${esc(message)}">Try again</button>`;
  };
  progress();
  try {
    await stream('/api/chat', { message, thread }, (event) => {
      if (event.searching) searching = event.searching;
      if (event.step) { done.add(event.step); progress(); }
      if (event.error) fail(event.error);
      if (event.result) box.innerHTML = answerHtml(event.result);
    });
  } catch {
    fail('The answer could not be loaded. Try again in a minute.');
  }
  asking = false;
  $('#ask-form button').disabled = false;
}

let answers = 0;
function answerHtml(answer) {
  const id = ++answers;
  const cite = (n) => `<a class="cite" href="#" data-source="s${id}-${n}" title="${esc(answer.sources[n - 1].label)}">${n}</a>`;
  return `
    ${answer.paragraphs.map((p) => `<p lang="${answer.language}" dir="auto">${esc(p.text)}${p.sources.map(cite).join('')}</p>`).join('')}
    ${answer.advice ? `<p class="advice" lang="${answer.language}" dir="auto">${esc(answer.advice)}</p>` : ''}
    ${answer.doubts.length ? `<p class="doubt">The reviewer still had doubts: ${esc(answer.doubts.join(' '))}</p>` : ''}
    ${answer.written_by_ai && answer.sources.length ? '<h2>Sources</h2>' : ''}
    ${answer.sources.map((s, i) => card(s, i + 1, `s${id}-${i + 1}`, answer.written_by_ai)).join('')}
    ${answer.written_by_ai ? '<p class="note">The answer is written by AI. The sources are exact. Read them, and check important points with a scholar.</p>' : ''}`;
}

function card(source, number, id, showNumber) {
  const badge = showNumber ? `<span class="cite">${number}</span>` : '';
  const long = source.text.length > 700;
  const text = `<p lang="${source.text_language}" class="${long ? 'long' : ''}">${esc(source.text)}</p>${long ? '<button class="plain" data-more>Show all</button>' : ''}`;
  if (source.kind === 'quran') {
    return `<article class="card" id="${id}">
      <header>${badge}<b>${esc(source.label)}</b><a href="#/${source.surah}/${source.verse}">Open in reader</a></header>
      <p class="ar verse-text" lang="ar">${source.words.map(arabic).join(' ')}</p>
      ${text}</article>`;
  }
  return `<article class="card" id="${id}">
    <header>${badge}<b>${esc(source.label)}</b><span>${esc(source.book)}</span>${source.url ? `<a href="${esc(source.url)}" target="_blank" rel="noopener">sunnah.com</a>` : ''}</header>
    ${text}
    <details><summary>Arabic text</summary><p class="ar hadith-text" lang="ar">${esc(source.arabic)}</p></details></article>`;
}

/* ---------- Prophets page: exact texts only, no AI ---------- */

const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const fullName = (p) => (p.english ? `${p.name} (${p.english})` : p.name);

async function showProphets(id) {
  const page = $('#prophets');
  const here = location.hash;
  let data;
  try { data = await get(`/api/prophets${id ? `/${encodeURIComponent(id)}` : ''}`); } catch {
    page.innerHTML = '<p class="empty">This page could not be loaded. <a href="#/prophets">See all prophets</a></p>';
    return;
  }
  if (location.hash !== here) return; // moved on while loading
  document.title = `${id ? data.name : 'Prophets'} · Fahm`;
  page.innerHTML = id ? prophetHtml(data) : `
    <h1>Stories of the prophets</h1>
    <p class="note">The 25 prophets named in the Quran. Read where the Quran tells their stories, every verse that names them, and the hadiths of Bukhari and Muslim that speak of them. The verses and hadiths are exact texts, not AI answers.</p>
    <ul class="people">${data.map((p) => `<li><a href="#/prophets/${p.id}">
      <span class="ar" lang="ar">${esc(p.arabic)}</span>
      <span><b>${esc(fullName(p))}</b><small>Named in ${count(p.verses, 'verse')}${p.hadiths ? `, ${count(p.hadiths, 'hadith')}` : ''}</small></span>
    </a></li>`).join('')}</ul>`;
  scrollTo(0, 0);
  const first = $('.event', page);
  if (first) first.open = true;
}

const passageHtml = (p) => `<section class="passage" data-passage="${p.surah}/${p.first}/${p.last}">
  <header><b>${esc(p.label)}</b><a href="#/${p.surah}/${p.first}">Open in reader</a></header><div class="body"></div></section>`;

function prophetHtml(p) {
  const event = (title, passages) => `<details class="event">
    <summary><b>${esc(title)}</b><span>${passages.map((x) => esc(x.label)).join(' · ')}</span></summary>
    ${passages.map(passageHtml).join('')}</details>`;
  return `
    <a class="plain" href="#/prophets">All prophets</a>
    <div class="person"><h1>${esc(fullName(p))}</h1><span class="ar" lang="ar">${esc(p.arabic)}</span></div>
    <p class="note">Named in ${count(p.verses, 'verse')} of the Quran.</p>
    <h2>His story in the Quran</h2>
    <p class="note">Under each event you can see where the Quran tells it. Open one to read the verses.</p>
    ${p.events.map((e) => event(e.title, e.passages)).join('')}
    ${p.also_named.length ? `<h2>Other verses that name him</h2>
      <details class="event"><summary><b>${count(p.also_named.length, 'more passage')}</b><span>${p.also_named.map((x) => esc(x.label)).join(' · ')}</span></summary>
      ${p.also_named.map(passageHtml).join('')}</details>` : ''}
    <h2>In Bukhari and Muslim</h2>
    ${p.hadith_note ? `<p class="note">${esc(p.hadith_note)}</p>` : ''}
    ${p.hadiths ? `<div id="hadiths" data-prophet="${p.id}"></div><button class="primary" data-hadiths>Show ${count(p.hadiths, 'hadith')}</button>`
    : '<p>No hadith in these two books names him.</p>'}`;
}

/* Verses are fetched when an event is opened, because some stories are very long. */
async function openEvent(event) {
  const { lang } = settings;
  await Promise.all([...event.querySelectorAll('.passage')].map(async (section) => {
    const body = $('.body', section);
    if (body.innerHTML && body.dataset.lang === lang) return;
    body.dataset.lang = lang;
    try {
      const verses = await get(`/api/passages/${section.dataset.passage}?lang=${lang}`);
      if (body.dataset.lang !== lang) return; // the language changed meanwhile
      body.innerHTML = verses.map((v) => `<div class="told">
        <p class="ar verse-text" lang="ar">${v.words.map(arabic).join(' ')} <span class="end">﴿${arabicNumber(v.number)}﴾</span></p>
        <p lang="${lang}"><span class="no">${v.number}</span> ${esc(v.text)}</p></div>`).join('')
        + `<p class="note">Translation: ${esc(verses[0].credit)}</p>`;
    } catch {
      body.innerHTML = '<p class="note">These verses could not be loaded. Close and open the event to try again.</p>';
      body.dataset.lang = 'failed';
    }
  }));
}

async function moreHadiths(button) {
  const box = $('#hadiths');
  const start = box.children.length;
  button.disabled = true;
  try {
    const { total, hadiths } = await get(`/api/prophets/${box.dataset.prophet}/hadiths?start=${start}&lang=${settings.lang}`);
    box.insertAdjacentHTML('beforeend', hadiths.map((h, i) => card(h, start + i + 1, `h${start + i}`, false)).join(''));
    const left = total - box.children.length;
    button.textContent = `Show more (${left} left)`;
    if (!left) button.remove();
  } catch {
    button.textContent = 'Could not load. Try again';
  }
  button.disabled = false;
}

$('#prophets').addEventListener('toggle', (event) => {
  if (event.target.matches('.event') && event.target.open) openEvent(event.target);
}, true);

/* ---------- Adhkar page: a fixed collection, no AI ---------- */

const KINDS = { weak: 'Weak narration', personal: 'Personal dua' };

function duaHtml(dua, lang) {
  const link = dua.verse ? `<a href="#/${dua.verse}">Open in reader</a>`
    : dua.hadith ? `<a href="https://sunnah.com/${dua.hadith}" target="_blank" rel="noopener">sunnah.com</a>` : '';
  return `<article class="dua" tabindex="-1">
    <header><span class="star">${dua.number}</span><h3>${esc(dua.title)}</h3>${dua.times ? `<span class="times">${esc(dua.times)}</span>` : ''}</header>
    <p class="ar verse-text" lang="ar">${esc(dua.arabic)}</p>
    <p class="roman">${esc(dua.roman)}</p>
    <p lang="${lang}">${esc(dua[lang])}</p>
    <p class="note">${dua.kind ? `<b>${KINDS[dua.kind]}.</b> ` : ''}${esc(dua.source)} ${link}</p>
    ${dua.short_arabic ? `<p class="note">Short form</p><p class="ar verse-text" lang="ar">${esc(dua.short_arabic)}</p><p class="roman">${esc(dua.short_roman)}</p>` : ''}
    ${dua.note ? `<p class="note">${esc(dua.note)}</p>` : ''}</article>`;
}

/* The duas, or the steps of the namaz, as prayer beads on a string. The bead of the one on screen is lit,
   and a bead leads to its own. */
const beaded = () => [$('#adhkar'), $('#namaz')].find((page) => !page.hidden && $('.beads', page));

function beadsHtml(groups, label) {
  return `<nav class="beads" aria-label="${label}">
    <div class="string">${groups.map((g) => `<div class="strand"><small>${esc(g.title)}</small><div>${g.duas.map((d) =>
      `<button data-bead="${d.number}" aria-label="${d.number}. ${esc(d.title)}"><span>${d.number}</span></button>`).join('')}</div></div>`).join('')}</div>
    <p aria-hidden="true"></p></nav>`;
}

function nameBead(bead) {
  $('p', bead.closest('.beads')).textContent = bead.getAttribute('aria-label').replace(/^\d+\. /, '');
}

function followBeads() {
  const page = beaded();
  if (!page) return;
  const nav = $('.beads', page);
  const line = nav.getBoundingClientRect().bottom + 40;
  const duas = [...page.querySelectorAll('.dua')];
  const atEnd = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
  const at = atEnd ? duas.length - 1 : Math.max(0, duas.findLastIndex((dua) => dua.getBoundingClientRect().top <= line));
  const beads = [...nav.querySelectorAll('[data-bead]')];
  if (beads[at].hasAttribute('aria-current')) return;
  beads.forEach((bead, i) => {
    bead.classList.toggle('passed', i < at);
    bead.toggleAttribute('aria-current', i === at);
    duas[i].classList.toggle('current', i === at);
  });
  nameBead(beads[at]);
  const string = $('.string', page);
  const middle = (element) => { const box = element.getBoundingClientRect(); return box.left + box.width / 2; };
  string.scrollTo({ left: string.scrollLeft + middle(beads[at]) - middle(string) });
}

addEventListener('scroll', followBeads, { passive: true });
addEventListener('resize', followBeads);
for (const page of [$('#adhkar'), $('#namaz')]) page.addEventListener('click', (event) => {
  const bead = event.target.closest('[data-bead]');
  if (!bead) return;
  const dua = page.querySelectorAll('.dua')[bead.dataset.bead - 1];
  dua.focus({ preventScroll: true });
  dua.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
});
// Pointing at a bead shows its name before you go there.
for (const type of ['mouseover', 'focusin', 'mouseout', 'focusout']) {
  $('.layout').addEventListener(type, (event) => {
    if (!event.target.closest('[data-bead]')) return;
    const leaving = type === 'mouseout' || type === 'focusout';
    nameBead(leaving ? $('[aria-current]', event.target.closest('.beads')) : event.target.closest('[data-bead]'));
  });
}

async function showAdhkar() {
  const page = $('#adhkar');
  document.title = 'Adhkar · Fahm';
  let groups;
  try { groups = await get('/api/adhkar'); } catch {
    page.innerHTML = '<p class="empty">This page could not be loaded. Check your connection, then reload.</p>';
    return;
  }
  const { lang } = settings;
  page.innerHTML = `
    <h1>Adhkar</h1>
    <p class="note">Duas and azkar in Arabic and Roman letters, with their meaning in English, Urdu or Hindi. You can learn any of them word by word on the <a href="#/learn">Learn page</a>.</p>
    ${beadsHtml(groups, 'Jump to a dua')}
    ${groups.map((g) => `<h2>${esc(g.title)}</h2>${g.duas.map((d) => duaHtml(d, lang)).join('')}`).join('')}
    <h2>About the sources</h2>
    <ul class="about-sources">
      <li>Sources with a link were compared with the Quran text, Bukhari or Muslim. The others have not been checked against the hadith collections, so confirm them with a scholar or on sunnah.com before sharing.</li>
      <li>A personal dua has no known hadith source. Do not attribute it to the Prophet ﷺ.</li>
      <li>Do not present a weak narration as an authentic saying of the Prophet ﷺ.</li>
    </ul>`;
  followBeads();
}

/* ---------- Learn page ---------- */

const tutor = createTutor({ page: $('#learn'), get, esc, arabic, settings });

/* ---------- Signs guide ---------- */

async function showSigns() {
  const dialog = $('#signs');
  if (!dialog.innerHTML || dialog.dataset.lang !== settings.lang) {
    dialog.dataset.lang = settings.lang;
    const s = await get('/api/signs');
    const families = { stretch: 'Stretch', nasal: 'Hum', bounce: 'Bounce', silent: 'Silent or merged' };
    dialog.innerHTML = `
      <header><h2>Signs guide</h2><button class="plain" data-close-signs>Close</button></header>
      <section><h3>Where to stop</h3>${rows(s.stops, onCarrier, stopSign)}</section>
      <section><h3>Vowels</h3>${rows(s.vowels, onCarrier, named)}</section>
      <section><h3>Tajweed colours</h3>${Object.entries(families).map(([family, label]) => `
        <p class="key ${family}"><strong>${label}</strong></p>
        ${rows(s.tajweed.filter((t) => t.family === family), () => `<span class="key ${family}">●</span>`, named)}`).join('')}</section>
      <section><h3>Other marks</h3>${rows([...s.marks, ...s.places], (m) => (/\p{M}/u.test(m.char) ? onCarrier(m) : esc(m.char)), named)}</section>
      <section><h3>Letters</h3>${rows(s.letters, (l) => esc(l.char), named)}</section>
      ${canListen ? `<section class="about"><h3 lang="${settings.lang}">${esc(aboutTitle(settings.lang))}</h3>${aboutHtml(settings.lang)}</section>` : ''}`;
  }
  dialog.showModal();
}

/* ---------- Audio ---------- */

function play(number, keepGoing = false) {
  const verse = current.verses[number - 1];
  if (!verse) return stop();
  stop();
  playing = { verse, keepGoing };
  audio.src = verse.audio;
  audio.play().catch((error) => {
    if (error.name !== 'AbortError') { stop(); $(`[data-play="${number}"]`).textContent = 'Audio unavailable'; }
  });
  $(`[data-play="${number}"]`).textContent = 'Stop';
  $('#player').hidden = false;
  $('#player b').textContent = `${current.id}:${number}`;
  $('[data-player=previous]').disabled = number === 1;
  $('[data-player=next]').disabled = number === current.verses.length;
  if (keepGoing) {
    $('[data-play-surah]').textContent = 'Stop listening';
    $(`#v${number}`).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  requestAnimationFrame(highlight);
}

/* One word, or a name of several words, one after the other. */
function say(button, sounds) {
  stop();
  [audio.src, ...waiting] = sounds;
  audio.play().catch((error) => { if (error.name !== 'AbortError') { waiting = []; button.textContent = 'Audio unavailable'; } });
}

function stop() {
  audio.pause();
  waiting = [];
  if (!playing) return;
  $(`[data-play="${playing.verse.number}"]`).textContent = 'Listen';
  $('[data-play-surah]').textContent = 'Listen to surah';
  $('#player').hidden = true;
  document.querySelectorAll('.w.playing').forEach((el) => el.classList.remove('playing'));
  playing = null;
}

/* Another verse, still going on to the end of the surah if that was asked. */
function jump(number) {
  play(number, playing.keepGoing);
  $(`#v${number}`).scrollIntoView({ block: 'center', behavior: 'smooth' });
}

const player = {
  previous: () => jump(playing.verse.number - 1),
  next: () => jump(playing.verse.number + 1),
  // At the start of a verse, back means the verse before it.
  back: () => {
    if (audio.currentTime < 1.5 && playing.verse.number > 1) player.previous();
    else audio.currentTime = Math.max(0, audio.currentTime - BACK);
  },
  pause: () => { if (audio.paused) audio.play().catch(() => stop()); else audio.pause(); },
  stop,
};

function showPaused() {
  const button = $('[data-player=pause]');
  if (button) button.textContent = audio.paused ? 'Continue' : 'Pause';
}
audio.addEventListener('play', showPaused);
audio.addEventListener('pause', showPaused);

function highlight() {
  if (!playing) return;
  const now = audio.currentTime * 1000;
  const segment = playing.verse.segments.findLast(([, start]) => start <= now);
  for (const el of document.querySelectorAll(`#v${playing.verse.number} .w`)) {
    el.classList.toggle('playing', +el.dataset.position === segment?.[0]);
  }
  requestAnimationFrame(highlight);
}

audio.addEventListener('ended', () => {
  if (waiting.length) { audio.src = waiting.shift(); audio.play().catch(() => { waiting = []; }); return; }
  if (!playing) return;
  const { verse, keepGoing } = playing;
  if (keepGoing && verse.number < current.verses.length) play(verse.number + 1, true);
  else stop();
});

/* ---------- Events ---------- */

document.addEventListener('click', (event) => {
  const cited = event.target.closest('[data-source]');
  if (cited) {
    event.preventDefault();
    const source = document.getElementById(cited.dataset.source);
    document.querySelectorAll('.card.lit').forEach((el) => el.classList.remove('lit'));
    source.classList.add('lit');
    source.scrollIntoView({ block: 'nearest' });
    return;
  }
  const el = event.target.closest('button');
  if (!el) return;
  const { word, play: verse, say: sounds, explain } = el.dataset;
  if (word) showWord(+word);
  else if (explain) explainWord(+explain);
  else if (verse) playing?.verse.number === +verse ? stop() : play(+verse, playing?.keepGoing);
  else if (el.dataset.player) { if (playing) player[el.dataset.player](); }
  else if ('playSurah' in el.dataset) playing?.keepGoing ? stop() : play(1, true);
  else if (sounds) { if ($('#nasheed iframe')) $('#nasheed').innerHTML = nasheedButton; say(el, sounds.split(' ')); }
  else if ('nasheed' in el.dataset) { stop(); $('#nasheed').innerHTML = nasheedHtml; }
  else if (el.dataset.ask) askQuestion(el.dataset.ask);
  else if ('more' in el.dataset) { el.previousElementSibling.classList.remove('long'); el.remove(); }
  else if ('hadiths' in el.dataset) moreHadiths(el);
  else if ('close' in el.dataset) closePanel();
  else if (el.dataset.openRecite) openRecite(+el.dataset.openRecite);
  else if ('closeSigns' in el.dataset) $('#signs').close();
});
$('#mode').addEventListener('click', (event) => {
  if (event.target.dataset.value) { settings.mode = event.target.dataset.value; applySettings(); }
});
$('#colours').addEventListener('change', (event) => { settings.colours = event.target.checked; applySettings(); });
$('#lang').addEventListener('change', async (event) => {
  settings.lang = event.target.value;
  applySettings();
  stop();
  if (document.body.classList.contains('learning')) return tutor.changeLanguage();
  if (document.body.classList.contains('prophets')) {
    const box = $('#hadiths');
    document.querySelectorAll('.event[open]').forEach(openEvent);
    if (box?.children.length) { // hadiths have an Urdu text too
      const button = $('[data-hadiths]') ?? box.insertAdjacentElement('afterend', Object.assign(document.createElement('button'), { className: 'primary' }));
      button.dataset.hadiths = '';
      box.innerHTML = '';
      moreHadiths(button);
    }
    return;
  }
  const selected = $('.w[aria-pressed=true]')?.dataset.word;
  await route();
  if (selected) showWord(+selected);
});
$('#search').addEventListener('input', renderSurahs);
$('#search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('#surah-list a')?.click();
});
$('#open-signs').addEventListener('click', showSigns);
$('#signs').addEventListener('click', (event) => { if (event.target.id === 'signs') event.target.close(); });
$('#ask-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (asking) return;
  askQuestion($('#question').value);
  $('#question').value = '';
});
$('#question').addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('#ask-form').requestSubmit(); }
});
addEventListener('hashchange', route);

applySettings();
emptyPanel();
newChat();
try {
  [surahs, { available: canListen }] = await Promise.all([get('/api/surahs'), get('/api/recite')]);
  renderSurahs();
  await route();
} catch {
  $('#reader').innerHTML = '<p class="empty">The app could not start. Check your connection or start the server, then reload this page.</p>';
}
