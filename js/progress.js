// Progress, derived entirely from the journal. Nothing here is stored, so an
// import or a deleted entry recomputes every number honestly.
//
// The rules are the iPhone app's (Kurukuru, OrbitKit/Sources/GameEngine.swift)
// for everything a website journal can back:
// - XP is scored per hobby-day, not per tap: repeated taps earn nothing.
// - Rested glow: days away from a hobby charge it (rest-days count as extra
//   days), full at 7, spent on the next hobby-day. Absence is never punished.
// - Rest earns XP once per rest-day: resting is a valid state.
// - Removing an entry never raises a total.
// - Seasons the person declares give their hobbies x2 while they run. The
//   combined multiplier is capped at x3.
// The app adds sightings and ratings, which the website does not record, so a
// journal moved to the phone can only show the same or more.

export const RULES = Object.freeze({ baseXP: 10, noteXP: 2, restXP: 6, restedFullDays: 7, multiplierCap: 3 });

export const hobbyCurve = (level) => 25 * (level - 1) * level;
export const profileCurve = (level) => 40 * (level - 1) * level;

export function levelFor(xp, curve) {
  let level = 1;
  while (curve(level + 1) <= xp) level += 1;
  const floor = curve(level);
  return { level, into: xp - floor, span: curve(level + 1) - floor };
}

export function rankFor(level) {
  if (level < 3) return 'Stardust';
  if (level < 5) return 'Comet';
  if (level < 7) return 'Moon';
  if (level < 10) return 'Planet';
  if (level < 15) return 'Star';
  return 'Nova';
}

/** 0 to 1: 2 days away gives 1/6, 4 gives 1/2, 7 or more is full. */
export function restedCharge(daysAway) {
  return daysAway >= 2 ? Math.min(1, (daysAway - 1) / 6) : 0;
}

