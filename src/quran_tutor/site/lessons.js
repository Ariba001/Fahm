/* lessons.py and tutor.py for the browser. Progress stays in this browser, in localStorage.
   A word is its number, surah * 1000000 + verse * 1000 + position. A verse is "surah:verse", and a dua is "0:id". */

import { createScheduler } from './fsrs.js';

const STORE = 'fahm-progress';
const OPTIONS = 4;
const MAX_REVIEWS = 15;
const TOO_MANY_DUE = 20;
const MAX_VERSES = 3;
const DUA_REVIEWS = 5;
const PART = 12; // a verse with more new words than this is learned in parts
const PACES = [3, 8];
const PASS = 0.6;
const MAX_TRIES = 3;
const LETTERS = [...'بتثجحخدذرزسشصضطظعغفقكلمنهوي'];
const CHOICE = ['meaning', 'recall', 'gap'];

const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const pick = (items) => items[Math.floor(Math.random() * items.length)];
const groupBy = (items, key) => {
  const groups = new Map();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
};
const unique = (items) => [...new Set(items)];
export const refOf = (id) => [Math.floor(id / 1e6), Math.floor(id / 1000) % 1000, id % 1000];
export const verseOf = (id) => refOf(id).slice(0, 2).join(':');

export function shuffle(items) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

const empty = () => ({ version: 1, memory: {}, studied: {}, days: [], answers: {}, mixed: {}, learner: null, skipped: [], lesson: null, path: { kind: 'course' }, juz: [], lessons: {} });

/* `live` gives what only the content service has:
   word(id, lang) -> { parts, say, audio, meaning } and verse("s:v", lang) -> { audio, translation, credit }. `loadJuz(n)` gives the words of a juz. */
