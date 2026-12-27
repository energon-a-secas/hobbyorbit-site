import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInitialState, applyAction } from '../js/model.js';
import { createStore } from '../js/state.js';
import { evaluate, levelFor, hobbyCurve, profileCurve, restedCharge, dayNumber, rankFor, describeAward } from '../js/progress.js';
import { buildCycles, weekdayOf, journalCsv } from '../js/cycles.js';
import { buildMenu } from '../js/menu-card.js';
import { parseHobbyList, PASTE_MAX } from '../js/paste.js';
import { fits, spinPool, describeFit } from '../js/fit.js';
import { buildYear, journalYears } from '../js/year.js';
import { createExtras, validateExtras, EXTRAS_KEY } from '../js/extras.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url), 'utf8'));
// Noon local time, so the local date is the same in every time zone the tests run in.
const at = (date) => new Date(`${date}T12:00:00`);
const checkin = (nodeId, extra = {}) => ({ type: 'checkin', nodeId, mood: 'curious', trigger: '', note: '', ...extra });

function journal(steps) {
  let state = createInitialState(catalog);
  for (const [date, nodeId, extra] of steps) state = applyAction(state, checkin(nodeId, extra), catalog, at(date));
  return state;
}

function memoryStorage(entries = []) {
  const map = new Map(entries);
  return { map, getItem: key => map.get(key) ?? null, setItem: (key, value) => { map.set(key, value); }, removeItem: key => { map.delete(key); } };
}

test('levels follow the app curves', () => {
  assert.equal(hobbyCurve(2), 50);
  assert.equal(profileCurve(2), 80);
  assert.deepEqual(levelFor(0, hobbyCurve), { level: 1, into: 0, span: 50 });
  assert.deepEqual(levelFor(50, hobbyCurve), { level: 2, into: 0, span: 100 });
  assert.deepEqual(levelFor(149, hobbyCurve), { level: 2, into: 99, span: 100 });
  assert.equal(rankFor(1), 'Stardust');
  assert.equal(rankFor(5), 'Moon');
  assert.equal(rankFor(15), 'Nova');
});

test('rested charge starts at two days and fills at seven', () => {
  assert.equal(restedCharge(1), 0);
  assert.equal(restedCharge(2), 1 / 6);
  assert.equal(restedCharge(4), 0.5);
  assert.equal(restedCharge(7), 1);
  assert.equal(restedCharge(40), 1);
});

test('day numbers count civil days', () => {
  assert.equal(dayNumber('1970-01-01'), 0);
  assert.equal(dayNumber('2026-03-01') - dayNumber('2026-02-28'), 1);
  assert.equal(dayNumber('2024-03-01') - dayNumber('2024-02-28'), 2);
  assert.equal(weekdayOf(dayNumber('2026-10-19')), 0); // a Monday
  assert.equal(weekdayOf(dayNumber('2026-10-25')), 6);
});

test('an empty journal has no progress and no earned title', () => {
  const game = evaluate(createInitialState(catalog), {}, at('2026-10-19'));
  assert.equal(game.profileXP, 0);
  assert.equal(game.level, 1);
  assert.equal(game.titles.filter(title => title.unlockedAt).length, 0);
  assert.ok(game.hobbies.every(hobby => hobby.xp === 0 && hobby.charge === 0));
});

test('a hobby earns once per day, a note adds once, rest earns once', () => {
  const state = journal([
    ['2026-10-01', 'music.synths'],
    ['2026-10-01', 'music.synths', { note: 'A patch' }],
    ['2026-10-01', 'music.synths', { note: 'More' }],
    ['2026-10-02', null],
    ['2026-10-02', null],
  ]);
  const game = evaluate(state, {}, at('2026-10-02'));
  const totals = state.journal.map(entry => game.awards.get(entry.id).total);
  assert.deepEqual(totals, [10, 2, 0, 6, 0]);
  assert.equal(game.profileXP, 18);
  assert.equal(game.restDays, 1);
  assert.equal(game.hobbies.find(hobby => hobby.id === 'music.synths').xp, 12);
  assert.match(describeAward(game.awards.get(state.journal[0].id)), /^\+10 XP: a new day with it\.$/);
  assert.match(describeAward(game.awards.get(state.journal[2].id)), /^No XP/);
});

