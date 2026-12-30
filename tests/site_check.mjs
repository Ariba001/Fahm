/* Run by test_site.py. Compares the browser's code with answers from the Python code,
   and studies the whole course without a network. */

import assert from 'node:assert/strict';
import fs from 'node:fs';

const [folder, expected] = process.argv.slice(2);
const read = (path) => JSON.parse(fs.readFileSync(path, 'utf8'));
const { createSymbols } = await import(`${folder}/symbols.js`);
const { createScheduler } = await import(`${folder}/fsrs.js`);
const { createTutor, verseOf } = await import(`${folder}/lessons.js`);
const { streaks, calendar } = await import(`${folder}/streak.js`);
const { words, reviews } = read(expected);
const info = read(`${folder}/data/info.json`);
const course = read(`${folder}/data/course.json`);
const duas = read(`${folder}/data/duas.json`);

const symbols = createSymbols(info.tables);
for (const { text, markup, coloured, letters, rules } of words) {
  assert.deepEqual(symbols.colourWord(text, markup), coloured);
  assert.deepEqual(symbols.readWord(text), letters);
  assert.deepEqual(symbols.explainRules(coloured), rules);
}

const review = createScheduler(course.fsrs.parameters, course.fsrs.retention);
for (const history of reviews) {
  let card = null;
  for (const [now, right, due] of history) {
    card = review(card, right, now);
    assert.equal(card.due, due);
  }
}

/* ---------- Streaks ---------- */

const studiedOn = (...days) => Object.fromEntries(days.map((day) => [day, 1]));
assert.deepEqual(streaks({}, '2027-01-01'), { now: 0, best: 0 });
assert.deepEqual(streaks(studiedOn('2026-12-31', '2027-01-01'), '2027-01-01'), { now: 2, best: 2 });
assert.deepEqual(streaks(studiedOn('2026-12-31'), '2027-01-01'), { now: 1, best: 1 }); // today is not over
assert.deepEqual(streaks(studiedOn('2028-02-28', '2028-02-29', '2028-03-01', '2028-03-04'), '2028-03-06'), { now: 0, best: 3 });
for (const [today, first, last] of [['2027-01-03', '2026-11-30', '2027-01-03'], ['2027-01-04', '2026-12-07', '2027-01-10']]) { // a Sunday and a Monday
  const days = calendar(today, 5);
  assert.deepEqual([days.length, days[0], days.at(-1)], [35, first, last]);
}

/* ---------- Lessons ---------- */

const saved = new Map();
let now = new Date('2026-12-28T12:00').getTime();
const options = {
  course,
  duas,
  loadJuz: async (n) => read(`${folder}/data/juz/${n}.json`),
  letterNames: Object.fromEntries(Object.entries(info.tables.letters).map(([c, [name]]) => [c, name])),
  surahName: (id) => info.surahs[id - 1].name,
  storage: { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) },
  clock: () => now,
  live: {
    word: async (id) => ({ parts: [[String(id), null]], say: String(id), audio: '', meaning: `m${id}` }),
    verse: async (verse) => ({ audio: '', translation: verse, credit: '' }),
  },
};
const tutor = createTutor(options);
const progressKey = 'fahm-progress';
const stored = () => JSON.parse(saved.get(progressKey));
const answerFor = (step) => {
  if (step.id) return step.options.indexOf(step.id);
  return step.kind === 'order' ? step.options.toSorted((a, b) => a - b) : true;
};
const reply = (view, body) => tutor.answer({ lesson: view.lesson, number: view.number, ...body }, 'en');

const check = await tutor.levelCheck('en');
assert.equal(check.length, course.check.letter + course.check.read + course.check.word);
for (const q of check) {
  assert.equal(new Set(q.options.map((o) => o.id)).size, 4);
  assert.ok(q.options.some((o) => o.id === q.id));
}
tutor.place([]);
assert.deepEqual((await tutor.progress('en')).learner, { pace: 3, reads: false });

// A wrong answer comes again, counts once, and is remembered as a mix-up.
let view = await tutor.start('en');
assert.equal(view.step.verse.label, `${info.surahs[0].name} 1:1`);
while (view.step.kind !== 'meaning') view = await reply(view, { answer: true });
assert.ok(!('meaning' in view.step.word) && !view.step.verse && view.step.of_verse);
const before = stored().lesson;
const wrong = (answerFor(before.steps[before.at]) + 1) % 4;
const stale = view;
view = await reply(view, { answer: wrong });
assert.equal(view.feedback.right, false);
assert.ok(view.feedback.chosen);
assert.equal(stored().lesson.steps.length, before.steps.length + 1);
assert.equal(Object.keys(stored().mixed).length, 1);
await assert.rejects(reply(stale, { answer: wrong }), { status: 409 }); // a second tab
assert.equal((await createTutor(options).start('en')).number, view.number); // after a reload

assert.deepEqual((await tutor.progress('en')).answers, { '2026-12-28': 1 });

