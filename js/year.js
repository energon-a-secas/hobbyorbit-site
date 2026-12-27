// The year in orbit: one calendar year of the journal, counted. Derived and
// never stored, like everything on Progress. It counts days, hobbies, rest,
// returns and titles. Notes, triggers and moods are not read here at all.
import { dayNumber } from './progress.js';

export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const yearOf = (localDate) => Number(localDate.slice(0, 4));

/** The years the journal has check-ins in, newest first. */
export function journalYears(state, now = new Date()) {
  const years = new Set();
  for (const entry of state.journal) {
    if (entry.kind === 'checkin' && Date.parse(entry.at) <= now.getTime()) years.add(yearOf(entry.localDate));
  }
  return [...years].sort((a, b) => b - a);
}

/**
 * `game` is evaluate()'s result for the same state: XP, returns and titles
 * come from it, so the year never disagrees with Progress.
 */
export function buildYear(state, game, year, now = new Date()) {
  const entries = state.journal.filter(entry => entry.kind === 'checkin' && Date.parse(entry.at) <= now.getTime());
  const inYear = entries.filter(entry => yearOf(entry.localDate) === year);
  const seenBefore = new Set(entries.filter(entry => entry.hobby && yearOf(entry.localDate) < year).map(entry => entry.hobby.id));
  const days = new Set(); const restDays = new Set(); const byHobby = new Map();
  const months = Array.from({ length: 12 }, () => new Set());
  let xp = 0;
  for (const entry of inYear) {
    days.add(entry.localDate);
    months[Number(entry.localDate.slice(5, 7)) - 1].add(entry.localDate);
    xp += game.awards.get(entry.id)?.total ?? 0;
    if (!entry.hobby) { restDays.add(entry.localDate); continue; }
    const record = byHobby.get(entry.hobby.id) || { id: entry.hobby.id, label: entry.hobby.label, color: entry.hobby.color, days: new Set(), xp: 0 };
    record.days.add(entry.localDate);
    record.xp += game.awards.get(entry.id)?.total ?? 0;
    // The name it goes by now, when it is still on the wheel; else the last snapshot.
    const current = game.hobbies.find(hobby => hobby.id === entry.hobby.id);
    record.label = current?.label ?? entry.hobby.label;
    record.color = current?.color ?? entry.hobby.color;
    byHobby.set(entry.hobby.id, record);
  }
  const hobbies = [...byHobby.values()].map(record => ({ ...record, days: record.days.size }))
    .sort((a, b) => b.days - a.days || b.xp - a.xp || a.label.localeCompare(b.label));
  const monthDays = months.map(set => set.size);
  const best = Math.max(...monthDays);
  const returns = game.returns.filter(item => yearOf(inYear.find(entry => entry.id === item.entryId)?.localDate ?? '0000') === year);
  const longest = returns.reduce((top, item) => (top === null || item.gapDays > top.gapDays ? item : top), null);
  const sorted = [...days].map(dayNumber).sort((a, b) => a - b);
  let widest = 0;
  for (let i = 1; i < sorted.length; i += 1) widest = Math.max(widest, sorted[i] - sorted[i - 1] - 1);
  return {
    year, checkins: inYear.length, days: days.size, restDays: restDays.size, xp,
    hobbies, hobbiesTouched: hobbies.length,
    newHobbies: hobbies.filter(hobby => !seenBefore.has(hobby.id)).length,
    monthDays, monthMax: best, busiestMonth: best > 0 ? MONTH_NAMES[monthDays.indexOf(best)] : null,
    returns: returns.length,
    longestReturn: longest ? { label: byHobby.get(longest.hobbyId)?.label ?? 'a hobby', gapDays: longest.gapDays } : null,
    quietestStretch: widest,
    titles: game.titles.filter(title => title.unlockedAt && new Date(title.unlockedAt).getFullYear() === year).map(title => title.name),
  };
}
