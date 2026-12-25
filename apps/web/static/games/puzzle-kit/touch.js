'use strict';
// ── Windowling · dotykové ovládání akčních her ──────────────────────────────
// Každý ovladač hlásí jen celá čísla a jen při změně (posílají se jako tahy, viz action.js).
// Úhly jsou ve stejných jednotkách jako simulace: 0..1023 = celý kruh, 0 = doprava, 256 = dolů.
const KitTouch = (() => {
  const TAU = Math.PI * 2;
  const angle = (dx, dy) => (Math.round((Math.atan2(dy, dx) / TAU) * 1024) + 1024) & 1023;
  const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* bez vibrací */ } };
  function prep(el) { el.style.touchAction = 'none'; el.style.userSelect = 'none'; el.style.webkitUserSelect = 'none'; }
  const off = [];
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); off.push(() => el.removeEventListener(ev, fn, opt)); };

  // Plovoucí páčka: kde se prst dotkne (v zóně), tam vznikne střed. → { a: 0..63 (s fine: 0..255), m: 0..3 }
  function stick(el, opts = {}) {
    prep(el);
    const R = opts.radius || 56, zone = opts.zone || (() => true);
    const base = document.createElement('div'); base.className = 'kt-stick'; base.hidden = true;
    base.innerHTML = '<i></i>'; el.appendChild(base);
    const knob = base.firstChild;
    let id = null, ox = 0, oy = 0, last = '';
    function emit(a, m) { const k = `${a}.${m}`; if (k !== last) { last = k; opts.onChange && opts.onChange({ a, m }); } }
    on(el, 'pointerdown', e => {
      if (id !== null || !zone(e)) return;
      id = e.pointerId; const r = el.getBoundingClientRect(); ox = e.clientX - r.left; oy = e.clientY - r.top;
      base.style.left = `${ox}px`; base.style.top = `${oy}px`; base.hidden = false; knob.style.transform = '';
      try { el.setPointerCapture(id); } catch (err) { /* */ }
      e.preventDefault();
    });
    on(el, 'pointermove', e => {
      if (e.pointerId !== id) return;
      const r = el.getBoundingClientRect(), dx = e.clientX - r.left - ox, dy = e.clientY - r.top - oy, d = Math.hypot(dx, dy);
      const k = Math.min(1, d / R);
      knob.style.transform = `translate(${(dx / (d || 1)) * k * R}px, ${(dy / (d || 1)) * k * R}px)`;
      emit(opts.fine ? Math.round(angle(dx, dy) / 4) & 255 : Math.round(angle(dx, dy) / 16) & 63, d < R * 0.2 ? 0 : k < 0.55 ? 1 : k < 0.85 ? 2 : 3);
    });
    const up = e => { if (e.pointerId !== id) return; id = null; base.hidden = true; emit(0, 0); opts.onUp && opts.onUp(e.type === 'pointerup'); };
    on(el, 'pointerup', up); on(el, 'pointercancel', up);
  }

  // Držení levé / pravé půlky (nebo obou). → 'L' | 'R' | 'N'
  function halves(el, onChange) {
    prep(el);
    const down = new Map(); let last = 'N';
    function emit() {
      let l = 0, r = 0; const w = el.getBoundingClientRect();
      for (const x of down.values()) if (x - w.left < w.width / 2) l++; else r++;
      const v = l && !r ? 'L' : r && !l ? 'R' : 'N';
      if (v !== last) { last = v; onChange(v); }
    }
    on(el, 'pointerdown', e => { down.set(e.pointerId, e.clientX); try { el.setPointerCapture(e.pointerId); } catch (err) { /* */ } e.preventDefault(); emit(); });
    on(el, 'pointermove', e => { if (down.has(e.pointerId)) { down.set(e.pointerId, e.clientX); emit(); } });
    const up = e => { down.delete(e.pointerId); emit(); };
    on(el, 'pointerup', up); on(el, 'pointercancel', up);
    return { get value() { return last; } };
  }

  // Prak: táhni od sebe (kamkoli), pusť. Směr výstřelu je opačný k tahu.
  // onAim({ a, p, dx, dy }) pro náhled, onFire({ a: 0..255, p: 1..7 }); p = 0 → zrušeno.
  function slingshot(el, opts = {}) {
    prep(el);
    const MAX = opts.max || 120;
    let id = null, sx = 0, sy = 0, aim = null;
    on(el, 'pointerdown', e => {
      if (id !== null || (opts.canStart && !opts.canStart())) return;
      id = e.pointerId; sx = e.clientX; sy = e.clientY; aim = null;
      try { el.setPointerCapture(id); } catch (err) { /* */ } e.preventDefault();
    });
    on(el, 'pointermove', e => {
      if (e.pointerId !== id) return;
      const dx = sx - e.clientX, dy = sy - e.clientY, d = Math.hypot(dx, dy);
      const p = d < 14 ? 0 : Math.max(1, Math.min(7, Math.round((Math.min(d, MAX) / MAX) * 7)));
      aim = { a: Math.round(angle(dx, dy) / 4) & 255, p, dx: (dx / (d || 1)) * Math.min(d, MAX) / MAX, dy: (dy / (d || 1)) * Math.min(d, MAX) / MAX };
      opts.onAim && opts.onAim(aim);
    });
    const up = e => {
      if (e.pointerId !== id) return; id = null;
      if (aim && aim.p && e.type === 'pointerup') { buzz(15); opts.onFire && opts.onFire({ a: aim.a, p: aim.p }); }
      aim = null; opts.onAim && opts.onAim(null);
    };
    on(el, 'pointerup', up); on(el, 'pointercancel', up);
  }

  // Prst táhne bod: poloha v prvku jako 0..255 × 0..255 (při změně). onMove(null) po puštění.
  function drag(el, onMove, opts = {}) {
    prep(el);
    let id = null, last = '';
    const at = e => { const r = el.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (opts.map) [x, y] = opts.map(x, y); return [Math.max(0, Math.min(255, Math.round(x * 255))), Math.max(0, Math.min(255, Math.round(y * 255)))]; };
    const emit = v => { const k = v ? v.join() : ''; if (k !== last) { last = k; onMove(v); } };
    on(el, 'pointerdown', e => { if (id !== null) return; id = e.pointerId; try { el.setPointerCapture(id); } catch (err) { /* */ } e.preventDefault(); emit(at(e)); });
    on(el, 'pointermove', e => { if (e.pointerId === id) emit(at(e)); });
    const up = e => { if (e.pointerId !== id) return; id = null; if (opts.release) emit(null); };
    on(el, 'pointerup', up); on(el, 'pointercancel', up);
  }

  // Švih prstem: směr a síla. onSwipe({ a: 0..63, p: 1..3 }); krátké klepnutí = onTap().
  function swipe(el, onSwipe, onTap) {
    prep(el);
    const start = new Map();
    on(el, 'pointerdown', e => { start.set(e.pointerId, [e.clientX, e.clientY, performance.now()]); e.preventDefault(); });
    on(el, 'pointerup', e => {
      const s = start.get(e.pointerId); start.delete(e.pointerId); if (!s) return;
      const dx = e.clientX - s[0], dy = e.clientY - s[1], d = Math.hypot(dx, dy);
      if (d < 18) { onTap && onTap(e); return; }
      onSwipe({ a: Math.round(angle(dx, dy) / 16) & 63, p: d < 70 ? 1 : d < 150 ? 2 : 3 });
    });
    on(el, 'pointercancel', e => start.delete(e.pointerId));
  }

  function destroy() { while (off.length) off.pop()(); }
  return { angle, buzz, stick, halves, slingshot, drag, swipe, destroy };
})();
