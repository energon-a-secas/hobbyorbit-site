// Paste a list of hobbies and get them on the wheel in one go.
import { dialogShell, parentOptions } from './dialogs.js';
import { parseHobbyList, PASTE_MAX, PASTE_COLORS } from './paste.js';
import { el, button, field, announce } from './ui-dom.js';

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function openPaste(ctx) {
  const state = ctx.store.getState();
  const modal = dialogShell('Paste a list');
  const form = el('form', 'form-stack');
  const text = el('textarea'); text.id = 'paste-text'; text.rows = 8; text.maxLength = 6000;
  text.placeholder = 'Watercolor\nBouldering\nSourdough, Chess, Birdwatching';
  const parent = parentOptions(state, ctx.ui.focusId);
  const preview = el('p', 'field-hint'); preview.setAttribute('role', 'status');
  const save = button('Add to the wheel', null, 'btn btn--primary'); save.type = 'submit';
  const read = () => {
    const now = ctx.store.getState();
    const siblings = (parent.value ? now.nodes[parent.value]?.children ?? [] : now.rootIds).map(id => now.nodes[id].label);
    return { ...parseHobbyList(text.value, siblings), taken: siblings.length };
  };
  const update = () => {
    const list = read();
    const notes = [];
    if (list.duplicates) notes.push(`${plural(list.duplicates, 'name')} already there or repeated`);
    if (list.shortened) notes.push(`${plural(list.shortened, 'name')} shortened to 80 characters`);
    if (list.dropped) notes.push(`only the first ${PASTE_MAX} are added at a time`);
    preview.textContent = list.names.length
      ? `${plural(list.names.length, 'hobby', 'hobbies')} to add: ${list.names.slice(0, 6).join(', ')}${list.names.length > 6 ? ', and more' : ''}.${notes.length ? ` Left out: ${notes.join('; ')}.` : ''}`
      : text.value.trim() ? `Nothing new to add.${notes.length ? ` ${notes.join('; ')}.` : ''}` : 'One hobby per line, or separated by commas. Bullets and numbers are ignored.';
    save.disabled = !list.names.length;
  };
  text.addEventListener('input', update); parent.addEventListener('change', update);
  form.append(field('Your hobbies', text), field('Add to', parent), preview,
    el('p', 'field-hint', 'Each one gets a color you can change later, with its icon, under "Make this wheel yours".'), save);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const list = read();
    let added = 0;
    for (const label of list.names) {
      const result = ctx.dispatch({ type: 'addCustom', parentId: parent.value || null, label, icon: 'hobby', color: PASTE_COLORS[(list.taken + added) % PASTE_COLORS.length] });
      if (!result.ok) { modal.fail(`${added ? `${plural(added, 'hobby', 'hobbies')} added. ` : ''}"${label}" could not be added: ${result.error}`); update(); return; }
      added += 1;
    }
    announce(`${plural(added, 'hobby', 'hobbies')} added to your wheel.`);
    modal.close();
  });
  modal.body.append(form); update(); modal.show(); text.focus();
}
