// The compass for one hobby: where it was left, what comes next, what blocks it.
import { dialogShell } from './dialogs.js';
import { COMPASS_MAX } from './extras.js';
import { el, button, field, announce } from './ui-dom.js';

const QUESTIONS = [
  ['leftOff', 'Where did you leave it?', 'The last thing you did, so you can pick it up cold.'],
  ['nextStep', 'What is the next small step?', 'Small enough to start without deciding anything.'],
  ['blocker', 'Is anything in the way?', 'A missing part, a doubt, a mood. Naming it is enough.'],
];

export function openCompass(ctx, hobbyId) {
  const state = ctx.store.getState();
  const hobby = state.nodes[hobbyId] || (state.current?.id === hobbyId ? state.current : null)
    || [...state.journal].reverse().find(entry => entry.hobby?.id === hobbyId)?.hobby;
  if (!hobby) { announce('That hobby is no longer here.', true); return; }
  const compass = ctx.extras.get().compass;
  const kept = Object.hasOwn(compass, hobbyId) ? compass[hobbyId] : null;
  const modal = dialogShell(`Compass: ${hobby.label}`);
  const form = el('form', 'form-stack');
  form.append(el('p', 'muted', 'A note to your later self. It stays on this device and goes into your backup.'));
  const inputs = {};
  QUESTIONS.forEach(([name, label, hint]) => {
    const input = el('textarea'); input.id = `compass-${name}`; input.rows = 2; input.maxLength = COMPASS_MAX;
    input.value = kept?.[name] ?? '';
    inputs[name] = input;
    form.append(field(label, input, hint));
  });
  const actions = el('div', 'button-row');
  const save = button('Save compass', null, 'btn btn--primary'); save.type = 'submit';
  actions.append(save);
  if (kept) {
    const clear = button('Clear it', null, 'btn btn--quiet');
    clear.addEventListener('click', () => { Object.values(inputs).forEach((input) => { input.value = ''; }); inputs.leftOff.focus(); });
    actions.append(clear);
  }
  form.append(actions);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = ctx.extras.setCompass(hobbyId, Object.fromEntries(Object.entries(inputs).map(([name, input]) => [name, input.value])));
    if (!result.ok) { modal.fail(result.error); return; }
    modal.close();
    announce(result.saved ? `Compass saved for ${hobby.label}.` : 'Compass kept for this session. Device storage refused the write, so download a backup.');
  });
  modal.body.append(form);
  modal.show();
  inputs.leftOff.focus();
}