/** Days since 1970-01-01 for a YYYY-MM-DD local date (days from civil). */
export function dayNumber(localDate) {
  const [year, month, day] = localDate.split('-').map(Number);
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function localDateOf(date) {
  return [String(date.getFullYear()).padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')].join('-');
}

function quantile(sorted, p) {
  const h = (sorted.length - 1) * p;
  const lo = Math.floor(h);
  const hi = Math.min(lo + 1, sorted.length - 1);
  return sorted[lo] + (h - lo) * (sorted[hi] - sorted[lo]);
}

/** First check-ins of a hobby-day after it was away clearly longer than usual. */
function findReturns(checkins) {
  const allDays = [...new Set(checkins.map(entry => dayNumber(entry.localDate)))].sort((a, b) => a - b);
  const dayGaps = allDays.slice(1).map((day, i) => day - allDays[i]).sort((a, b) => a - b);
  const medianGap = dayGaps.length ? quantile(dayGaps, 0.5) : 1;
  const silenceMin = Math.max(14, Math.ceil(3 * medianGap));
  // A stretch with no check-ins at all is silence, not time away from one hobby.
  const silences = allDays.slice(1).map((day, i) => [allDays[i], day]).filter(([a, b]) => b - a >= silenceMin);
  const silent = (a, b) => silences.reduce((sum, [from, to]) =>
    sum + Math.max(0, Math.min(b, to) - 1 - (Math.max(a, from) + 1) + 1), 0);
  const lastDay = new Map(); const counted = new Map(); const number = new Map();
  const returns = [];
  for (const entry of checkins) {
    const id = entry.hobby?.id;
    if (!id) continue;
    const day = dayNumber(entry.localDate);
    if (!lastDay.has(id)) { lastDay.set(id, day); continue; }
    const last = lastDay.get(id);
    if (day <= last) continue;
    const quiet = silent(last, day);
    const gap = day - last - quiet;
    const clean = counted.get(id) || [];
    const isReturn = clean.length >= 5
      ? gap >= Math.max(7, 2 * quantile([...clean].sort((a, b) => a - b), 0.75))
      : gap >= 14;
    if (quiet === 0) counted.set(id, [...clean, day - last]);
    if (isReturn) {
      number.set(id, (number.get(id) || 0) + 1);
      returns.push({ hobbyId: id, entryId: entry.id, at: entry.at, gapDays: gap, number: number.get(id) });
    }
    lastDay.set(id, day);
  }
  return returns;
}

/** The meteorological season a local date falls in, as the month it starts. */
function chapterKey(localDate) {
  const year = Number(localDate.slice(0, 4)); const month = Number(localDate.slice(5, 7));
  const startMonth = month === 12 || month < 3 ? 12 : Math.floor((month - 3) / 3) * 3 + 3;
  return `${month < 3 ? year - 1 : year}-${String(startMonth).padStart(2, '0')}`;
}

function nth(n, entries, match) {
  let count = 0;
  for (const entry of entries) {
    if (!match(entry)) continue;
    count += 1;
    if (count === n) return { count: n, goal: n, at: entry.at };
  }
  return { count, goal: n, at: null };
}

function distinct(n, entries, key) {
  const seen = new Set();
  for (const entry of entries) {
    const value = key(entry);
    if (value === null || seen.has(value)) continue;
    seen.add(value);
    if (seen.size === n) return { count: n, goal: n, at: entry.at };
  }
  return { count: seen.size, goal: n, at: null };
}

const hasNote = (entry) => entry.note.trim() !== '';

/** The star badges a hobby can light. Each lights once from its own record. */
export const STARS = Object.freeze([
  { name: 'First Light', detail: 'Its first check-in.' },
  { name: 'Homecomer', detail: 'Its first return after time away.' },
  { name: 'Four Moods', detail: 'Four different moods recorded with it.' },
  { name: 'Field Notes', detail: 'Five check-ins with a note.' },
  { name: 'Compass', detail: 'Where you left off, or the next step, written down.' },
].map(Object.freeze));

// Each title names what you did, never who you are. None expires, none needs
// consecutive days, and none depends on the time of day.
const TITLES = [
  { id: 'first-light', name: 'First Light', detail: 'Your first check-in, hobby or rest.',
    check: c => nth(1, c.checkins, () => true) },
  { id: 'moonwatcher', name: 'Moonwatcher', detail: 'Rest recorded on seven different days. Rest counts.',
    check: c => distinct(7, c.checkins, e => (e.hobby ? null : e.localDate)) },
  { id: 'homecomer', name: 'Homecomer', detail: 'Three returns to hobbies after time away.',
    check: c => (c.returns.length >= 3 ? { count: 3, goal: 3, at: c.returns[2].at } : { count: c.returns.length, goal: 3, at: null }) },
  { id: 'returner', name: 'The Returner', detail: 'Came back to five different hobbies after time away.',
    check: c => distinct(5, c.returns, r => r.hobbyId) },
  { id: 'explorer', name: 'Explorer', detail: 'Ten different hobbies tried.',
    check: c => distinct(10, c.checkins, e => e.hobby?.id ?? null) },
  { id: 'cartographer', name: 'Cartographer', detail: 'Twenty different hobbies tried.',
    check: c => distinct(20, c.checkins, e => e.hobby?.id ?? null) },
  { id: 'deep-orbit', name: 'Deep Orbit', detail: 'Twenty different days with one hobby.',
    check(c) {
      const days = new Map(); let best = 0;
      for (const entry of c.checkins) {
        if (!entry.hobby) continue;
        const set = days.get(entry.hobby.id) || new Set();
        set.add(entry.localDate); days.set(entry.hobby.id, set);
        best = Math.max(best, set.size);
        if (set.size === 20) return { count: 20, goal: 20, at: entry.at };
      }
      return { count: best, goal: 20, at: null };
    } },
  { id: 'storyteller', name: 'Storyteller', detail: 'Notes on fifteen check-ins.',
    check: c => nth(15, c.checkins, hasNote) },
  { id: 'compass-keeper', name: 'Compass Keeper', detail: 'A compass kept for five hobbies: where you left off, the next step or the blocker.',
    check(c) {
      const dates = Object.values(c.compass).map(item => item.updatedAt).sort();
      return dates.length >= 5 ? { count: 5, goal: 5, at: dates[4] } : { count: dates.length, goal: 5, at: null };
    } },
  // Progress is hidden where showing a count would invite logging.
  { id: 'honest-weather', name: 'Honest Weather', detail: 'Every one of the six moods recorded at least once.', hidden: true,
    check: c => distinct(6, c.checkins, e => e.mood) },
  { id: 'season-keeper', name: 'Season Keeper', detail: 'Ten hobby-days inside seasons you declared.',
    check: c => distinct(10, c.checkins, e => (e.hobby && c.seasonFor(e.hobby.id, e.localDate, e.at) ? `${e.hobby.id}|${e.localDate}` : null)) },
  { id: 'four-seasons', name: 'Four Seasons', detail: 'Check-ins in four different seasons of the year.',
    check: c => distinct(4, c.checkins, e => chapterKey(e.localDate)) },
  { id: 'polymath', name: 'Polymath', detail: 'Three hobbies at Moon rank (level 5) or beyond.',
    check(c) {
      const reached = c.hobbies.filter(hobby => hobby.level >= 5).map(hobby => hobby.lastAt).sort();
      return reached.length >= 3 ? { count: 3, goal: 3, at: reached[2] } : { count: reached.length, goal: 3, at: null };
    } },
  { id: 'year-keeper', name: 'Year Keeper', detail: 'A check-in a year or more after your first.', hidden: true,
    check(c) {
      if (!c.checkins.length) return { count: 0, goal: 1, at: null };
      const first = dayNumber(c.checkins[0].localDate);
      return nth(1, c.checkins, e => dayNumber(e.localDate) - first >= 365);
    } },
];

/**
 * Replays the journal and computes every number the Progress view shows.
 * `extras` is what is kept beside the journal (js/extras.js): compass and seasons.
 */
export function evaluate(state, extras = {}, now = new Date()) {
  const compass = extras.compass ?? {};
  const seasons = extras.seasons ?? [];
  const limit = now.getTime();
  // A season on "Music" includes "Guitar": a hobby is in season through its ancestors too.
  const parents = new Map();
  for (const node of Object.values(state.nodes)) node.children.forEach(child => parents.set(child, node.id));
  const lineage = (id) => { const ids = new Set(); for (let at = id; at !== undefined; at = parents.get(at)) ids.add(at); return ids; };
  // A banner taken down still counts for days recorded while it was up, so past XP never changes.
  const seasonFor = (hobbyId, localDate, recordedAt = null) => {
    const ids = lineage(hobbyId);
    return seasons.find(season => season.startDate <= localDate && localDate <= season.endDate
      && season.hobbyIds.some(id => ids.has(id))
      && (season.deletedAt === null || (recordedAt !== null && Date.parse(recordedAt) < Date.parse(season.deletedAt)))) ?? null;
  };
  const checkins = state.journal.filter(entry => entry.kind === 'checkin' && Date.parse(entry.at) <= limit);
  const todayDate = localDateOf(now);
  const today = dayNumber(todayDate);
  const restDates = [...new Set(checkins.filter(entry => !entry.hobby).map(entry => dayNumber(entry.localDate)))].sort((a, b) => a - b);
  const restBetween = (a, b) => restDates.reduce((sum, day) => sum + (day > a && day < b ? 1 : 0), 0);

  const awards = new Map(); const byHobby = new Map(); const dayNotes = new Map(); const restSeen = new Set();
  let profileXP = 0;
  for (const entry of checkins) {
    const day = dayNumber(entry.localDate);
    if (!entry.hobby) {
      const opened = !restSeen.has(day);
      restSeen.add(day);
      const total = opened ? RULES.restXP : 0;
      awards.set(entry.id, { entryId: entry.id, hobbyId: null, base: total, extras: 0, rested: 1, total });
      profileXP += total;
      continue;
    }
    const id = entry.hobby.id;
    const record = byHobby.get(id) || { xp: 0, checkins: 0, days: [], firstAt: entry.at, lastAt: entry.at, snapshot: entry.hobby, notes: 0, moods: new Set() };
    const key = `${id}|${day}`;
    const noted = hasNote(entry);
    let award;
    if (dayNotes.has(key)) {
      // A repeat on the same hobby-day: only the day's first note adds.
      const extras = noted && !dayNotes.get(key) ? RULES.noteXP : 0;
      dayNotes.set(key, dayNotes.get(key) || noted);
      award = { entryId: entry.id, hobbyId: id, base: 0, extras, rested: 1, total: extras };
    } else {
      const previous = record.days.at(-1);
      const rested = previous === undefined ? 0 : restedCharge(day - previous + restBetween(previous, day));
      const season = seasonFor(id, entry.localDate, entry.at);
      const base = Math.round(RULES.baseXP * Math.min(RULES.multiplierCap, 1 + rested + (season ? 1 : 0)));
      const extras = noted ? RULES.noteXP : 0;
      dayNotes.set(key, noted);
      award = { entryId: entry.id, hobbyId: id, base, extras, rested: 1 + rested, season: season?.title ?? null, total: base + extras };
      record.days.push(day);
    }
    awards.set(entry.id, award);
    record.xp += award.total; record.checkins += 1; record.lastAt = entry.at; record.snapshot = entry.hobby;
    if (noted) record.notes += 1;
    record.moods.add(entry.mood);
    byHobby.set(id, record);
    profileXP += award.total;
  }

  const returns = findReturns(checkins);
  const order = [];
  const visit = (id) => { order.push(id); state.nodes[id].children.forEach(visit); };
  state.rootIds.forEach(visit);
  for (const id of [...byHobby.keys()].sort()) if (!Object.hasOwn(state.nodes, id)) order.push(id);
  const hobbies = [];
  for (const id of order) {
    const node = Object.hasOwn(state.nodes, id) ? state.nodes[id] : null;
    const record = byHobby.get(id);
    const xp = record?.xp ?? 0;
    const level = levelFor(xp, hobbyCurve);
    const last = record?.days.at(-1);
    const checkedInToday = last === today;
    const daysAway = last === undefined ? null : today - last;
    const charge = last !== undefined && last < today ? restedCharge(today - last + restBetween(last, today)) : 0;
    const kept = Object.hasOwn(compass, id);
    const stars = [];
    if (record) stars.push('First Light');
    if (returns.some(item => item.hobbyId === id)) stars.push('Homecomer');
    if (record && record.moods.size >= 4) stars.push('Four Moods');
    if (record && record.notes >= 5) stars.push('Field Notes');
    if (kept && (compass[id].leftOff || compass[id].nextStep)) stars.push('Compass');
    hobbies.push({ id, label: node?.label ?? record.snapshot.label, icon: node?.icon ?? record.snapshot.icon,
      color: node?.color ?? record.snapshot.color, onWheel: Boolean(node), leaf: node ? node.children.length === 0 : true,
      xp, level: level.level, into: level.into, span: level.span, rank: rankFor(level.level),
      checkins: record?.checkins ?? 0, days: record?.days.length ?? 0, firstAt: record?.firstAt ?? null,
      lastAt: record?.lastAt ?? null, daysAway, charge, checkedInToday, stars,
      inSeason: seasonFor(id, todayDate)?.title ?? null,
      nextMultiplier: checkedInToday ? 1 : Math.min(RULES.multiplierCap, 1 + charge + (seasonFor(id, todayDate) ? 1 : 0)) });
  }

  const profile = levelFor(profileXP, profileCurve);
  const context = { checkins, returns, hobbies, compass, seasonFor };
  const titles = TITLES.map((rule) => {
    const { count, goal, at } = rule.check(context);
    return { id: rule.id, name: rule.name, detail: rule.detail, unlockedAt: at,
      progress: at ? 1 : Math.min(0.99, count / Math.max(1, goal)),
      progressText: rule.hidden || goal <= 1 || at ? null : `${Math.min(count, goal)} of ${goal}` };
  });
  const label = (id) => (Object.hasOwn(state.nodes, id) ? state.nodes[id].label : null);
  const describe = (season) => ({ ...season, hobbies: season.hobbyIds.map(label).filter(Boolean),
    daysLeft: dayNumber(season.endDate) - today, startsIn: dayNumber(season.startDate) - today });
  const open = seasons.filter(season => season.deletedAt === null && season.endDate >= todayDate).map(describe);
  return { activeSeasons: open.filter(season => season.startsIn <= 0), comingSeasons: open.filter(season => season.startsIn > 0),
    pastSeasons: seasons.filter(season => season.deletedAt !== null || season.endDate < todayDate).length,
    profileXP, level: profile.level, into: profile.into, span: profile.span, hobbies, awards, titles, returns,
    restDays: restDates.length, hobbiesTried: byHobby.size, checkins: checkins.length, today: todayDate };
}

/** In words, what one check-in earned: "+20 XP: a new day with it, rested ×2". */
export function describeAward(award) {
  if (!award || award.total === 0) return 'No XP: this day was already counted.';
  const parts = [];
  if (award.hobbyId === null) parts.push('a day of rest');
  else if (award.base > 0) {
    parts.push(award.rested > 1 ? `a new day with it, rested ×${Number(award.rested.toFixed(1))}` : 'a new day with it');
    if (award.season) parts.push(`in season ×2 (${award.season})`);
  }
  if (award.extras > 0) parts.push(award.base > 0 ? 'a note' : 'the first note of the day');
  return `+${award.total} XP: ${parts.join(', ')}.`;
}
