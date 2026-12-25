'use strict';
// Windowling Game Center: full screen for the games. Loaded on every game page
// (<script src="../fullscreen.js"> right after music.js). Any element with data-gcfull switches
// full screen on and off (the puzzle kit's top bar, the action games' settings); games can also
// call GCFull.toggle() and follow the state with GCFull.on(fn).
//  - Android, desktop and iPad: the Fullscreen API on the whole page (no browser bars).
//  - iPhone: Safari offers full screen only for videos, never for a page. There the button
//    explains how to add Windowling to the Home Screen: started from there, the site runs as an
//    app without the browser bars (manifest display: standalone), the games included.
//  - Already running as an app (Home Screen, installed PWA): the button is hidden.
// Once on, full screen follows the player to the next game in the same tab: a new page starts in
// a normal window (browsers keep full screen only within one page and allow it only after a tap
// or a key press), so the first tap on the next game switches it on again.
(function () {
  if (window.GCFull) return;
  const KEY = 'gamecenter.fullscreen';
  const d = document, root = d.documentElement, nav = navigator;
  const ss = (() => { try { return window.sessionStorage; } catch (e) { return null; } })();
  const want = v => { try { if (v === undefined) return ss && ss.getItem(KEY) === '1'; if (ss) { if (v) ss.setItem(KEY, '1'); else ss.removeItem(KEY); } } catch (e) { /* no storage */ } return false; };
  const lang = () => { try { return window.localStorage.getItem('gamecenter.lang') === 'en' ? 'en' : 'cs'; } catch (e) { return 'cs'; } };
  const L = (cs, en) => (lang() === 'en' ? en : cs);

  const api = !!(root.requestFullscreen || root.webkitRequestFullscreen) && !!(d.fullscreenEnabled || d.webkitFullscreenEnabled);
  const app = matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || nav.standalone === true;
  const iphone = /iPhone|iPod/.test(nav.userAgent);
  // 'api' = real full screen, 'home' = how to add to the Home Screen, null = no button
  const mode = app ? null : api ? 'api' : iphone ? 'home' : null;
  // iPhone: a game page added to the Home Screen installs the whole Game Center (the hub's
  // manifest and app tags; a game with a manifest of its own, VOIDBORN, keeps it).
  if (mode === 'home' && !d.querySelector('link[rel="manifest"]')) {
    const add = (tag, attrs) => { const e = d.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); d.head.appendChild(e); };
    add('link', { rel: 'manifest', href: '/manifest.webmanifest' });
    add('meta', { name: 'apple-mobile-web-app-capable', content: 'yes' });
    add('meta', { name: 'apple-mobile-web-app-title', content: 'Windowling' });
    add('link', { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' });
  }
  const active = () => !!(d.fullscreenElement || d.webkitFullscreenElement);

  function enter() {
    const p = root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen();
    if (p && p.catch) p.catch(() => {});
  }
  function exit() {
    const p = d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen ? d.webkitExitFullscreen() : null;
    if (p && p.catch) p.catch(() => {});
  }
  function toggle() {
    if (mode === 'home') { hint(); return; }
    if (mode !== 'api') return;
    if (active()) { want(false); exit(); } else { want(true); enter(); }
  }

  const fns = [];
  function changed() {
    // the player left full screen (Esc, Back gesture) - not the page unloading on the way to another game
    if (!active() && !leaving) want(false);
    for (const b of d.querySelectorAll('[data-gcfull]')) paint(b);
    for (const f of fns) try { f(active()); } catch (e) { /* a game's handler */ }
  }
  let leaving = false;
  addEventListener('pagehide', () => { leaving = true; });
  addEventListener('pageshow', () => { leaving = false; });
  d.addEventListener('fullscreenchange', changed);
  d.addEventListener('webkitfullscreenchange', changed);

  // ── Buttons: any [data-gcfull] (with an optional icon inside .gcf-i) ──
  const ICON = {
    on: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    off: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  };
  const svg = (id, cls) => `<svg class="${cls || ''}" width="1.15em" height="1.15em" style="vertical-align:-.2em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[id]}</svg>`;
  function paint(b) {
    b.hidden = !mode;
    const on = active();
    const t = on ? L('Zrušit celou obrazovku', 'Exit full screen') : L('Celá obrazovka', 'Full screen');
    b.title = t; b.setAttribute('aria-label', t); b.setAttribute('aria-pressed', String(on));
    const i = b.querySelector('.gcf-i');
    if (i) i.outerHTML = svg(on ? 'off' : 'on', i.getAttribute('class'));
  }
  d.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-gcfull]');
    if (b) { e.preventDefault(); toggle(); }
  });
  // Buttons added later (screens rendered by the games) get their state on the first frame.
  if (typeof MutationObserver === 'function') {
    const seen = new WeakSet();
    const scan = () => { for (const b of d.querySelectorAll('[data-gcfull]')) if (!seen.has(b)) { seen.add(b); paint(b); } };
    const start = () => { scan(); new MutationObserver(scan).observe(d.body, { childList: true, subtree: true }); };
    if (d.body) start(); else d.addEventListener('DOMContentLoaded', start, { once: true });
  }

  // ── Back to full screen on the first tap or key press of the next game ──
  let tried = false;
  function again(e) {
    if (tried || mode !== 'api' || active() || !want()) return;
    if (e.type === 'keydown' && e.key === 'Escape') return;
    if (e.target && e.target.closest && e.target.closest('[data-gcfull]')) return;
    tried = true;
    enter();
  }
  addEventListener('pointerup', again, true);
  addEventListener('keydown', again, true);

  // ── iPhone: Add to Home Screen ──
  const CSS = `
:host{all:initial}
*{box-sizing:border-box}
.gcf-modal{position:fixed;inset:0;z-index:2147483002;display:grid;place-items:center;padding:16px;background:rgba(4,3,12,.72);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);font:400 15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#eeeaf8;-webkit-font-smoothing:antialiased}
.gcf-box{width:min(400px,100%);max-height:calc(100vh - 32px);overflow:auto;padding:22px;border-radius:20px;background:linear-gradient(180deg,#1b1735,#13102a);box-shadow:0 30px 80px -20px #000,inset 0 0 0 1px rgba(255,255,255,.12)}
h2{margin:0 0 8px;font-size:18px;color:#b99bff;display:flex;align-items:center;gap:10px}
h2 svg{width:22px;height:22px;flex:none}
p{margin:0 0 12px;color:#cfc9e6}
ol{margin:0 0 16px;padding:0;list-style:none;display:grid;gap:8px;counter-reset:s}
li{counter-increment:s;display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.06)}
li::before{content:counter(s);display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:50%;background:#7b5cff;color:#fff;font-weight:700;font-size:13px}
li svg{width:20px;height:20px;flex:none;color:#4ea2ff;margin-left:auto}
button{font:inherit;font-weight:600;color:#fff;background:#7b5cff;border:0;border-radius:12px;padding:10px 18px;width:100%;cursor:pointer;-webkit-tap-highlight-color:transparent}`;
  const SHARE = '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>';
  const PLUS = '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>';
  const ico = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  function hint() {
    if (d.getElementById('gcf-host')) return;
    const host = d.createElement('div');
    host.id = 'gcf-host'; host.dataset.testid = 'fullscreen-hint';
    host.style.cssText = 'all:initial;position:fixed;left:0;top:0;width:0;height:0;z-index:2147483002';
    const sr = host.attachShadow({ mode: 'open' });
    sr.innerHTML = `<style>${CSS}</style><div class="gcf-modal" role="dialog" aria-modal="true"><div class="gcf-box">
      <h2>${svg('on')}${L('Celá obrazovka na iPhonu', 'Full screen on iPhone')}</h2>
      <p>${L('Safari na iPhonu neumí zobrazit webovou stránku přes celou obrazovku. Přidej si ale Windowling na plochu: spuštěný odtud běží jako aplikace, bez lišt prohlížeče, i se všemi hrami.', 'Safari on iPhone cannot show a web page in full screen. Add Windowling to your Home Screen instead: started from there, it runs as an app without the browser bars, games included.')}</p>
      <ol><li>${L('Klepni na Sdílet', 'Tap Share')}${ico(SHARE)}</li><li>${L('Vyber Přidat na plochu', 'Choose Add to Home Screen')}${ico(PLUS)}</li><li>${L('Hraj z nové ikony na ploše', 'Play from the new Home Screen icon')}</li></ol>
      <button type="button">${L('Rozumím', 'Got it')}</button></div></div>`;
    const close = () => host.remove();
    sr.querySelector('button').onclick = close;
    sr.querySelector('.gcf-modal').addEventListener('click', e => { if (e.target === e.currentTarget) close(); });
    d.body.appendChild(host);
  }

  window.GCFull = {
    /** 'api' (real full screen), 'home' (iPhone: how to add to the Home Screen) or null (no button). */
    mode,
    active,
    toggle,
    /** fn(active) after every change. */
    on: fn => { fns.push(fn); },
    /** An icon for a custom button: GCFull.icon() inside an element with data-gcfull. */
    icon: cls => svg(active() ? 'off' : 'on', `gcf-i ${cls || ''}`.trim()),
  };
})();
