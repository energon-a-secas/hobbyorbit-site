// The Cycles lenses at the top of Patterns: a calendar of recorded days,
// weekdays, months and each hobby's rhythm. Counts only, in the past tense.
import { dayLabel } from './cycles.js';
import { el } from './ui-dom.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function calendarSection(cycles) {
  const section = el('section', 'cycle-section');
  const recorded = cycles.calendar.flat().filter(cell => cell.stops.length).length;
  section.append(el('h3', '', 'The last twelve weeks'),
    el('p', 'muted', `${plural(recorded, 'day')} with a check-in. Each square is a day, colored by the hobby recorded first; rest is grey.`));
  const scroller = el('div', 'calendar-scroll');
  const grid = el('table', 'calendar-grid');
  const caption = el('caption', 'visually-hidden', 'Recorded days in the last twelve weeks, one column per week');
  grid.append(caption);
  const body = el('tbody');
  cycles.weekdays.forEach((weekday, row) => {
    const line = el('tr');
    const head = el('th', '', weekday.label.slice(0, 3));
    head.scope = 'row';
    line.append(head);
    cycles.calendar.forEach((week) => {
      const cell = week[row];
      const td = el('td', `calendar-cell${cell.today ? ' is-today' : ''}${cell.future ? ' is-future' : ''}`);
      const names = cell.stops.map(stop => stop.label).join(', ');
      if (cell.stops.length) {
        td.classList.add(cell.stops[0].id === null ? 'is-rest' : 'is-recorded');
        if (cell.stops[0].color) td.style.setProperty('--hobby-color', cell.stops[0].color);
        if (cell.stops.length > 1) td.classList.add('is-many');
      }
      const text = cell.future ? '' : `${dayLabel(cell.localDate)}: ${names || 'nothing recorded'}`;
      td.title = text;
      td.append(el('span', 'visually-hidden', text));
      line.append(td);
    });
    body.append(line);
  });
  grid.append(body);
  scroller.append(grid);
  section.append(scroller);
  return section;
}

function barList(items, max, describe) {
  const list = el('ul', 'bar-list');
  items.forEach((item) => {
    const row = el('li');
    const bar = el('span', 'bar-track');
    const fill = el('span', 'bar-fill');
    fill.style.width = max ? `${Math.round(item.days / max * 100)}%` : '0%';
    bar.append(fill); bar.setAttribute('aria-hidden', 'true');
    row.append(el('span', 'bar-label', item.label), bar, el('strong', '', String(item.days)));
    const extra = describe?.(item);
    if (extra) row.append(el('span', 'bar-note muted', extra));
    list.append(row);
  });
  return list;
}

function rhythmSection(cycles) {
  const section = el('section', 'cycle-section');
  section.append(el('h3', '', 'Each hobby’s rhythm'),
    el('p', 'muted', 'How your recorded days with a hobby were spaced. A usual gap needs at least four days on record.'));
  const scroller = el('div', 'calendar-scroll');
  const table = el('table', 'rhythm-table');
  const head = el('tr');
  ['Hobby', 'Days', 'Usual gap', 'Longest gap', 'Last recorded'].forEach((label) => {
    const th = el('th', '', label); th.scope = 'col'; head.append(th);
  });
  const thead = el('thead'); thead.append(head);
  const body = el('tbody');
  cycles.rhythms.forEach((rhythm) => {
    const row = el('tr');
    const name = el('th'); name.scope = 'row';
    const swatch = el('span', 'rhythm-swatch');
    if (rhythm.color) swatch.style.setProperty('--hobby-color', rhythm.color);
    name.append(swatch, document.createTextNode(rhythm.label));
    const gap = rhythm.usualGap === null ? 'Not yet' : plural(Number(rhythm.usualGap.toFixed(1)), 'day');
    const away = rhythm.daysAway === 0 ? 'today' : rhythm.daysAway === 1 ? 'yesterday' : `${rhythm.daysAway} days ago`;
    row.append(name, el('td', '', String(rhythm.days)), el('td', '', gap),
      el('td', '', rhythm.longestGap === null ? 'Not yet' : plural(rhythm.longestGap, 'day')), el('td', '', away));
    body.append(row);
  });
  table.append(thead, body);
  scroller.append(table);
  section.append(scroller);
  return section;
}

export function renderCycles(cycles) {
  const region = el('div', 'cycles');
  const pair = el('div', 'cycle-pair');
  const weekdays = el('section', 'cycle-section');
  weekdays.append(el('h3', '', 'Days of the week'), el('p', 'muted', 'Days with at least one check-in, by weekday.'),
    barList(cycles.weekdays, cycles.weekdayMax));
  const months = el('section', 'cycle-section');
  months.append(el('h3', '', 'Month by month'), el('p', 'muted', 'Recorded days in each of the last twelve months, with what you recorded most.'),
    barList(cycles.months, cycles.monthMax, month => month.top.map(item => item.label).join(', ')));
  pair.append(weekdays, months);
  region.append(calendarSection(cycles), pair);
  if (cycles.rhythms.length) region.append(rhythmSection(cycles));
  return region;
}