test('time away multiplies the next hobby-day, and rest-days count as extra days', () => {
  const plain = journal([['2026-10-01', 'music.synths'], ['2026-10-08', 'music.synths']]);
  const full = evaluate(plain, {}, at('2026-10-08'));
  assert.equal(full.awards.get(plain.journal[1].id).total, 20);
  const short = journal([['2026-10-01', 'music.synths'], ['2026-10-04', 'music.synths']]);
  // 3 days away: charge 2/6, so 10 * 1.333 rounds to 13.
  assert.equal(evaluate(short, {}, at('2026-10-04')).awards.get(short.journal[1].id).total, 13);
  const rested = journal([['2026-10-01', 'music.synths'], ['2026-10-02', null], ['2026-10-03', null], ['2026-10-04', 'music.synths']]);
  // 3 days plus 2 rest-days between: charge 4/6, so 10 * 1.667 rounds to 17.
  assert.equal(evaluate(rested, {}, at('2026-10-04')).awards.get(rested.journal[3].id).total, 17);
});

test('the charge waiting today is shown and spent by a check-in today', () => {
  const state = journal([['2026-10-01', 'music.synths']]);
  const waiting = evaluate(state, {}, at('2026-10-05')).hobbies.find(hobby => hobby.id === 'music.synths');
  assert.equal(waiting.charge, 0.5);
  assert.equal(waiting.nextMultiplier, 1.5);
  assert.equal(waiting.daysAway, 4);
  const after = applyAction(state, checkin('music.synths'), catalog, at('2026-10-05'));
  const spent = evaluate(after, {}, at('2026-10-05')).hobbies.find(hobby => hobby.id === 'music.synths');
  assert.equal(spent.charge, 0);
  assert.equal(spent.nextMultiplier, 1);
  assert.equal(spent.checkedInToday, true);
});

test('removing any entry never raises the total', () => {
  const state = journal([
    ['2026-09-01', 'music.synths'], ['2026-09-02', null], ['2026-09-05', 'music.synths', { note: 'x' }],
    ['2026-09-05', 'music.synths', { note: 'y' }], ['2026-09-20', 'music.synths'], ['2026-09-21', null], ['2026-10-03', 'music.synths'],
  ]);
  const now = at('2026-10-03');
  const whole = evaluate(state, {}, now).profileXP;
  for (const entry of state.journal) {
    const without = applyAction(state, { type: 'deleteEntry', id: entry.id }, catalog, now);
    assert.ok(evaluate(without, {}, now).profileXP <= whole, `removing ${entry.localDate} raised XP`);
  }
});

test('titles unlock from the journal and the compass, with honest dates', () => {
  const state = journal([['2026-10-01', 'music.synths'], ...[2, 3, 4, 5, 6, 7, 8].map(day => [`2026-10-0${day}`, null])]);
  const game = evaluate(state, {}, at('2026-10-08'));
  const title = id => game.titles.find(item => item.id === id);
  assert.equal(title('first-light').unlockedAt, state.journal[0].at);
  assert.equal(title('moonwatcher').unlockedAt, state.journal.at(-1).at);
  assert.equal(title('explorer').progressText, '1 of 10');
  assert.equal(title('honest-weather').progressText, null);
  assert.equal(title('compass-keeper').progressText, '0 of 5');
  const compass = Object.fromEntries(['a', 'b', 'c', 'd', 'e'].map((id, index) =>
    [`custom.${id}`, { leftOff: 'x', nextStep: '', blocker: '', updatedAt: `2026-10-0${index + 1}T10:00:00.000Z` }]));
  assert.equal(evaluate(state, { compass }, at('2026-10-08')).titles.find(item => item.id === 'compass-keeper').unlockedAt, '2026-10-05T10:00:00.000Z');
});

