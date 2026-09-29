/* Light/dark mode, chosen in Settings → Appearance only. The preference ('auto' by default, following the
   device, or 'dark' | 'light') is stored per browser; the resolved
   theme goes on <html data-theme>. An inline script in index.html applies it before first paint. */

const KEY = 'cueup:theme';
const media = matchMedia('(prefers-color-scheme: light)');

export function getPref() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch { return 'auto'; }
}
export const resolved = (pref = getPref()) => (pref === 'auto' ? (media.matches ? 'light' : 'dark') : pref);

export function apply() {
  const t = resolved();
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'light' ? '#f6f5f1' : '#0b0b0f');
}

export function setPref(pref) {
  try { localStorage.setItem(KEY, pref); } catch { /* storage blocked: still apply for this visit */ }
  apply();
}

media.addEventListener('change', () => { if (getPref() === 'auto') apply(); });
