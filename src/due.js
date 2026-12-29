// When a case that is "in the hands" comes back in the daily session.
//
// Each case has a level, 0 to 5. A clean review moves it up a level and it
// comes back after that level's gap; a review that needed help (a hint, a wrong
// turn, a stall) moves it down a level and it comes back the next day.
// What is kept per case: { level, due, last }, days as 'YYYY-MM-DD'.

export const GAPS = [1, 2, 4, 7, 14, 30]; // days until the next review, by level

/** The day as the user's calendar has it. */
export function dayOf(date = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

export function addDays(day, n) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from one day to another. */
export const daysBetween = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

/** The rule. `entry` is what is kept for the case (nothing yet: level 0); `clean` says the review needed no help. */
export function reviewed(entry, clean, today) {
  const was = entry?.level ?? 0;
  const level = clean ? Math.min(was + 1, GAPS.length - 1) : Math.max(was - 1, 0);
  return { level, due: addDays(today, clean ? GAPS[level] : 1), last: today };
}

/** The day a case is due: as kept, or the day after it got in the hands (`hands`). */
export const dueDay = (entry, hands) => entry?.due ?? addDays(hands, GAPS[0]);

/** True if a case that is in the hands since `hands` should be reviewed today. */
export const isDue = (entry, hands, today) => !!hands && dueDay(entry, hands) <= today;

/** A wrong answer in the quiz: the case comes back tomorrow at the latest. Its level stays. */
export function nudged(entry, hands, today) {
  const due = dueDay(entry, hands), tomorrow = addDays(today, 1);
  return { level: 0, ...entry, due: due < tomorrow ? due : tomorrow };
}