test('a return needs real time away', () => {
  const state = journal([...[1, 2, 3, 4, 5].map(day => [`2026-08-0${day}`, 'music.synths']), ['2026-08-25', 'music.synths']]);
  const game = evaluate(state, {}, at('2026-08-25'));
  // The 20 day gap is also a silence of the whole journal, so it is not counted against the hobby.
  assert.equal(game.returns.length, 0);
  const busy = journal([['2026-08-01', 'music.synths'], ...Array.from({ length: 19 }, (_, i) => [`2026-08-${String(i + 2).padStart(2, '0')}`, null]), ['2026-08-21', 'music.synths']]);
  const returned = evaluate(busy, {}, at('2026-08-21'));
  assert.equal(returned.returns.length, 1);
  assert.equal(returned.returns[0].gapDays, 20);
  assert.ok(returned.hobbies.find(hobby => hobby.id === 'music.synths').stars.includes('Homecomer'));
});

test('cycles count recorded days by week, weekday and month', () => {
  const state = journal([['2026-10-12', 'music.synths'], ['2026-10-12', null], ['2026-10-14', 'music.synths'], ['2026-10-19', 'music.synths'], ['2026-10-19', 'music.synths']]);
  const cycles = buildCycles(state, at('2026-10-21'));
  assert.equal(cycles.recordedDays, 3);
  assert.equal(cycles.calendar.length, 12);
  assert.equal(cycles.weekRecorded, 1);
  assert.equal(cycles.thisWeek[0].stops[0].label, state.nodes['music.synths'].label);
  assert.equal(cycles.thisWeek[2].today, true);
  assert.equal(cycles.thisWeek[3].future, true);
  assert.equal(cycles.weekdays[0].days, 2);
  assert.equal(cycles.weekdays[2].days, 1);
  assert.equal(cycles.months.at(-1).days, 3);
  assert.equal(cycles.months.length, 12);
  assert.equal(cycles.calendar.at(-2)[0].stops.length, 2);
  const rhythm = cycles.rhythms[0];
  assert.deepEqual([rhythm.days, rhythm.usualGap, rhythm.longestGap, rhythm.daysAway], [3, null, 5, 2]);
});

test('the CSV quotes text and defuses spreadsheet formulas', () => {
  const state = journal([['2026-10-12', 'music.synths', { note: '=SUM(A1), "quoted"\nline', trigger: 'Low energy' }]]);
  const lines = journalCsv(state, id => id).split('\r\n');
  assert.equal(lines[0], 'at_utc,local_date,kind,hobby,hobby_id,mood,trigger,note,locked');
  assert.ok(lines[1].includes('"\'=SUM(A1), ""quoted""\nline"'));
  assert.ok(lines[1].includes(',music.synths,curious,Low energy,'));
});

test('the compass saves beside the journal and never inside it', () => {
  const storage = memoryStorage();
  const extras = createExtras({ storage });
  assert.equal(extras.hasContent(), false);
  assert.equal(extras.setCompass('music.synths', { leftOff: '  Filter sweep  ', nextStep: '', blocker: '' }, at('2026-10-19')).saved, true);
  assert.equal(extras.get().compass['music.synths'].leftOff, 'Filter sweep');
  assert.equal(JSON.parse(storage.map.get(EXTRAS_KEY)).compass['music.synths'].leftOff, 'Filter sweep');
  assert.equal(createExtras({ storage }).get().compass['music.synths'].leftOff, 'Filter sweep');
  assert.equal(extras.setCompass('music.synths', { leftOff: 'x'.repeat(601), nextStep: '', blocker: '' }).ok, false);
  assert.equal(extras.setCompass('__proto__', { leftOff: 'x', nextStep: '', blocker: '' }).ok, false);
  extras.setCompass('music.synths', { leftOff: '', nextStep: ' ', blocker: '' });
  assert.equal(extras.hasContent(), false);
});

