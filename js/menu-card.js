// A menu of your hobbies by what they ask: quick bites, mains and long
// stretches, for the moment when choosing is the hard part. Built from the
// marks in "What it asks"; a picture you can keep on your phone or print.
import { W, FONT, INK, SOFT, CORAL, fit, backdrop, openCardDialog } from './share-card.js';
import { ENERGY, fitLabel } from './fit.js';
import { announce } from './ui-dom.js';

export const COURSES = Object.freeze([['short', 'QUICK BITES', 'a few minutes'], ['medium', 'MAINS', 'about an hour'], ['long', 'LONG STRETCHES', 'an afternoon or more']]);
const PER_COURSE = 6;

/** Hobbies on the wheel with a time mark, grouped by it, in wheel order. Pure. */
export function buildMenu(state, marks) {
  const order = [];
  const visit = (id) => { order.push(id); state.nodes[id].children.forEach(visit); };
  state.rootIds.forEach(visit);
  const courses = COURSES.map(([time, title, hint]) => ({ time, title, hint,
    items: order.filter(id => marks[id]?.time === time).map(id => ({ id, label: state.nodes[id].label, color: state.nodes[id].color, energy: marks[id].energy })) }));
  return { courses, count: courses.reduce((sum, course) => sum + course.items.length, 0) };
}

export function drawMenuCard(canvas, menu) {
  const c = backdrop(canvas);
  c.fillStyle = CORAL; c.font = `600 30px ${FONT}`;
  c.fillText('MY HOBBY MENU', 80, 130);
  c.fillStyle = INK; c.font = `700 84px ${FONT}`;
  c.fillText('What fits right now?', 76, 236);
  let y = 330;
  for (const course of menu.courses) {
    if (!course.items.length) continue;
    c.fillStyle = CORAL; c.font = `600 28px ${FONT}`;
    c.fillText(course.title, 80, y);
    c.fillStyle = SOFT; c.font = `400 26px ${FONT}`;
    c.fillText(course.hint, 80 + c.measureText(course.title).width + 60, y);
    y += 52;
    course.items.slice(0, PER_COURSE).forEach((item) => {
      c.fillStyle = item.color; c.beginPath(); c.arc(94, y - 12, 12, 0, Math.PI * 2); c.fill();
      c.fillStyle = INK; c.font = `500 36px ${FONT}`;
      c.fillText(fit(c, item.label, 640), 124, y);
      if (item.energy) {
        c.fillStyle = SOFT; c.font = `400 26px ${FONT}`; c.textAlign = 'right';
        c.fillText(`${fitLabel(ENERGY, item.energy).toLowerCase()} energy`, W - 80, y - 2);
        c.textAlign = 'left';
      }
      y += 50;
    });
    if (course.items.length > PER_COURSE) {
      c.fillStyle = SOFT; c.font = `400 26px ${FONT}`;
      c.fillText(`and ${course.items.length - PER_COURSE} more`, 124, y - 6);
      y += 40;
    }
    y += 34;
  }
  c.fillStyle = SOFT; c.font = `400 30px ${FONT}`;
  c.fillText('Pick one, or let the wheel pick. No obligation.', 80, 1222);
  c.fillStyle = CORAL; c.font = `600 32px ${FONT}`;
  c.fillText('hobbyorbit.neorgon.com', 80, 1282);
}

export function openMenuCard(ctx) {
  const menu = buildMenu(ctx.store.getState(), ctx.extras.get().fit ?? {});
  if (!menu.count) { announce('Nothing is marked yet. Open a hobby under Progress and set the time it asks; it then appears on your menu.', true); return; }
  openCardDialog({
    title: 'Your hobby menu', filename: () => 'my-hobby-menu.png', saved: 'Your hobby menu was downloaded.', namesOption: false,
    intro: 'Your hobbies by the time they ask, from the marks under "What it asks". The picture is made on this device and holds only names, time and energy.',
    draw(canvas) {
      drawMenuCard(canvas, menu);
      return `A menu of my hobbies. ${menu.courses.filter(course => course.items.length).map(course => `${course.title.toLowerCase()}, ${course.hint}: ${course.items.map(item => item.label).join(', ')}`).join('. ')}.`;
    },
  });
}
