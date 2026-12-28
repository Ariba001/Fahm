const $ = (selector, root = document) => root.querySelector(selector);
const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => escapes[c]);

const settings = { mode: 'words', colours: true, lang: 'en', ...load() };
const audio = new Audio();
let surahs = [];
let current = { id: null, lang: null, verses: [] };
let playing = null; // { verse, keepGoing }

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

/* ---------- Surah list ---------- */

function renderSurahs() {
  const query = $('#search').value.trim().toLowerCase();
  const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const reference = query.match(/^(\d+)\s*:\s*(\d+)$/);
  const found = surahs.filter((s) => reference
    ? s.id === +reference[1]
    : !query || String(s.id) === query || s.arabic.includes(query)
      || (plain(query) && plain(s.name + s.meaning).includes(plain(query))));
  $('#surah-list').innerHTML = found.map((s) => `
    <li><a href="#/${s.id}${reference ? `/${+reference[2]}` : ''}" ${s.id === current.id ? 'aria-current="page"' : ''}>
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
          <button class="plain" data-play="${v.number}">Listen</button></div>
        <div class="words">${words(v)}<span class="end" lang="ar">﴿${arabicNumber(v.number)}﴾</span></div>
        <p class="meaning" lang="${lang}">${esc(v.translation)}</p>
      </article>`).join('')}
    <p class="source">Arabic text: <a href="https://tanzil.net">Tanzil Project</a>.
      Translation: ${esc(data.source)}, via Quran.com. Recitation: Mishary Alafasy.
      Grammar: <a href="https://corpus.quran.com">Quranic Arabic Corpus</a>.</p>`;
}

async function route() {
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
      $('#reader').innerHTML = '<p class="empty">This surah could not be loaded. Check that the server is running, then reload.</p>';
      return;
    }
    if (location.hash.split('/')[1] !== id && location.hash) return; // moved on while loading
    current = { id: surah.id, lang, verses: data.verses };
    document.title = `${surah.name} · Quran Tutor`;
    renderSurah(surah, data);
    renderSurahs();
    $('#surah-list [aria-current]')?.scrollIntoView({ block: 'nearest' });
    scrollTo(0, 0);
  }
  $('#surahs').classList.remove('open');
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
    const response = await fetch(`/api/words/${id}/explain?lang=${lang}`, { method: 'POST' });
    if (!response.ok) throw new Error(response.status);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    let finished = false;
    while (true) {
      const { value, done: ended } = await reader.read();
      if (ended) break;
      buffer += value;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const line of lines) {
        const event = JSON.parse(line);
        if (!isCurrent()) return;
        if (event.step) { done.add(event.step); progress(); }
        if (event.error) { fail(event.error); return; }
        if (event.result) { box.innerHTML = studyHtml(event.result, lang); finished = true; }
      }
    }
    if (!finished) throw new Error('stream ended early');
  } catch {
    fail('The explanation could not be loaded. Check that the server is running.');
  }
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

/* ---------- Signs guide ---------- */

async function showSigns() {
  const dialog = $('#signs');
  if (!dialog.innerHTML) {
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
      <section><h3>Letters</h3>${rows(s.letters, (l) => esc(l.char), named)}</section>`;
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
  if (keepGoing) {
    $('[data-play-surah]').textContent = 'Stop listening';
    $(`#v${number}`).scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  requestAnimationFrame(highlight);
}

function stop() {
  audio.pause();
  if (!playing) return;
  $(`[data-play="${playing.verse.number}"]`).textContent = 'Listen';
  $('[data-play-surah]').textContent = 'Listen to surah';
  document.querySelectorAll('.w.playing').forEach((el) => el.classList.remove('playing'));
  playing = null;
}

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
  if (!playing) return;
  const { verse, keepGoing } = playing;
  if (keepGoing && verse.number < current.verses.length) play(verse.number + 1, true);
  else stop();
});

/* ---------- Events ---------- */

document.addEventListener('click', (event) => {
  const el = event.target.closest('button');
  if (!el) return;
  const { word, play: verse, say, explain } = el.dataset;
  if (word) showWord(+word);
  else if (explain) explainWord(+explain);
  else if (verse) playing?.verse.number === +verse ? stop() : play(+verse);
  else if ('playSurah' in el.dataset) playing?.keepGoing ? stop() : play(1, true);
  else if (say) { stop(); audio.src = say; audio.play().catch(() => { el.textContent = 'Audio unavailable'; }); }
  else if ('close' in el.dataset) closePanel();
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
  const selected = $('.w[aria-pressed=true]')?.dataset.word;
  await route();
  if (selected) showWord(+selected);
});
$('#search').addEventListener('input', renderSurahs);
$('#search').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('#surah-list a')?.click();
});
$('#open-surahs').addEventListener('click', () => $('#surahs').classList.toggle('open'));
$('#open-signs').addEventListener('click', showSigns);
$('#signs').addEventListener('click', (event) => { if (event.target.id === 'signs') event.target.close(); });
addEventListener('hashchange', route);

applySettings();
emptyPanel();
try {
  surahs = await get('/api/surahs');
  renderSurahs();
  await route();
} catch {
  $('#reader').innerHTML = '<p class="empty">The server is not responding. Start it, then reload this page.</p>';
}