test('unreadable compass data is set aside, not overwritten', () => {
  const storage = memoryStorage([[EXTRAS_KEY, '{"schema":2,"compass":{}}']]);
  const extras = createExtras({ storage });
  assert.equal(extras.hasContent(), false);
  assert.equal(storage.map.get('hobbyorbit:extras:recovery'), '{"schema":2,"compass":{}}');
  assert.equal(validateExtras({ schema: 1, compass: { a: { leftOff: '', nextStep: '', blocker: '', updatedAt: '2026-10-19T12:00:00.000Z' } } }).ok, false);
});

test('a backup carries the compass, and one without it leaves the compass alone', () => {
  const storage = memoryStorage();
  const extras = createExtras({ storage });
  const store = createStore(catalog, { storage, extras });
  const plain = JSON.parse(store.exportBackup());
  assert.deepEqual(Object.keys(plain), ['format', 'version', 'exportedAt', 'state']);
  extras.setCompass('music.synths', { leftOff: 'Here', nextStep: 'There', blocker: '' }, at('2026-10-19'));
  const withCompass = store.exportBackup();
  assert.equal(JSON.parse(withCompass).extras.compass['music.synths'].nextStep, 'There');
  assert.equal(JSON.parse(withCompass).state.schema, 1);

  assert.equal(store.importBackup(JSON.stringify(plain)).ok, true);
  assert.equal(extras.get().compass['music.synths'].leftOff, 'Here');
  extras.setCompass('music.synths', { leftOff: '', nextStep: '', blocker: '' });
  assert.equal(store.importBackup(withCompass).ok, true);
  assert.equal(extras.get().compass['music.synths'].nextStep, 'There');
  const broken = JSON.parse(withCompass); broken.extras.compass['music.synths'].extra = 1;
  assert.equal(store.importBackup(JSON.stringify(broken)).ok, false);
});

test('a declared season doubles its hobbies, through ancestors, capped at triple', () => {
  const state = journal([['2026-10-01', 'music.synths'], ['2026-10-10', 'music.synths'], ['2026-10-11', 'music.synths'], ['2026-11-20', 'music.synths']]);
  const season = { id: 'season.a', title: 'Autumn of sound', hobbyIds: ['category.music'], startDate: '2026-10-05', endDate: '2026-10-31',
    createdAt: '2026-10-05T10:00:00.000Z', deletedAt: null };
  const game = evaluate(state, { seasons: [season] }, at('2026-11-20'));
  const totals = state.journal.map(entry => game.awards.get(entry.id).total);
  // Before the season: 10. Rested x2 and in season: capped at x3. Next day in season: x2. After it: rested only.
  assert.deepEqual(totals, [10, 30, 20, 20]);
  assert.match(describeAward(game.awards.get(state.journal[2].id)), /in season ×2 \(Autumn of sound\)/);
  assert.equal(game.titles.find(title => title.id === 'season-keeper').progressText, '2 of 10');
  assert.equal(game.activeSeasons.length, 0);
  assert.equal(game.pastSeasons, 1);
  const during = evaluate(state, { seasons: [season] }, at('2026-10-20'));
  assert.equal(during.activeSeasons[0].daysLeft, 11);
  assert.deepEqual(during.activeSeasons[0].hobbies, [state.nodes['category.music'].label]);
  assert.equal(during.hobbies.find(hobby => hobby.id === 'music.synths').inSeason, 'Autumn of sound');
});

test('a banner taken down keeps what it earned and stops earning', () => {
  const state = journal([['2026-10-10', 'music.synths'], ['2026-10-11', 'music.synths']]);
  const season = { id: 'season.a', title: 'Short', hobbyIds: ['music.synths'], startDate: '2026-10-05', endDate: '2026-10-31',
    createdAt: '2026-10-05T10:00:00.000Z', deletedAt: new Date(at('2026-10-10').getTime() + 3600000).toISOString() };
  const game = evaluate(state, { seasons: [season] }, at('2026-10-11'));
  assert.deepEqual(state.journal.map(entry => game.awards.get(entry.id).total), [20, 10]);
  assert.equal(game.activeSeasons.length, 0);
});

