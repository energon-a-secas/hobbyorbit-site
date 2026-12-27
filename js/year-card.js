// The year in orbit as a picture: the same promise as the orbit card. Counts
// only, drawn on this device, shown in full before anything leaves.
import { W, FONT, INK, SOFT, CORAL, bar, fit, backdrop, openCardDialog } from './share-card.js';
import { buildYear, journalYears, MONTH_NAMES } from './year.js';
import { el } from './ui-dom.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function drawYearCard(canvas, year, { names = true } = {}) {
  const c = backdrop(canvas);
  c.fillStyle = CORAL; c.font = `600 30px ${FONT}`;
  c.fillText('MY YEAR IN ORBIT', 80, 130);
  c.fillStyle = INK; c.font = `700 170px ${FONT}`;
  c.fillText(String(year.year), 70, 310);
  c.fillStyle = SOFT; c.font = `400 36px ${FONT}`;
  c.fillText(`${plural(year.days, 'day')} recorded · ${plural(year.hobbiesTouched, 'hobby', 'hobbies')} · ${plural(year.restDays, 'rest day')}`, 80, 372);

  // Twelve months, each as tall as its recorded days.
  const left = 80; const base = 600; const step = (W - 160) / 12;
  year.monthDays.forEach((count, month) => {
    const height = year.monthMax ? Math.round(150 * count / year.monthMax) : 0;
    c.fillStyle = 'rgba(255,255,255,.12)'; c.beginPath(); c.roundRect(left + month * step + 8, base - 150, step - 16, 150, 10); c.fill();
    if (height) { c.fillStyle = CORAL; c.beginPath(); c.roundRect(left + month * step + 8, base - Math.max(10, height), step - 16, Math.max(10, height), 10); c.fill(); }
    c.fillStyle = SOFT; c.font = `400 24px ${FONT}`; c.textAlign = 'center';
    c.fillText(MONTH_NAMES[month].slice(0, 1), left + month * step + step / 2, base + 36);
  });
  c.textAlign = 'left';

  let y = 730;
  c.fillStyle = SOFT; c.font = `600 28px ${FONT}`;
  c.fillText('MOST DAYS WITH', 80, y);
  y += 62;
  const top = year.hobbies.slice(0, 3);
  top.forEach((hobby, index) => {
    c.fillStyle = hobby.color; c.beginPath(); c.arc(98, y - 14, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = INK; c.font = `600 44px ${FONT}`;
    c.fillText(fit(c, names ? hobby.label : `Hobby ${index + 1}`, 600), 140, y);
    c.fillStyle = SOFT; c.font = `400 30px ${FONT}`; c.textAlign = 'right';
    c.fillText(plural(hobby.days, 'day'), W - 80, y - 4);
    c.textAlign = 'left';
    bar(c, 140, y + 22, W - 220, hobby.days / top[0].days, hobby.color);
    y += 108;
  });

  const lines = yearLines(year, names);
  c.fillStyle = INK; c.font = `400 32px ${FONT}`;
  lines.slice(0, 4).forEach((line, index) => c.fillText(fit(c, line, W - 160), 80, 1090 + index * 46));
  c.fillStyle = CORAL; c.font = `600 32px ${FONT}`;
  c.fillText('hobbyorbit.neorgon.com', 80, 1282);
}

/** The year's sentences, in the order they matter. Shared by the card and its label. */
export function yearLines(year, names = true) {
  const lines = [];
  if (year.returns) lines.push(`Came back to a hobby ${plural(year.returns, 'time')} after real time away.`);
  if (year.longestReturn && names) lines.push(`The longest way home: ${year.longestReturn.label}, after ${plural(year.longestReturn.gapDays, 'day')}.`);
  if (year.newHobbies) lines.push(`${plural(year.newHobbies, 'hobby', 'hobbies')} tried for the first time.`);
  if (year.busiestMonth) lines.push(`${year.busiestMonth} was the fullest month. ${year.xp} XP earned.`);
  if (year.titles.length) lines.push(`${plural(year.titles.length, 'title')} earned: ${year.titles.slice(0, 3).join(', ')}.`);
  return lines;
}

export function openYearCard(ctx) {
  const state = ctx.store.getState();
  const { game } = ctx.insight();
  const years = journalYears(state);
  if (!years.length) return;
  const pick = el('select'); pick.id = 'year-pick';
  years.forEach((value) => { const option = el('option', '', String(value)); option.value = String(value); pick.append(option); });
  const label = el('label', 'field-label', 'Year'); label.htmlFor = pick.id;
  const field = el('div', 'field year-field'); field.append(label, pick);
  const dialog = openCardDialog({
    title: 'Your year in orbit', filename: () => `my-year-in-orbit-${pick.value}.png`, saved: 'Your year in orbit was downloaded.',
    controls: years.length > 1 ? [field] : [],
    draw(canvas, names) {
      const year = buildYear(state, game, Number(pick.value));
      drawYearCard(canvas, year, { names });
      const top = year.hobbies.slice(0, 3);
      return `A card that reads: my year in orbit, ${year.year}. ${plural(year.days, 'day')} recorded, ${plural(year.hobbiesTouched, 'hobby', 'hobbies')}, ${plural(year.restDays, 'rest day')}. ${names ? `Most days with ${top.map(hobby => `${hobby.label}, ${plural(hobby.days, 'day')}`).join('; ')}. ` : ''}${yearLines(year, names).join(' ')}`;
    },
  });
  pick.addEventListener('change', dialog.repaint);
}
