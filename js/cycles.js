// Cycles: how the recorded days fall across weeks and months. Everything is a
// count of what was recorded, in the past tense. Nothing here predicts.
//
// A website entry carries a local date but no trustworthy time of day, so the
// lenses stop at the day: weekdays, weeks and months.
import { dayNumber, localDateOf } from './progress.js';

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** 0 for Monday to 6 for Sunday. 1970-01-01 was a Thursday. */
export const weekdayOf = (day) => (((day + 3) % 7) + 7) % 7;

function dateOfDay(day) {
  const date = new Date(Date.UTC(1970, 0, 1 + day));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

export function dayLabel(localDate) {
  const [year, month, day] = localDate.split('-').map(Number);
  return `${MONTHS[month - 1]} ${day}, ${year}`;
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = (sorted.length - 1) / 2;
  return (sorted[Math.floor(mid)] + sorted[Math.ceil(mid)]) / 2;
}

/** One record per local date: the hobbies and rest recorded on it, in order. */
function collectDays(state, limit) {
  const days = new Map();
  for (const entry of state.journal) {
    if (entry.kind !== 'checkin' || Date.parse(entry.at) > limit) continue;
    const day = dayNumber(entry.localDate);
    const record = days.get(day) || { day, localDate: entry.localDate, stops: [], checkins: 0 };
    record.checkins += 1;
    const id = entry.hobby?.id ?? null;
    if (!record.stops.some(stop => stop.id === id)) {
      record.stops.push({ id, label: entry.hobby?.label ?? 'Rest', color: entry.hobby?.color ?? null });
    }
    days.set(day, record);
  }
  return days;
}

export function buildCycles(state, now = new Date(), weeks = 12) {
  const days = collectDays(state, now.getTime());
  const todayDate = localDateOf(now);
  const today = dayNumber(todayDate);
  const weekStart = today - weekdayOf(today);

  // The calendar: whole weeks, Monday first, ending with the current week.
  const calendar = [];
  for (let week = weeks - 1; week >= 0; week -= 1) {
    const cells = [];
    for (let weekday = 0; weekday < 7; weekday += 1) {
      const day = weekStart - week * 7 + weekday;
      const record = days.get(day);
      cells.push({ day, localDate: dateOfDay(day), future: day > today, today: day === today,
        stops: record?.stops ?? [], checkins: record?.checkins ?? 0 });
    }
    calendar.push(cells);
  }
  const thisWeek = calendar.at(-1);

  const weekdays = WEEKDAYS.map(label => ({ label, days: 0 }));
  const months = new Map();
  const hobbyDays = new Map();
  for (const record of days.values()) {
    weekdays[weekdayOf(record.day)].days += 1;
    const monthKey = record.localDate.slice(0, 7);
    const month = months.get(monthKey) || { key: monthKey, days: 0, hobbies: new Map() };
    month.days += 1;
    for (const stop of record.stops) {
      const tally = month.hobbies.get(stop.id) || { ...stop, days: 0 };
      tally.days += 1; month.hobbies.set(stop.id, tally);
      if (stop.id === null) continue;
      const hobby = hobbyDays.get(stop.id) || { ...stop, days: [] };
      hobby.label = stop.label; hobby.color = stop.color;
      hobby.days.push(record.day); hobbyDays.set(stop.id, hobby);
    }
    months.set(monthKey, month);
  }

  // The last twelve calendar months, oldest first, including empty ones.
  const [year, monthNumber] = todayDate.split('-').map(Number);
  const monthList = [];
  for (let back = 11; back >= 0; back -= 1) {
    const date = new Date(Date.UTC(year, monthNumber - 1 - back, 1));
    const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
    const month = months.get(key);
    const top = month ? [...month.hobbies.values()].sort((a, b) => b.days - a.days || (a.label < b.label ? -1 : 1)) : [];
    monthList.push({ key, label: `${MONTHS[date.getUTCMonth()]} ${date.getUTCFullYear()}`, short: MONTHS[date.getUTCMonth()],
      days: month?.days ?? 0, top: top.slice(0, 3) });
  }

  // Rhythm: how a hobby's recorded days were spaced, and how long since the last.
  const rhythms = [...hobbyDays.values()].map((hobby) => {
    const sorted = [...hobby.days].sort((a, b) => a - b);
    const gaps = sorted.slice(1).map((day, index) => day - sorted[index]);
    return { id: hobby.id, label: hobby.label, color: hobby.color, days: sorted.length,
      usualGap: gaps.length >= 3 ? median(gaps) : null, longestGap: gaps.length ? Math.max(...gaps) : null,
      daysAway: today - sorted.at(-1), lastDate: dateOfDay(sorted.at(-1)) };
  }).sort((a, b) => b.days - a.days || (a.label < b.label ? -1 : 1));

  return { today: todayDate, recordedDays: days.size, calendar, thisWeek,
    weekRecorded: thisWeek.filter(cell => cell.stops.length).length,
    weekdays, weekdayMax: Math.max(0, ...weekdays.map(item => item.days)),
    months: monthList, monthMax: Math.max(0, ...monthList.map(item => item.days)), rhythms };
}

const csvCell = (value) => {
  const text = String(value ?? '');
  // A leading =, +, - or @ would run as a formula when the file opens in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
};

/** One row per journal entry, for a spreadsheet or a notebook. */
export function journalCsv(state, moodLabel) {
  const rows = [['at_utc', 'local_date', 'kind', 'hobby', 'hobby_id', 'mood', 'trigger', 'note', 'locked']];
  for (const entry of state.journal) {
    rows.push([entry.at, entry.localDate, entry.kind, entry.hobby?.label ?? 'Rest', entry.hobby?.id ?? '',
      moodLabel(entry.mood), entry.trigger, entry.note, entry.locked ? 'yes' : 'no']);
  }
  return `${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