test('seasons are declared, ended and validated beside the journal', () => {
  const storage = memoryStorage([[EXTRAS_KEY, '{"schema":1,"compass":{}}']]);
  const extras = createExtras({ storage });
  assert.deepEqual(extras.get().seasons, []);
  assert.equal(extras.declareSeason({ title: ' ', hobbyIds: ['music.synths'], startDate: '2026-10-01', endDate: '2026-10-31' }).ok, false);
  assert.equal(extras.declareSeason({ title: 'S', hobbyIds: [], startDate: '2026-10-01', endDate: '2026-10-31' }).ok, false);
  assert.equal(extras.declareSeason({ title: 'S', hobbyIds: ['music.synths'], startDate: '2026-10-31', endDate: '2026-10-01' }).ok, false);
  assert.equal(extras.declareSeason({ title: 'S', hobbyIds: ['music.synths'], startDate: '2026-02-30', endDate: '2026-03-01' }).ok, false);
  assert.equal(extras.declareSeason({ title: ' Sound ', hobbyIds: ['music.synths'], startDate: '2026-10-01', endDate: '2026-10-31' }, at('2026-10-01')).saved, true);
  const [season] = extras.get().seasons;
  assert.equal(season.title, 'Sound');
  assert.equal(extras.hasContent(), true);
  assert.equal(createExtras({ storage }).get().seasons.length, 1);
  assert.equal(extras.endSeason(season.id, at('2026-10-02')).ok, true);
  assert.equal(extras.endSeason(season.id).ok, false);
  assert.ok(extras.get().seasons[0].deletedAt);
});

test('the year in orbit counts one calendar year and nothing private', () => {
  const state = journal([
    ['2025-12-30', 'music.synths', { note: 'last year' }],
    ['2026-01-02', 'music.synths'], ['2026-01-03', 'music.synths'], ['2026-01-03', 'music.pedals'],
    ['2026-03-10', null], ['2026-06-01', 'music.synths', { note: 'a private note' }], ['2026-06-01', 'music.synths'],
  ]);
  const now = at('2026-12-27');
  const game = evaluate(state, {}, now);
  assert.deepEqual(journalYears(state, now), [2026, 2025]);
  const year = buildYear(state, game, 2026, now);
  assert.equal(year.checkins, 6);
  assert.equal(year.days, 4);
  assert.equal(year.restDays, 1);
  assert.equal(year.hobbiesTouched, 2);
  assert.equal(year.newHobbies, 1, 'music was already known in 2025');
  assert.equal(year.hobbies[0].days, 3);
  assert.deepEqual(year.monthDays.slice(0, 6), [2, 0, 1, 0, 0, 1]);
  assert.equal(year.busiestMonth, 'January');
  assert.equal(year.returns, 1, 'music after five months away');
  assert.equal(year.xp + buildYear(state, game, 2025, now).xp, game.profileXP);
  assert.ok(!JSON.stringify(year).includes('private note'));
  assert.equal(buildYear(state, game, 2024, now).days, 0);
});

