'use strict';
const ledgerTheme = (() => {
  const key = 'whisky-ledger/theme';
  const system = matchMedia('(prefers-color-scheme: dark)');
  const localFile = location.protocol === 'file:';
  const peers = new Set();
  const valid = value => ['light', 'dark', 'system'].includes(value);
  let mode = 'system';

  function pageUrl(path) {
    const url = new URL(path, location.href);
    if (localFile) url.searchParams.set('theme', mode);
    return url.href;
  }
  function render() {
    document.documentElement.classList.toggle('dark', mode === 'dark' || (mode === 'system' && system.matches));
    for (const input of document.querySelectorAll('.theme-picker input')) input.checked = input.value === mode;
    for (const link of document.querySelectorAll('[data-theme-link]')) link.href = pageUrl(link.href);
  }
  function save() {
    try { localStorage.setItem(key, mode); } catch {}
  }
  function select(value, persist, source) {
    if (!valid(value) || mode === value) return;
    mode = value;
    if (persist) save();
    render();
    for (const port of peers) if (port !== source) port.postMessage(mode);
  }

  // Local HTML files can have separate storage. Carry the choice across a page navigation.
  const url = new URL(location.href);
  const incoming = localFile && url.searchParams.get('theme');
  if (valid(incoming)) {
    mode = incoming;
    save();
    url.searchParams.delete('theme');
    try { history.replaceState(history.state, '', url.href); } catch {}
  } else {
    try {
      const saved = localStorage.getItem(key);
      if (valid(saved)) mode = saved;
    } catch {}
  }
  render();
  document.addEventListener('DOMContentLoaded', render, {once: true});
  document.addEventListener('change', event => {
    if (event.target.matches('.theme-picker input:checked')) select(event.target.value, true);
  });
  system.addEventListener('change', render);
  window.addEventListener('pageshow', render);
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) select(event.newValue ?? 'system', false);
  });

  // After the CSV transfer, reuse its private channel for local-file theme changes.
  function connect(port, sendCurrent = false) {
    if (!localFile) { port.close(); return; }
    peers.add(port);
    port.onmessage = ({data}) => {
      if (data === null) { peers.delete(port); port.close(); }
      else select(data, true, port);
    };
    if (sendCurrent) port.postMessage(mode);
  }
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    for (const port of peers) { port.postMessage(null); port.close(); }
    peers.clear();
  });
  return {pageUrl, connect};
})();