// Skipping a verse gives no score and puts it last.
view = await reply(view, { skip: 'verse' });
while (!view.done) view = await reply(view, { answer: answerFor(stored().lesson.steps[stored().lesson.at]) });
assert.equal(view.done.skipped.length, 1);
assert.equal((await tutor.progress('en')).skipped[0].label, `${info.surahs[0].name} 1:1`);

// The whole course can be finished, and nothing unfair is asked on the way.
const same = new Map(course.words.map(([id, , groups]) => [id, new Set(groups)]));
let lessons = 0;
for (let next = '1'; next; lessons += 1) {
  view = await tutor.start('en');
  while (!view.done) {
    const { steps, at } = stored().lesson;
    if (steps[at].id) {
      const [a, b, c, d] = steps[at].options.map((id) => same.get(id));
      for (const [x, y] of [[a, b], [a, c], [a, d], [b, c], [b, d], [c, d]]) assert.ok(![...x].some((g) => y.has(g)));
      assert.equal(steps[at].options.length, 4);
    }
    view = await reply(view, { answer: answerFor(steps[at]) });
  }
  next = (await tutor.progress('en')).next_verse;
  now += 86400000;
  assert.ok(lessons < 400);
}
const done = await tutor.progress('en');
assert.ok(done.surahs.every((s) => s.passed === s.verses));
assert.equal(done.words.seen, course.keys.length);
assert.ok(done.coverage > 70);

// A progress file brings everything back, and another file is refused.
const file = tutor.backup();
saved.clear();
assert.equal((await tutor.progress('en')).words.seen, 0);
assert.throws(() => tutor.restore('{"a":1}'));
tutor.restore(file);
assert.deepEqual(await tutor.progress('en'), done);
assert.ok(new Set(course.words.map(([id]) => verseOf(id))).size === 261);

/* ---------- By juz and by dua ---------- */

const open = () => { const s = stored(); return s.path.kind === 'course' ? s.lesson : s.lessons[`${s.path.kind}:${s.path.number}`]; };
async function study(by, answerWith = answerFor) {
  let shown = await by.start('en');
  while (!shown.done) shown = await by.answer({ lesson: shown.lesson, number: shown.number, answer: answerWith(open().steps[open().at]) }, 'en');
  return shown.done;
}
// Progress saved before there were paths still opens.
const old = JSON.parse(file);
for (const key of ['path', 'juz', 'lessons', 'answers']) delete old[key];
tutor.restore(JSON.stringify(old));
assert.deepEqual((await tutor.progress('en')).path, { kind: 'course' });
assert.equal((await tutor.progress('en')).words.seen, done.words.seen);
assert.deepEqual(Object.keys((await tutor.progress('en')).answers), old.days); // the streak is kept

saved.clear();
await assert.rejects(tutor.choose({ kind: 'juz', number: 31 }), { status: 404 });
await tutor.choose({ kind: 'juz', number: 3 }); // starts with 2:253, which takes some lessons
const first = await study(tutor);
assert.deepEqual([first.started.length, first.passed.length], [1, 0]);
let parts = 1;
while (!(await study(tutor)).passed.length) assert.ok((parts += 1) < 8);
assert.ok((await tutor.progress('en')).juz[2].passed >= 1);
// After a reload, the words of the juz come back in the course.
now += 10 * 86400000;
const reloaded = createTutor(options);
const learned = (await reloaded.progress('en')).words.known;
await reloaded.choose({ kind: 'course' });
assert.equal((await reloaded.progress('en')).words.known, learned);
assert.ok((await reloaded.progress('en')).due > 0);
await study(reloaded);
// Each path keeps its own unfinished lesson.
const begun = {};
for (const path of [{ kind: 'juz', number: 30 }, { kind: 'dua', number: 8 }, { kind: 'course' }]) {
  await reloaded.choose(path);
  const shown = await reloaded.start('en');
  begun[JSON.stringify(path)] = [shown.lesson, (await reloaded.answer({ lesson: shown.lesson, number: 0, answer: answerFor(open().steps[0]) }, 'en')).number];
}
for (const [path, place] of Object.entries(begun)) {
  await reloaded.choose(JSON.parse(path));
  const shown = await reloaded.start('en');
  assert.deepEqual([shown.lesson, shown.number], place);
}
for (const { id, title } of duas.duas) {
  await reloaded.choose({ kind: 'dua', number: id });
  let result;
  for (let n = 0; !result?.passed.length; n += 1) { result = await study(reloaded); assert.ok(n < 12); }
  assert.deepEqual(result.passed, [title]);
}
assert.ok((await reloaded.progress('en')).duas.every((d) => d.passed));
await reloaded.choose({ kind: 'dua', number: 7 }); // practise again: failing it does not undo it
await study(reloaded, () => null);
assert.ok((await reloaded.progress('en')).duas.every((d) => d.passed));
// Every juz has all its verses.
for (const [i, [surah, verse, count]] of course.juz.entries()) {
  const list = [...new Set(read(`${folder}/data/juz/${i + 1}.json`).words.map(([id]) => verseOf(id)))];
  assert.deepEqual([list[0], list.length], [`${surah}:${verse}`, count]);
}
console.log(`${words.length} words, ${reviews.length} histories, ${lessons} lessons`);
