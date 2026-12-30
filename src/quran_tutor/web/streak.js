/* The daily tracker of the Learn page. A day is a local date such as "2027-01-31",
   and `answers` gives the questions answered on every day that was studied. */

const dayAfter = (day, n) => {
  const date = new Date(`${day}T00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
};

/* Days in a row up to today, and the longest row. A streak is lost only when a whole day is missed. */
export function streaks(answers, today) {
  let now = 0;
  let day = today in answers ? today : dayAfter(today, -1);
  for (; day in answers; day = dayAfter(day, -1)) now += 1;
  let best = 0;
  let run = 0;
  let last = null;
  for (const studied of Object.keys(answers).sort()) {
    run = last && dayAfter(last, 1) === studied ? run + 1 : 1;
    best = Math.max(best, run);
    last = studied;
  }
  return { now, best };
}

/* Whole weeks from Monday to Sunday, and the last one has today in it. */
export function calendar(today, weeks) {
  const weekday = (new Date(`${today}T00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: weeks * 7 }, (_, i) => dayAfter(today, i - weekday - (weeks - 1) * 7));
}