test('a spin can be narrowed to what fits the time and energy you have', () => {
  const state = createInitialState(catalog);
  const marks = { 'music.synths': { time: 'long', energy: 'high' }, 'music.pedals': { time: 'short', energy: 'low' } };
  assert.equal(fits(marks['music.synths'], { time: 'short', energy: '' }), 'no');
  assert.equal(fits(marks['music.pedals'], { time: 'short', energy: 'low' }), 'yes');
  assert.equal(fits(marks['music.pedals'], { time: 'long', energy: 'high' }), 'yes', 'asking for less always fits');
  assert.equal(fits(undefined, { time: 'short', energy: '' }), 'maybe');
  assert.equal(fits({ time: 'short', energy: '' }, { time: '', energy: 'low' }), 'maybe');
  assert.equal(describeFit(marks['music.pedals']), 'A few minutes, low energy');

  const inside = spinPool(state, marks, 'category.music', { time: 'short', energy: 'low' });
  assert.ok(inside.filtering);
  assert.ok(inside.ids.includes('music.pedals') && !inside.ids.includes('music.synths'));
  assert.equal(inside.maybe, inside.ids.length - 1, 'unmarked hobbies stay in as a maybe');

  const open = spinPool(state, marks, null, { time: '', energy: '' });
  assert.equal(open.ids.length, state.rootIds.length);
  // A category drops out only when everything inside it is marked and none fits.
  const all = Object.fromEntries(state.nodes['category.music'].children.map(id => [id, { time: 'long', energy: 'high' }]));
  assert.ok(!spinPool(state, all, null, { time: 'short', energy: '' }).ids.includes('category.music'));
});

test('fit marks are saved beside the journal and leave no trace when cleared', () => {
  const storage = memoryStorage();
  const extras = createExtras({ storage });
  assert.ok(extras.setFit('music.synths', { time: 'long', energy: '' }).saved);
  assert.equal(JSON.parse(storage.map.get(EXTRAS_KEY)).fit['music.synths'].time, 'long');
  assert.ok(extras.hasContent());
  assert.equal(createExtras({ storage }).get().fit['music.synths'].time, 'long');
  assert.equal(extras.setFit('music.synths', { time: 'soon', energy: '' }).ok, false);
  extras.setFit('music.synths', { time: '', energy: '' });
  assert.ok(!Object.hasOwn(JSON.parse(storage.map.get(EXTRAS_KEY)), 'fit'), 'data without marks stays readable by an older copy of the site');
  assert.equal(validateExtras({ schema: 1, compass: {}, seasons: [], fit: { 'music.synths': { time: '', energy: '', updatedAt: '2026-12-27T12:00:00.000Z' } } }).ok, false);
});

test('a pasted list becomes hobby names', () => {
  const list = parseHobbyList('- Watercolor\n2. Bouldering\n[x] Sourdough, chess;  Bird   watching\n\n* watercolor\n• Synths', ['Chess']);
  assert.deepEqual(list.names, ['Watercolor', 'Bouldering', 'Sourdough', 'Bird watching', 'Synths']);
  assert.equal(list.duplicates, 2, 'one already on the wheel, one repeated');
  const many = parseHobbyList(Array.from({ length: 50 }, (_, i) => `Hobby ${i}`).join('\n'));
  assert.equal(many.names.length, PASTE_MAX);
  assert.equal(many.dropped, 10);
  const long = parseHobbyList('x'.repeat(200));
  assert.equal(long.names[0].length, 80);
  assert.equal(long.shortened, 1);
  assert.deepEqual(parseHobbyList('  \n ,, ').names, []);
  // Every name passes the model as a custom hobby.
  let state = createInitialState(catalog);
  for (const label of list.names) state = applyAction(state, { type: 'addCustom', parentId: null, label, icon: 'hobby', color: '#fca5a5' }, catalog, at('2026-12-27'));
  assert.equal(state.rootIds.length, createInitialState(catalog).rootIds.length + 5);
});

test('the hobby menu groups marked hobbies by the time they ask', () => {
  const state = createInitialState(catalog);
  const menu = buildMenu(state, { 'music.synths': { time: 'long', energy: 'high' }, 'music.pedals': { time: 'short', energy: '' },
    'music.modular': { time: '', energy: 'low' }, 'gone.hobby': { time: 'short', energy: '' } });
  assert.equal(menu.count, 2, 'a mark without a time, or for a hobby off the wheel, is not on the menu');
  assert.deepEqual(menu.courses.map(course => course.items.map(item => item.id)), [['music.pedals'], [], ['music.synths']]);
  assert.equal(buildMenu(state, {}).count, 0);
});
