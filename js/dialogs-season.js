// Declaring a season: a banner over the hobbies in focus for a while. It reads
// as choosing to focus, not as forgetting everything else.
import { dialogShell } from './dialogs.js';
import { SEASON_TITLE_MAX } from './extras.js';
import { localDateOf } from './progress.js';
import { el, button, field, announce } from './ui-dom.js';

export function openSeason(ctx) {
  const state = ctx.store.getState();
  const modal = dialogShell('Declare a season');
  const form = el('form', 'form-stack');
  form.append(el('p', 'muted', 'Pick what you want to lean into for a while. Those hobbies earn double XP until the season ends. Everything else stays on your wheel, waiting and charging its rested glow.'));
  const title = el('input'); title.id = 'season-title'; title.maxLength = SEASON_TITLE_MAX; title.required = true;
  title.placeholder = 'Winter of synths';
  const today = new Date();
  const later = new Date(today); later.setDate(later.getDate() + 29);
  const start = el('input'); start.type = 'date'; start.id = 'season-start'; start.required = true; start.value = localDateOf(today);
  const end = el('input'); end.type = 'date'; end.id = 'season-end'; end.required = true; end.value = localDateOf(later);
  const dates = el('div', 'season-dates');
  dates.append(field('Starts', start), field('Ends', end, 'Both days count.'));
  const group = el('fieldset', 'season-hobbies');
  group.append(el('legend', '', 'Hobbies in focus'));
  const list = el('div', 'season-hobby-list');
  const visit = (id, depth) => {
    const node = state.nodes[id];
    const label = el('label', 'checkbox-label');
    label.style.paddingLeft = `${depth * 20}px`;
    const box = el('input'); box.type = 'checkbox'; box.name = 'hobby'; box.value = id;
    label.append(box, document.createTextNode(node.children.length ? `${node.label} (everything inside)` : node.label));
    list.append(label);
    node.children.forEach(child => visit(child, depth + 1));
  };
  state.rootIds.forEach(id => visit(id, 0));
  group.append(list);
  const save = button('Raise the banner', null, 'btn btn--primary'); save.type = 'submit';
  form.append(field('Name', title), dates, group, save);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const hobbyIds = [...list.querySelectorAll('input:checked')].map(box => box.value);
    const result = ctx.extras.declareSeason({ title: title.value, hobbyIds, startDate: start.value, endDate: end.value });
    if (!result.ok) { modal.fail(result.error); return; }
    modal.close();
    announce(result.saved ? `Season declared: ${title.value.trim()}.` : 'Season kept for this session. Device storage refused the write, so download a backup.');
  });
  modal.body.append(form);
  modal.show();
  title.focus();
}
