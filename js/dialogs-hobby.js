// One hobby at a glance: its level, how its days were spaced, its stars, the
// compass and the last things written about it.
import { dialogShell } from './dialogs.js';
import { STARS } from './progress.js';
import { dayLabel } from './cycles.js';
import { TIME, ENERGY } from './fit.js';
import { el, button, iconBadge, dateLabel, moodLabel, announce } from './ui-dom.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

function fact(list, term, value) {
  const pair = el('div');
  pair.append(el('dt', '', term), el('dd', '', value));
  list.append(pair);
}

export function openHobby(ctx, hobbyId) {
  const state = ctx.store.getState();
  const { game, cycles, compass } = ctx.insight();
  const hobby = game.hobbies.find(item => item.id === hobbyId);
  if (!hobby) { announce('That hobby is no longer here.', true); return; }
  const modal = dialogShell(hobby.label, true);
  const head = el('div', 'hobby-head');
  const words = el('div', 'hobby-head-copy');
  words.append(el('strong', '', `${hobby.rank} · Level ${hobby.level}`),
    el('p', 'muted', hobby.checkins ? `${hobby.into} of ${hobby.span} XP toward level ${hobby.level + 1} · ${hobby.xp} XP in all` : 'No check-in yet. Its first one starts it.'));
  const bar = el('div', 'meter'); const fill = el('span', 'meter-fill');
  fill.style.width = `${Math.round(hobby.into / hobby.span * 100)}%`;
  bar.setAttribute('aria-hidden', 'true'); bar.append(fill); words.append(bar);
  head.append(iconBadge(hobby, 28), words);
  modal.body.append(head);

  const tags = el('div', 'journal-tags');
  if (hobby.inSeason) tags.append(el('span', 'tag tag--glow', `In season ×2: ${hobby.inSeason}`));
  if (hobby.charge > 0) tags.append(el('span', 'tag tag--glow', `Rested ×${Number((1 + hobby.charge).toFixed(1))}`));
  if (hobby.checkedInToday) tags.append(el('span', 'tag', 'Recorded today'));
  if (!hobby.onWheel) tags.append(el('span', 'tag', 'No longer on the wheel'));
  if (tags.children.length) modal.body.append(tags);

  if (hobby.checkins) {
    const rhythm = cycles.rhythms.find(item => item.id === hobbyId);
    const returns = game.returns.filter(item => item.hobbyId === hobbyId);
    const facts = el('dl', 'hobby-facts');
    fact(facts, 'Days recorded', String(hobby.days));
    fact(facts, 'First', dateLabel(hobby.firstAt, false));
    fact(facts, 'Last', hobby.daysAway === 0 ? 'Today' : hobby.daysAway === 1 ? 'Yesterday' : `${hobby.daysAway} days ago`);
    fact(facts, 'Usual gap', rhythm?.usualGap == null ? 'Not yet' : plural(Number(rhythm.usualGap.toFixed(1)), 'day'));
    fact(facts, 'Longest gap', rhythm?.longestGap == null ? 'Not yet' : plural(rhythm.longestGap, 'day'));
    fact(facts, 'Returns', returns.length ? `${returns.length}, the longest after ${plural(Math.max(...returns.map(item => item.gapDays)), 'day')}` : 'None yet');
    modal.body.append(facts);
  }

  const stars = el('section', 'hobby-block');
  stars.append(el('h3', '', 'Stars'));
  const starList = el('ul', 'star-list');
  STARS.forEach((star) => {
    const lit = hobby.stars.includes(star.name);
    const item = el('li', lit ? 'is-lit' : '');
    item.append(el('strong', '', star.name), el('span', 'muted', lit ? `Lit. ${star.detail}` : star.detail));
    starList.append(item);
  });
  stars.append(starList);
  modal.body.append(stars);

  const kept = Object.hasOwn(compass, hobbyId) ? compass[hobbyId] : null;
  const note = el('section', 'hobby-block');
  note.append(el('h3', '', 'Compass'));
  if (kept) {
    const list = el('dl', 'hobby-facts hobby-facts--wide');
    [['Left off', kept.leftOff], ['Next step', kept.nextStep], ['Blocker', kept.blocker]].forEach(([term, text]) => { if (text) fact(list, term, text); });
    note.append(list);
  } else note.append(el('p', 'muted', 'Nothing written yet. A line about where you left it makes coming back easier.'));
  const editCompass = button(kept ? 'Edit compass' : 'Write a note', null, 'btn btn--secondary');
  editCompass.addEventListener('click', () => { modal.close(); ctx.openCompass(hobbyId); });
  note.append(editCompass);
  modal.body.append(note);

  if (hobby.onWheel && hobby.leaf) {
    const mark = ctx.extras.get().fit?.[hobbyId] ?? { time: '', energy: '' };
    const asks = el('section', 'hobby-block');
    asks.append(el('h3', '', 'What it asks'), el('p', 'muted', 'The least it needs to be worth starting. The wheel can then draw only from what fits the time and energy you have.'));
    const row = el('div', 'spin-fit');
    const status = el('p', 'field-hint'); status.setAttribute('role', 'status');
    const picks = {};
    [['time', 'Time', TIME], ['energy', 'Energy', ENERGY]].forEach(([key, name, options]) => {
      const select = el('select'); select.id = `fit-${key}`;
      [['', 'Not marked'], ...options].forEach(([value, text]) => { const item = el('option', '', text); item.value = value; select.append(item); });
      select.value = mark[key];
      const label = el('label', '', name); label.htmlFor = select.id;
      const field = el('div', 'field'); field.append(label, select);
      row.append(field); picks[key] = select;
      select.addEventListener('change', () => {
        const result = ctx.extras.setFit(hobbyId, { time: picks.time.value, energy: picks.energy.value });
        status.textContent = !result.ok ? result.error : result.saved ? 'Saved on this device.' : 'Kept for now, but this browser could not save it.';
      });
    });
    asks.append(row, status);
    modal.body.append(asks);
  }

  const entries = state.journal.filter(entry => entry.kind === 'checkin' && entry.hobby?.id === hobbyId).slice(-5).reverse();
  if (entries.length) {
    const recent = el('section', 'hobby-block');
    recent.append(el('h3', '', 'Last check-ins'));
    const list = el('ol', 'hobby-entries');
    entries.forEach((entry) => {
      const item = el('li');
      item.append(el('strong', '', dayLabel(entry.localDate)), el('span', 'tag', moodLabel(entry.mood)));
      if (entry.trigger) item.append(el('span', 'trigger-tag', entry.trigger));
      if (entry.note) item.append(el('p', 'journal-note', entry.note));
      list.append(item);
    });
    recent.append(list);
    modal.body.append(recent);
  }

  if (hobby.onWheel) {
    const go = button('Check in with this', null, 'btn btn--primary');
    go.addEventListener('click', () => { modal.close(); ctx.startCheckin(hobbyId); });
    modal.footer.append(go);
  }
  modal.show();
}