export function createTutor({ course, duas, loadJuz, letterNames, surahName, live, storage, clock = () => Date.now() }) {
  const review = createScheduler(course.fsrs.parameters, course.fsrs.retention);
  const words = new Map(); // id -> { id, key, root, same, meaning }
  const verses = new Map(); // "s:v" -> [word]
  const uses = new Map();
  const byKey = new Map();
  /* Adds words, and gives the verses they are in. A verse that is already there stays as it is. */
  function add(data) {
    const found = groupBy(data.words, ([id]) => verseOf(id));
    for (const [key, , count] of data.keys) uses.set(key, count);
    for (const [verse, list] of found) {
      if (verses.has(verse)) continue;
      verses.set(verse, list.map(([id, key, same, meaning]) => ({ id, key: data.keys[key][0], rooted: data.keys[key][1], same: new Set(same), meaning })));
      for (const word of verses.get(verse)) {
        words.set(word.id, word);
        if (!byKey.has(word.key)) byKey.set(word.key, []);
        byKey.get(word.key).push(word);
      }
    }
    return [...found.keys()];
  }
  const courseVerses = add(course);
  const pool = [...words.values()]; // the wrong options come from the course
  const courseKeys = [...byKey.keys()];
  add(duas);
  const titles = new Map(duas.duas.map((d) => [`0:${d.id}`, d.title]));
  const juzVerses = new Map();
  const isDua = (verse) => verse.startsWith('0:');
  function juzOf(verse) {
    const [surah, number] = verse.split(':').map(Number);
    return course.juz.filter(([s, v]) => s < surah || (s === surah && v <= number)).length;
  }
  const places = (key, among) => (byKey.get(key) ?? []).map((w) => w.id).filter((id) => !among || among.has(verseOf(id)));
  const label = (verse) => titles.get(verse) ?? `${surahName(+verse.split(':')[0])} ${verse}`;

  /* ---------- Saved progress ---------- */

  let state;
  // Read again each time, because another tab may have changed it.
  const load = () => {
    state = { ...empty(), ...JSON.parse(storage.getItem(STORE) ?? '{}') };
    if (state.path.kind === 'dua' && !titles.has(`0:${state.path.number}`)) state.path = empty().path;
  };
  /* The words of every juz this learner has opened are needed for reviews, in whatever path they are now. */
  async function ready() {
    load();
    await Promise.all(state.juz.filter((n) => !juzVerses.has(n)).map(async (n) => { juzVerses.set(n, add(await loadJuz(n))); }));
    load(); // another tab may have saved while the juz was loading
  }
  const save = () => storage.setItem(STORE, JSON.stringify(state));
  const dayOf = (time) => {
    const d = new Date(time);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  };
  const today = () => dayOf(clock());

  function remember(key, right) {
    const old = state.memory[key];
    const card = review(old?.card ?? null, right, clock());
    state.memory[key] = {
      card, due: dayOf(card.due), known: right, right: (old?.right ?? 0) + right, wrong: (old?.wrong ?? 0) + !right,
    };
  }

  /* Words this learner has confused with a word, in either direction. */
  const mixedUp = (key) => new Set(Object.keys(state.mixed).map((pair) => pair.split('|')).filter((p) => p.includes(key)).flat().filter((k) => k !== key));
  const dueWords = () => Object.entries(state.memory).filter(([key, m]) => m.due <= today() && byKey.has(key))
    .sort(([a, x], [b, y]) => (x.due < y.due ? -1 : x.due > y.due ? 1 : a < b ? -1 : 1));

  /* Other meanings of a known word, in verses already passed. */
  const unasked = () => unique(Object.entries(state.studied).filter(([, s]) => s.passed).flatMap(([v]) => (verses.get(v) ?? []).map((w) => w.key)))
    .filter((key) => key.includes('#') && !state.memory[key]);

  /* The course, a juz or a dua. What the learner knows is shared by all, and each keeps its own unfinished lesson. */
  const slot = ({ kind, number } = state.path) => (kind === 'course' ? null : `${kind}:${number}`);
  const openLesson = () => (slot() ? state.lessons[slot()] ?? null : state.lesson);
  function keepLesson(lesson) {
    if (!slot()) state.lesson = lesson;
    else if (lesson) state.lessons[slot()] = lesson;
    else delete state.lessons[slot()];
  }
  const pathVerses = () => ({ course: () => courseVerses, juz: () => juzVerses.get(state.path.number), dua: () => [`0:${state.path.number}`] })[state.path.kind]();

  const waiting = () => {
    const left = pathVerses().filter((v) => !state.studied[v]?.passed || state.path.again);
    const later = new Set(state.skipped);
    return [...left.filter((v) => !later.has(v)), ...left.filter((v) => later.has(v))];
  };

  /* ---------- Questions ---------- */

  const tooClose = (a, b) => [...a.same].some((group) => b.same.has(group));

  function choices(id, mixed = new Set()) {
    const word = words.get(id);
    const picked = [word];
    const score = (w) => (mixed.has(w.key) ? 0 : 2) + (w.rooted === word.rooted ? 0 : 1);
    for (const other of shuffle(pool).sort((a, b) => score(a) - score(b))) {
      if (picked.length === OPTIONS) break;
      if (!picked.some((p) => tooClose(other, p))) picked.push(other);
    }
    return shuffle(picked).map((w) => w.id);
  }

  const askWord = (kind, id, verse = null) => {
    const { key } = words.get(id);
    return { kind, id, key, options: choices(id, mixedUp(key)), verse };
  };

  function askOrder(verse) {
    const right = verses.get(verse).map((w) => w.id % 1000);
    let options = right;
    while (options.every((p, i) => p === right[i])) options = shuffle(right);
    return { kind: 'order', verse, options };
  }

  function verseSteps(verse, known) {
    const all = verses.get(verse);
    const first = [...groupBy(all, (w) => w.key).values()].map((group) => group[0]);
    const unknown = first.filter((w) => !known.has(w.key));
    const fresh = unknown.slice(0, PART);
    const part = unknown.length > PART; // only the last part ends with the tarjuma
    const quiz = fresh.length ? fresh : shuffle(first).slice(0, PART); // seen before but not understood: taught again
    const steps = [{ kind: 'listen', verse }, { kind: 'words', verse, ids: fresh.map((w) => w.id), ...(part && { until: fresh.at(-1).id % 1000 }) }];
    steps.push(...shuffle(quiz).map((w) => askWord('meaning', w.id, verse)));
    if (part) return steps;
    const rooted = quiz.filter((w) => w.rooted);
    const gaps = rooted.length ? rooted : first.filter((w) => w.rooted);
    if (gaps.length) steps.push(askWord('gap', pick(gaps).id, verse));
    if (all.length >= course.order[0] && all.length <= course.order[1]) steps.push(askOrder(verse));
    return [...steps, { kind: 'tarjuma', verse }];
  }

  function isRight(step, answer) {
    if (CHOICE.includes(step.kind)) return Number.isInteger(answer) && step.options[answer] === step.id;
    if (step.kind !== 'order') return null;
    const verse = verses.get(step.verse);
    if (!Array.isArray(answer) || answer.length !== verse.length || new Set(answer).size !== verse.length) return false;
    // Words with the same meaning may be swapped.
    return answer.every((p, i) => verse[p - 1]?.meaning === verse[i].meaning);
  }

  /* ---------- The lesson ---------- */

  function plan() {
    const due = dueWords();
    const seen = new Set(Object.keys(state.studied));
    const known = new Set(Object.keys(state.memory));
    const dua = state.path.kind === 'dua'; // someone who picked a dua wants to reach it soon
    const reviews = dua ? DUA_REVIEWS : MAX_REVIEWS;
    const steps = due.slice(0, reviews).map(([key, m]) => {
      const met = places(key, seen);
      return askWord(m.known && m.right % 2 ? 'recall' : 'meaning', pick(met.length ? met : places(key)));
    });
    for (const key of unasked().slice(0, reviews - steps.length)) {
      steps.push(askWord('meaning', pick(places(key, seen))));
      known.add(key);
    }
    const pace = state.learner?.pace ?? PACES[0];
    let fresh = 0;
    let count = 0;
    for (const verse of waiting()) {
      if ((due.length > TOO_MANY_DUE && !dua) || count === MAX_VERSES || (count && fresh >= pace)) break;
      const taught = verseSteps(verse, known);
      steps.push(...taught);
      for (const id of taught[1].ids) known.add(words.get(id).key);
      fresh += taught[1].ids.length;
      count += 1;
    }
    return { id: crypto.randomUUID(), steps, at: 0, results: [], skipped: [], undo: [] };
  }

  function grade(lesson, answer) {
    const step = lesson.steps[lesson.at];
    const right = isRight(step, answer);
    const tries = step.tries ?? 1;
    const before = { steps: lesson.steps.length, results: lesson.results.length }; // what stepBack needs
    if (right !== null) {
      before.day = today();
      before.newDay = !state.days.includes(before.day);
      if (!state.days.includes(today())) state.days.push(today());
      state.answers[today()] = (state.answers[today()] ?? 0) + 1;
      if (step.key && !right && words.has(step.options[answer])) {
        const pair = `${step.key}|${words.get(step.options[answer]).key}`;
        state.mixed[pair] = (state.mixed[pair] ?? 0) + 1;
        before.pair = pair;
      }
      if (tries === 1) { // only the first answer counts
        if (step.key && step.kind !== 'gap') {
          before.key = step.key;
          before.memory = state.memory[step.key] ?? null;
          remember(step.key, right);
        }
        lesson.results.push({ verse: step.verse, key: step.key ?? null, right });
      }
    }
    if ((right === false || (step.kind === 'tarjuma' && answer !== true)) && tries < MAX_TRIES) {
      const again = { ...step, again: true, tries: tries + 1 };
      if (step.id) again.options = shuffle(step.options); // so that the place cannot be remembered
      lesson.steps.push(again);
    }
    lesson.at += 1;
    lesson.undo = [...(lesson.undo ?? []), before];
  }

  /* The last step is asked again, as if it had never been answered or skipped. */
  function stepBack(lesson) {
    const before = lesson.undo?.pop();
    if (!before) return;
    lesson.at -= 1;
    lesson.steps = before.all ?? lesson.steps.slice(0, before.steps);
    lesson.results = lesson.results.slice(0, before.results);
    if (before.all) lesson.skipped.pop();
    if (before.pair && !(state.mixed[before.pair] -= 1)) delete state.mixed[before.pair];
    if (before.key && before.memory) state.memory[before.key] = before.memory;
    else if (before.key) delete state.memory[before.key];
    if (before.day) state.answers[before.day] -= 1;
    if (before.newDay) {
      state.days = state.days.filter((day) => day !== before.day);
      delete state.answers[before.day];
    }
  }

  /* No score, and nothing is remembered. */
  function skipStep(lesson, what) {
    const step = lesson.steps[lesson.at];
    const before = { steps: lesson.steps.length, results: lesson.results.length };
    lesson.undo = [...(lesson.undo ?? []), before];
    lesson.at += 1;
    if (what !== 'verse' || !step.verse) return;
    before.all = lesson.steps;
    lesson.skipped.push(step.verse);
    lesson.steps = [...lesson.steps.slice(0, lesson.at), ...lesson.steps.slice(lesson.at).filter((s) => s.verse !== step.verse)];
  }

  function finish({ steps, results, skipped }) {
    const passed = {};
    const ended = new Set(steps.filter((s) => s.kind === 'tarjuma').map((s) => s.verse));
    const started = []; // more of it next time
    for (const verse of unique(steps.map((s) => s.verse).filter(Boolean))) {
      if (skipped.includes(verse)) continue;
      if (!ended.has(verse)) { started.push(verse); continue; }
      const marks = results.filter((r) => r.verse === verse).map((r) => +r.right);
      passed[verse] = marks.length > 0 && sum(marks) / marks.length >= PASS;
      state.studied[verse] = { day: today(), passed: passed[verse] || Boolean(state.studied[verse]?.passed) }; // studying it again cannot undo it
    }
    state.skipped = unique([...state.skipped, ...skipped]).filter((v) => !passed[v] && !isDua(v));
    const right = results.filter((r) => r.right).length;
    const score = right / results.length;
    if ((Object.keys(passed).length || started.length) && results.length) { // go faster or slower next time
      const pace = (state.learner?.pace ?? PACES[0]) + (score >= 0.9) - (score < 0.7);
      state.learner = { ...state.learner, pace: Math.min(Math.max(pace, PACES[0]), PACES[1]) };
    }
    keepLesson(null);
    if (state.path.kind === 'dua' && passed[`0:${state.path.number}`]) { // offer the next one that is not learned
      const ids = duas.duas.map((d) => d.id);
      const at = ids.indexOf(state.path.number);
      const next = [...ids.slice(at + 1), ...ids.slice(0, at)].find((id) => !state.studied[`0:${id}`]?.passed);
      state.path = { kind: 'dua', number: next ?? state.path.number };
    }
    return {
      asked: results.length,
      right,
      passed: Object.keys(passed).filter((v) => passed[v]).map(label),
      repeat: Object.keys(passed).filter((v) => !passed[v]).map(label),
      skipped: skipped.map(label),
      started: started.map(label),
      missed: unique(results.filter((r) => r.key && !r.right).map((r) => r.key)),
    };
  }

  /* ---------- What the learner sees ---------- */

  const showWord = async (id, lang) => ({ ...(await live.word(id, lang)), uses: uses.get(words.get(id).key) });
  const showKey = (key, lang) => showWord(places(key)[0], lang);
  const all = (items, work) => Promise.all(items.map(work));

  async function showVerse(verse, lang) {
    const [surah, number] = verse.split(':').map(Number);
    return {
      surah, number, label: label(verse), ...(await live.verse(verse, lang)),
      words: await all(verses.get(verse), async (w) => ({ position: w.id % 1000, ...(await showWord(w.id, lang)) })),
    };
  }

  async function show(step, lang) {
    const { kind } = step;
    const shown = { kind, again: step.again ?? false };
    if (step.verse && !['meaning', 'recall'].includes(kind)) shown.verse = await showVerse(step.verse, lang);
    else if (step.verse) shown.of_verse = true; // so that the verse can be skipped
    if (kind === 'words') shown.words = shown.verse.words.slice(0, step.until).map((w, i) => ({ ...w, seen: !step.ids.includes(verses.get(step.verse)[i].id) }));
    if (CHOICE.includes(kind)) {
      const options = await all(step.options, (id) => showWord(id, lang));
      const word = options[step.options.indexOf(step.id)];
      shown.from = label(verseOf(step.id));
      // The question must not carry its own answer.
      if (kind === 'meaning') shown.word = { parts: word.parts, say: word.say, audio: word.audio };
      if (kind === 'recall') shown.meaning = word.meaning;
      shown.options = options.map((w) => (kind === 'meaning' ? w.meaning : w.parts));
      if (kind === 'gap') {
        shown.gap = step.id % 1000;
        shown.verse.words[shown.gap - 1] = { position: shown.gap };
      }
    }
    if (kind === 'order') {
      shown.options = step.options.map((p) => ({ position: p, meaning: shown.verse.words[p - 1].meaning }));
      for (const word of shown.verse.words) delete word.meaning;
      delete shown.verse.translation;
    }
    return shown;
  }

  async function explain(step, answer, lang) {
    const right = isRight(step, answer);
    if (right === null) return null;
    if (step.kind === 'order') return { right, verse: await showVerse(step.verse, lang) };
    const feedback = { right, word: await showWord(step.id, lang) };
    if (!right && words.has(step.options[answer])) feedback.chosen = await showWord(step.options[answer], lang);
    return feedback;
  }

  async function view(lesson, lang) {
    if (lesson.at < lesson.steps.length) {
      return { lesson: lesson.id, number: lesson.at, total: lesson.steps.length, back: Boolean(lesson.undo?.length), step: await show(lesson.steps[lesson.at], lang) };
    }
    const done = finish(lesson);
    save();
    return { lesson: lesson.id, done: { ...done, missed: await all(done.missed, (key) => showKey(key, lang)) } };
  }

  /* ---------- Used by the page ---------- */

  async function start(lang) {
    await ready();
    // A saved lesson can point to words that a newer course no longer has.
    const fits = openLesson()?.steps.every((s) => (!s.verse || verses.has(s.verse)) && (!s.id || s.options.every((id) => words.has(id))));
    if (!fits) keepLesson(plan());
    save();
    return view(openLesson(), lang);
  }

  async function answer({ lesson: id, number, answer: value = null, skip }, lang) {
    await ready();
    // A double click or a second tab must not answer the next question.
    const lesson = openLesson();
    if (lesson?.id !== id || lesson.at !== number) throw Object.assign(new Error('moved'), { status: 409 });
    // Load what will be shown before saving, so a lost connection does not lose the answer's feedback.
    const feedback = skip ? null : await explain(lesson.steps[number], value, lang);
    if (skip === 'back') stepBack(lesson);
    else if (skip === 'finish') lesson.steps = lesson.steps.slice(0, lesson.at); // what was answered still counts
    else if (skip) skipStep(lesson, skip);
    else grade(lesson, value);
    save();
    return { feedback, ...(await view(lesson, lang)) };
  }

  async function levelCheck(lang) {
    load();
    const { letter, read, word } = course.check;
    const rooted = courseKeys.map((key) => byKey.get(key)[0]).filter((w) => w.rooted);
    const letters = shuffle(LETTERS).slice(0, letter).map((char) => ({
      kind: 'letter', id: char, letter: char,
      options: shuffle([char, ...shuffle(LETTERS.filter((c) => c !== char)).slice(0, OPTIONS - 1)]).map((c) => ({ id: c, text: letterNames[c] })),
    }));
    // The same few words are the options of every reading question, so there is less to load.
    const pool = await all(shuffle(rooted).slice(0, read + OPTIONS * 2), async (o) => ({ key: o.key, ...(await live.word(o.id, lang)) }));
    const reading = pool.slice(0, read).map((w) => {
      const shown = [w, ...shuffle(pool.filter((o) => o !== w))];
      const options = [...new Map(shown.map((o) => [o.say, o]).reverse()).values()].reverse().slice(0, OPTIONS);
      return { kind: 'read', id: w.key, parts: w.parts, options: shuffle(options).map((o) => ({ id: o.key, text: o.say })) };
    });
    const common = rooted.sort((a, b) => uses.get(b.key) - uses.get(a.key)).slice(0, word * 3);
    const meanings = await all(shuffle(common).slice(0, word), async (w) => ({
      kind: 'word', id: w.key, parts: (await live.word(w.id, lang)).parts,
      options: await all(choices(w.id), async (id) => ({ id: words.get(id).key, text: (await live.word(id, lang)).meaning })),
    }));
    return [...letters, ...reading, ...meanings];
  }

  /* Set the pace from the level check. Words answered correctly start as known. */
  function place(answers) {
    load();
    const share = (...kinds) => {
      const asked = answers.filter((a) => kinds.includes(a.kind));
      return asked.filter((a) => a.id === a.chosen).length / Math.max(1, asked.length);
    };
    for (const a of answers) if (a.kind === 'word' && a.id === a.chosen && byKey.has(a.id)) remember(a.id, true);
    const reads = share('letter', 'read') >= 0.6;
    state.learner = { pace: !reads ? 3 : share('word') >= 0.75 ? 7 : 5, reads };
    keepLesson(null); // the next lesson has the new pace
    save();
  }

  async function choose({ kind, number }) {
    const known = { course: () => true, juz: () => Boolean(course.juz[number - 1]), dua: () => titles.has(`0:${number}`) };
    if (!known[kind]?.()) throw Object.assign(new Error('no such juz or dua'), { status: 404 });
    if (kind === 'juz' && !juzVerses.has(number)) juzVerses.set(number, add(await loadJuz(number)));
    load();
    if (kind === 'juz') state.juz = unique([...state.juz, number]);
    state.path = kind === 'course' ? { kind } : { kind, number };
    if (kind === 'dua') state.path.again = Boolean(state.studied[`0:${number}`]?.passed); // to study it once more
    save();
  }

  function unskip(verse) {
    load();
    state.skipped = state.skipped.filter((v) => v !== verse);
    save();
  }

  async function progress(lang) {
    await ready();
    const memory = Object.entries(state.memory).filter(([key]) => byKey.has(key));
    const known = memory.filter(([, m]) => m.known);
    const weak = memory.filter(([, m]) => !m.known || m.wrong > m.right).sort(([, a], [, b]) => b.wrong - a.wrong).slice(0, 8);
    const pairs = Object.entries(state.mixed).sort(([, a], [, b]) => b - a).map(([pair]) => pair.split('|')).filter((p) => p.every((k) => byKey.has(k))).slice(0, 4);
    const passed = (list) => list.filter((v) => state.studied[v]?.passed).length;
    const group = (id, list) => ({ id, name: id && surahName(id), passed: passed(list), verses: list.length });
    const ofSurah = (id) => group(id, courseVerses.filter((v) => +v.split(':')[0] === id));
    const [next] = waiting();
    const here = new Set(pathVerses());
    const byJuz = Object.entries(state.studied).filter(([v, s]) => s.passed && !isDua(v)).map(([v]) => juzOf(v));
    return {
      local: true,
      checks_translation: false,
      learner: state.learner,
      path: state.path,
      juz: course.juz.map(([s, v, count], i) => ({
        number: i + 1, from: label(`${s}:${v}`), verses: count, passed: byJuz.filter((n) => n === i + 1).length, open: Boolean(state.lessons[`juz:${i + 1}`]),
      })),
      duas: duas.duas.map(({ id, title, group: of }) => ({ id, title, group: of, passed: passed([`0:${id}`]) === 1, open: Boolean(state.lessons[`dua:${id}`]) })),
      open_lesson: openLesson() !== null,
      due: dueWords().length + unasked().length,
      next_review: memory.map(([, m]) => m.due).filter((day) => day > today()).sort()[0] ?? null,
      next_verse: next ? label(next) : null,
      words: { known: known.length, seen: memory.length, course: courseKeys.length },
      coverage: Math.round((1000 * sum(known.map(([key]) => uses.get(key)))) / course.total) / 10,
      days: state.days.length,
      today: today(),
      answers: Object.fromEntries(state.days.map((day) => [day, state.answers[day] ?? 0])), // days before answers were counted have 0
      studied_today: state.days.includes(today()),
      surahs: [...course.first.map(ofSurah), group(null, course.verses), ...course.last.map(ofSurah)],
      skipped: state.skipped.filter((v) => here.has(v)).map((v) => ({ surah: +v.split(':')[0], verse: +v.split(':')[1], label: label(v) })),
      sounds: [],
      weak: await all(weak, ([key]) => showKey(key, lang)),
      mixed_up: await all(pairs, (pair) => all(pair, (key) => showKey(key, lang))),
    };
  }

  /* A file the learner can keep, or open on another device. */
  function restore(text) {
    const saved = JSON.parse(text);
    if (saved?.version !== 1 || typeof saved.memory !== 'object' || typeof saved.studied !== 'object') throw new Error('not a progress file');
    state = { ...empty(), ...saved };
    save();
  }

  function reset() {
    state = empty();
    save();
  }

  return { start, answer, levelCheck, place, reset, choose, unskip, progress, restore, backup: () => { load(); return JSON.stringify(state); } };
}
