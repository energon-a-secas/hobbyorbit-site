// The Progress view and the "today" strip above the wheel. Every number comes
// from js/progress.js and js/cycles.js; this file only draws them.
import { describeAward } from './progress.js';
import { dayLabel } from './cycles.js';
import { byId, el, button, iconBadge, dateLabel, emptyState } from './ui-dom.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function meter(value, label) {
  const bar = el('div', 'meter');
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(Math.round(value * 100)));
  bar.setAttribute('aria-label', label);
  const fill = el('span', 'meter-fill');
  fill.style.width = `${Math.round(value * 100)}%`;
  bar.append(fill);
  return bar;
}

function awayText(days) {
  if (days === null) return '';
  if (days === 0) return 'today';
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

const multiplier = (value) => `×${Number(value.toFixed(1))}`;

function card(title, className = '') {
  const node = el('section', `today-card ${className}`.trim());
  node.append(el('p', 'eyebrow', title));
  return node;
}

export function renderToday(state, compass, game, cycles) {
  const region = byId('today-strip');
  const level = card('Your orbit');
  level.append(el('strong', 'today-figure', `Level ${game.level}`),
    meter(game.into / game.span, `Level ${game.level}: ${game.into} of ${game.span} XP`),
    el('p', 'muted', game.checkins ? `${game.span - game.into} XP to level ${game.level + 1}` : 'Your first check-in starts it.'),
    button('See progress', 'open-view', 'btn btn--quiet today-link', 'progress'));

  const week = card('This week');
  const dots = el('ol', 'week-dots');
  cycles.thisWeek.forEach((cell, index) => {
    const dot = el('li', `week-dot${cell.today ? ' is-today' : ''}${cell.future ? ' is-future' : ''}`);
    const names = cell.stops.map(stop => stop.label).join(', ');
    const mark = el('span', 'week-mark');
    if (cell.stops.length) {
      mark.classList.add('is-recorded');
      if (cell.stops[0].color) mark.style.setProperty('--hobby-color', cell.stops[0].color);
    }
    const letter = el('span', 'week-letter', cycles.weekdays[index].label.slice(0, 1));
    letter.setAttribute('aria-hidden', 'true');
    const text = el('span', 'visually-hidden', `${cycles.weekdays[index].label}: ${names || (cell.future ? 'still ahead' : 'nothing recorded')}`);
    dot.append(mark, letter, text);
    dots.append(dot);
  });
  week.append(dots, el('p', 'muted', cycles.weekRecorded
    ? `${plural(cycles.weekRecorded, 'day')} recorded. No schedule to keep.` : 'Nothing recorded yet this week. That is fine.'),
  button('See your cycles', 'open-view', 'btn btn--quiet today-link', 'patterns'));

  const rested = card('Rested glow');
  const glowing = game.hobbies.filter(hobby => hobby.charge > 0 && hobby.onWheel).sort((a, b) => b.charge - a.charge || b.xp - a.xp)[0];
  if (glowing) {
    const line = el('div', 'today-hobby');
    line.append(iconBadge(glowing, 20), el('strong', '', glowing.label));
    rested.append(line, meter(glowing.charge, `${glowing.label} is ${Math.round(glowing.charge * 100)}% rested`),
      el('p', 'muted', `Away ${plural(glowing.daysAway, 'day')}. Its next check-in earns ${multiplier(glowing.nextMultiplier)}.`));
  } else {
    rested.append(el('p', 'muted', 'Time away charges a hobby, up to double XP after a week. Nothing is charged right now.'));
  }

  const note = card('Compass');
  const current = state.current;
  const kept = current && Object.hasOwn(compass, current.id) ? compass[current.id] : null;
  if (!current) {
    note.append(el('p', 'muted', 'Check in with a hobby to leave yourself a note: where you left off, and what comes next.'));
  } else {
    const line = el('div', 'today-hobby');
    line.append(iconBadge(current, 20), el('strong', '', current.label));
    note.append(line);
    if (kept) {
      const list = el('dl', 'compass-brief');
      [['Next', kept.nextStep], ['Left off', kept.leftOff], ['Blocker', kept.blocker]].forEach(([term, text]) => {
        if (text) list.append(el('dt', '', term), el('dd', '', text));
      });
      note.append(list);
    } else note.append(el('p', 'muted', 'No note yet. Where did you leave it?'));
    note.append(button(kept ? 'Edit compass' : 'Write a note', 'compass', 'btn btn--quiet today-link', current.id));
  }
  region.replaceChildren(level, week, rested, note);
}

function hobbyRow(hobby, compass) {
  const row = el('li', 'progress-row');
  const body = el('div', 'progress-body');
  const heading = el('div', 'progress-heading');
  heading.append(el('strong', '', hobby.label), el('span', 'tag', `${hobby.rank} · Level ${hobby.level}`));
  if (hobby.charge > 0) heading.append(el('span', 'tag tag--glow', `Rested ${multiplier(hobby.nextMultiplier)}`));
  if (!hobby.onWheel) heading.append(el('span', 'muted', 'No longer on the wheel'));
  body.append(heading, meter(hobby.into / hobby.span, `${hobby.label}: ${hobby.into} of ${hobby.span} XP in level ${hobby.level}`));
  const facts = [`${hobby.xp} XP`, plural(hobby.days, 'day'), `last ${awayText(hobby.daysAway)}`];
  body.append(el('p', 'muted', facts.join(' · ')));
  if (hobby.stars.length) body.append(el('p', 'progress-stars', hobby.stars.join(' · ')));
  const kept = Object.hasOwn(compass, hobby.id) ? compass[hobby.id] : null;
  if (kept?.nextStep) body.append(el('p', 'progress-next', `Next: ${kept.nextStep}`));
  const edit = button(kept ? 'Compass' : 'Add compass', 'compass', 'btn btn--quiet', hobby.id);
  edit.setAttribute('aria-label', `${kept ? 'Edit' : 'Add'} the compass for ${hobby.label}`);
  row.append(iconBadge(hobby), body, edit);
  return row;
}

function titleCard(title) {
  const item = el('li', `title-card${title.unlockedAt ? ' is-earned' : ''}`);
  item.append(el('strong', '', title.name), el('p', 'muted', title.detail));
  if (title.unlockedAt) item.append(el('p', 'title-date', `Earned ${dateLabel(title.unlockedAt, false)}`));
  else if (title.progressText) {
    item.append(meter(title.progress, `${title.name}: ${title.progressText}`), el('p', 'title-date', title.progressText));
  } else item.append(el('p', 'title-date', 'Not yet'));
  return item;
}

export function renderProgress(state, compass, game) {
  const region = byId('progress-content');
  region.replaceChildren();
  const summary = el('section', 'progress-summary');
  const figure = el('div', 'progress-level');
  figure.append(el('p', 'eyebrow', 'Your orbit'), el('strong', 'progress-figure', `Level ${game.level}`), el('p', 'muted', `${game.profileXP} XP in all`));
  const detail = el('div', 'progress-detail');
  detail.append(meter(game.into / game.span, `Level ${game.level}: ${game.into} of ${game.span} XP`),
    el('p', 'muted', `${game.into} of ${game.span} XP toward level ${game.level + 1}`),
    el('p', 'muted', [plural(game.checkins, 'check-in'), `${plural(game.hobbiesTried, 'hobby', 'hobbies')} tried`,
      plural(game.restDays, 'rest day'), plural(game.returns.length, 'return')].join(' · ')));
  summary.append(figure, detail);
  region.append(summary);

  if (!game.checkins) {
    region.append(emptyState('Nothing to count yet.', 'Progress is worked out from your journal, so it starts with your first check-in. A hobby earns once per day, rest earns too, and time away makes the next visit worth more.', button('Make a check-in', 'go-checkin', 'btn btn--primary')));
  } else {
    const recent = el('section', 'progress-section');
    recent.append(el('h3', '', 'What your last check-ins earned'));
    const list = el('ol', 'award-list');
    state.journal.filter(entry => entry.kind === 'checkin').slice(-5).reverse().forEach((entry) => {
      const item = el('li');
      const name = el('div', 'award-name');
      name.append(el('strong', '', entry.hobby?.label || 'Rest'), el('span', 'muted', dayLabel(entry.localDate)));
      item.append(name, el('span', 'award-text', describeAward(game.awards.get(entry.id))));
      list.append(item);
    });
    recent.append(list);
    region.append(recent);

    const recorded = game.hobbies.filter(hobby => hobby.checkins > 0).sort((a, b) => b.xp - a.xp || (a.label < b.label ? -1 : 1));
    const hobbies = el('section', 'progress-section');
    hobbies.append(el('h3', '', 'Your hobbies'), el('p', 'muted', 'Each hobby has its own level. Ranks go Stardust, Comet, Moon, Planet, Star, Nova.'));
    if (recorded.length) {
      const rows = el('ul', 'progress-list');
      recorded.forEach(hobby => rows.append(hobbyRow(hobby, compass)));
      hobbies.append(rows);
    } else hobbies.append(el('p', 'muted', 'Only rest so far. Rest counts, and a hobby will appear here with its first check-in.'));
    const waiting = game.hobbies.filter(hobby => hobby.checkins === 0 && hobby.leaf).length;
    if (waiting) hobbies.append(el('p', 'field-hint', `${plural(waiting, 'hobby', 'hobbies')} on your wheel ${waiting === 1 ? 'has' : 'have'} no check-in yet. There is no hurry.`));
    region.append(hobbies);
  }

  const titles = el('section', 'progress-section');
  const earned = game.titles.filter(title => title.unlockedAt).length;
  titles.append(el('h3', '', 'Titles'), el('p', 'muted', `${earned} of ${game.titles.length} earned. A title names something you did. None expires and none needs days in a row.`));
  const grid = el('ul', 'title-grid');
  [...game.titles].sort((a, b) => Number(Boolean(b.unlockedAt)) - Number(Boolean(a.unlockedAt))).forEach(title => grid.append(titleCard(title)));
  titles.append(grid);

  const rules = el('details', 'progress-rules');
  rules.append(el('summary', '', 'How XP is counted'));
  const points = el('ul');
  ['A hobby earns 10 XP the first time you check in with it on a day. More taps the same day earn nothing.',
    'A note adds 2 XP, once per hobby per day.',
    'A day of rest earns 6 XP. Resting is a valid state.',
    'Time away charges a hobby: from 2 days, up to double XP after 7. Days you logged rest count twice.',
    'Nothing is stored. Every number is worked out again from your journal, so deleting an entry removes what it earned.',
    'The Kurukuru iPhone app uses the same rules and adds seasons and sightings, so the same journal can show more there.',
  ].forEach(text => points.append(el('li', '', text)));
  rules.append(points);
  region.append(titles, rules);
}
