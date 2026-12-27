// A picture of your orbit to share: level, the hobbies that travelled furthest
// and this week's days. It is drawn on this device from numbers already on
// Progress. Notes, triggers and moods never appear on it, and the person sees
// the exact image before anything leaves.
import { dialogShell } from './dialogs.js';
import { downloadBlob } from './neorgon-dom.js';
import { el, button, announce } from './ui-dom.js';

export const W = 1080; export const H = 1350;
export const FONT = "'Avenir Next', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
export const INK = '#f9f9f9'; export const SOFT = 'rgba(255,255,255,.62)'; const TRACK = 'rgba(255,255,255,.12)'; export const CORAL = '#fca5a5';

export function bar(c, x, y, width, value, color) {
  c.fillStyle = TRACK; c.beginPath(); c.roundRect(x, y, width, 14, 7); c.fill();
  c.fillStyle = color; c.beginPath(); c.roundRect(x, y, Math.max(14, width * value), 14, 7); c.fill();
}

export function fit(c, text, max) {
  if (c.measureText(text).width <= max) return text;
  let cut = text;
  while (cut.length > 1 && c.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

/** Sizes the canvas and paints the night sky every card shares. */
export function backdrop(canvas) {
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d');
  const sky = c.createLinearGradient(0, 0, W, H);
  sky.addColorStop(0, '#0b1030'); sky.addColorStop(0.55, '#040714'); sky.addColorStop(1, '#1d0f24');
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  // A fixed scatter of stars: the same card every time, never random.
  c.fillStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 70; i += 1) {
    const x = (i * 331 + 97) % W; const y = (i * 587 + 211) % H;
    c.beginPath(); c.arc(x, y, i % 7 === 0 ? 2.4 : 1.2, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(252,165,165,.28)'; c.lineWidth = 2;
  [300, 430, 560].forEach((radius) => { c.beginPath(); c.ellipse(W - 120, 140, radius, radius * 0.42, -0.5, 0, Math.PI * 2); c.stroke(); });

  c.textBaseline = 'alphabetic';
  return c;
}

/** Draws the card. `names` false replaces hobby names with their ranks. */
export function drawOrbitCard(canvas, game, cycles, { names = true } = {}) {
  const c = backdrop(canvas);
  c.fillStyle = CORAL; c.font = `600 30px ${FONT}`;
  c.fillText('MY HOBBY ORBIT', 80, 130);
  c.fillStyle = INK; c.font = `700 150px ${FONT}`;
  c.fillText(`Level ${game.level}`, 74, 300);
  c.fillStyle = SOFT; c.font = `400 36px ${FONT}`;
  const days = new Set(cycles.calendar.flat().filter(cell => cell.stops.length).map(cell => cell.day)).size;
  c.fillText(`${game.profileXP} XP · ${game.hobbiesTried} ${game.hobbiesTried === 1 ? 'hobby' : 'hobbies'} tried · ${game.restDays} rest ${game.restDays === 1 ? 'day' : 'days'}`, 80, 362);
  bar(c, 80, 400, W - 160, game.into / game.span, CORAL);

  const top = game.hobbies.filter(hobby => hobby.checkins > 0).sort((a, b) => b.xp - a.xp).slice(0, 4);
  let y = 520;
  c.fillStyle = SOFT; c.font = `600 28px ${FONT}`;
  c.fillText(top.length ? 'FURTHEST TRAVELLED' : 'JUST STARTING OUT', 80, y);
  y += 64;
  top.forEach((hobby, index) => {
    c.fillStyle = hobby.color; c.beginPath(); c.arc(98, y - 14, 18, 0, Math.PI * 2); c.fill();
    c.fillStyle = INK; c.font = `600 44px ${FONT}`;
    c.fillText(fit(c, names ? hobby.label : `Hobby ${index + 1}`, 560), 140, y);
    c.fillStyle = SOFT; c.font = `400 30px ${FONT}`; c.textAlign = 'right';
    c.fillText(`${hobby.rank} · Level ${hobby.level}`, W - 80, y - 4);
    c.textAlign = 'left';
    bar(c, 140, y + 22, W - 220, hobby.into / hobby.span, hobby.color);
    y += 118;
  });

  const titles = game.titles.filter(title => title.unlockedAt);
  if (titles.length) {
    c.fillStyle = SOFT; c.font = `600 28px ${FONT}`;
    c.fillText(`${titles.length} ${titles.length === 1 ? 'TITLE' : 'TITLES'}`, 80, 1090);
    c.fillStyle = INK; c.font = `400 34px ${FONT}`;
    c.fillText(fit(c, titles.slice(-3).reverse().map(title => title.name).join(' · '), W - 160), 80, 1140);
  }

  c.fillStyle = SOFT; c.font = `400 30px ${FONT}`;
  c.fillText(`${days} ${days === 1 ? 'day' : 'days'} recorded in twelve weeks. No streaks, rest counts.`, 80, 1222);
  c.fillStyle = CORAL; c.font = `600 32px ${FONT}`;
  c.fillText('hobbyorbit.neorgon.com', 80, 1282);
}

/**
 * The dialog every card shares: the exact picture first, then download or share.
 * `draw(canvas, names)` paints it and returns the words a screen reader hears.
 */
export function openCardDialog({ title, filename, draw, controls = [], saved, namesOption = true, intro = 'This picture is all that gets saved or shared. It is made on this device, and it never includes notes, triggers or moods.' }) {
  const modal = dialogShell(title);
  const canvas = el('canvas', 'orbit-card');
  canvas.setAttribute('role', 'img');
  const include = el('input'); include.type = 'checkbox'; include.id = 'card-names'; include.checked = true;
  const optIn = el('label', 'checkbox-label'); optIn.htmlFor = include.id;
  optIn.append(include, document.createTextNode('Show my hobby names'));
  const message = el('p', 'field-hint'); message.setAttribute('role', 'status');
  const paint = () => canvas.setAttribute('aria-label', draw(canvas, include.checked));
  include.addEventListener('change', paint);
  modal.body.append(el('p', 'muted', intro), ...controls, canvas, ...(namesOption ? [optIn] : []), message);
  const blob = () => new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const save = button('Download image', null, 'btn btn--primary');
  save.addEventListener('click', async () => {
    const image = await blob();
    if (!image) { message.textContent = 'The image could not be made in this browser.'; return; }
    downloadBlob(image, filename());
    message.textContent = 'Saved. Post it wherever you like.';
    announce(saved);
  });
  modal.footer.append(save);
  if (navigator.canShare && typeof File === 'function') {
    const share = button('Share…', null, 'btn btn--secondary');
    share.addEventListener('click', async () => {
      const image = await blob();
      const file = image && new File([image], filename(), { type: 'image/png' });
      if (!file || !navigator.canShare({ files: [file] })) { message.textContent = 'Sharing an image is unavailable here. Download it instead.'; return; }
      try { await navigator.share({ files: [file] }); }
      catch (error) { if (error.name !== 'AbortError') message.textContent = 'Sharing did not finish. You can download the image instead.'; }
    });
    modal.footer.append(share);
  }
  paint();
  modal.show();
  return { repaint: paint };
}

export function openOrbitCard(ctx) {
  const { game, cycles } = ctx.insight();
  openCardDialog({
    title: 'Share your orbit', filename: () => 'my-hobby-orbit.png', saved: 'Your orbit card was downloaded.',
    draw(canvas, names) {
      drawOrbitCard(canvas, game, cycles, { names });
      const top = game.hobbies.filter(hobby => hobby.checkins > 0).sort((a, b) => b.xp - a.xp).slice(0, 4);
      return `A card that reads: my hobby orbit, level ${game.level}, ${game.profileXP} XP. ${names ? top.map(hobby => `${hobby.label}, ${hobby.rank}, level ${hobby.level}`).join('. ') : `${top.length} hobbies by rank and level, without names`}.`;
    },
  });
}
