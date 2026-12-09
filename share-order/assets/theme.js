'use strict';
const pricingTheme = (() => {
  const key = 'share-bottle-pricing/theme';
  const system = window.matchMedia?.('(prefers-color-scheme: dark)');
  const listeners = new Set();
  const valid = value => ['light', 'dark', 'system'].includes(value);
  let mode = 'system';

  function render() {
    const dark = mode === 'dark' || (mode === 'system' && system?.matches);
    document.documentElement.classList.toggle('dark', Boolean(dark));
    for (const listener of listeners) listener();
  }
  function restore() {
    try {
      const saved = localStorage.getItem(key);
      mode = valid(saved) ? saved : 'system';
    } catch {}
    render();
  }
  function setMode(value) {
    if (!valid(value) || value === mode) return;
    mode = value;
    try { localStorage.setItem(key, mode); } catch {}
    render();
  }
  restore();
  system?.addEventListener('change', render);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) restore();
  });
  return {
    getMode: () => mode, setMode,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
})();
