import { loadCatalog } from './catalog.js';
import { createStore } from './state.js';
import { createExtras } from './extras.js';
import { createInterface, renderBootError } from './render.js';
import { bindEvents } from './events.js';
import { startPwa } from './pwa.js';

async function init() {
  try {
    const catalog = await loadCatalog();
    const extras = createExtras();
    const store = createStore(catalog, { extras });
    const context = createInterface(catalog, store, extras);
    bindEvents(context);
    startPwa(store);
  } catch (error) {
    renderBootError(error, init);
  }
}
init();
