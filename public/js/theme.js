/* Light/dark mode. The preference ('dark' | 'light' | 'auto') is stored per browser; the resolved
   theme goes on <html data-theme>. An inline script in index.html applies it before first paint. */

const KEY = 'cueup:theme';
const media = matchMedia('(prefers-color-scheme: light)');

export function getPref() {
  try { return localStorage.getItem(KEY) || 'dark'; } catch { return 'dark'; }
}
export const resolved = (pref = getPref()) => (pref === 'auto' ? (media.matches ? 'light' : 'dark') : pref);

export function apply() {
  const t = resolved();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f6f5f1' : '#0b0b0f');
  for (const fn of listeners) fn(t);
}

export function setPref(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* storage blocked: still apply for this visit */ }
  apply();
}

// The top-bar button flips between light and dark (leaving "auto" behind).
export const toggle = () => setPref(resolved() === 'light' ? 'dark' : 'light');

const listeners = new Set();
export const onThemeChange = fn => listeners.add(fn);
media.addEventListener('change', () => { if (getPref() === 'auto') apply(); });
