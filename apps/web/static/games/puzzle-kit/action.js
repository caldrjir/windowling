'use strict';
// ── Windowling · akční hry jen online (Kit.game({ onlineOnly: true, online: { kind: 'live', fast: true } })) ──
// Stejná místnost jako živé hry (live.js): server tahy očísluje a orazítkuje svým časem.
// Tady je tah vstup hráče ("<tik36>.<vstup>": kam míří prst, zatáčí, vystřelí…) a hra je
// deterministická simulace v pevných tikech (30 za sekundu), jen celá čísla. Každý
// hráč simuluje sám: cizí vstupy předpovídá (drží poslední) a když dorazí pozdě,
// vrátí se k uloženému stavu a přepočítá (rollback). Všichni tak skončí ve stejném stavu.
//
// Hra dodá: init(ctx) → stav, clone(stav), step(stav, vstupy[], tik) (mění stav na místě),
// neutral, encode(vstup) → text, decode(text) → vstup | undefined, endTick(stav) → tik | null,
// render(předchozí, současný, alfa, tik), onEnd(stav). Vstup null = hráč odešel.
const KitAction = (() => {
  const HZ = 30, MS = 1000 / HZ, RING = 120, KEY = 150, BUDGET = 400, GRACE = 75, SEND_GAP = 66;
  const tickOf = at => Math.floor((at * HZ) / 1000);

  // ── Celočíselná matematika (stejný výsledek v každém prohlížeči) ──
  // úhel 0..1023 = celý kruh, výsledek × 4096
  const SIN = [0,25,50,75,101,126,151,176,201,226,251,276,301,326,351,376,401,426,451,476,501,526,551,576,601,626,651,675,700,725,750,774,799,824,848,873,897,922,946,971,995,1020,1044,1068,1092,1117,1141,1165,1189,1213,1237,1261,1285,1309,1332,1356,1380,1404,1427,1451,1474,1498,1521,1544,1567,1591,1614,1637,1660,1683,1706,1729,1751,1774,1797,1819,1842,1864,1886,1909,1931,1953,1975,1997,2019,2041,2062,2084,2106,2127,2149,2170,2191,2213,2234,2255,2276,2296,2317,2338,2359,2379,2399,2420,2440,2460,2480,2500,2520,2540,2559,2579,2598,2618,2637,2656,2675,2694,2713,2732,2751,2769,2788,2806,2824,2843,2861,2878,2896,2914,2932,2949,2967,2984,3001,3018,3035,3052,3068,3085,3102,3118,3134,3150,3166,3182,3198,3214,3229,3244,3260,3275,3290,3305,3320,3334,3349,3363,3378,3392,3406,3420,3433,3447,3461,3474,3487,3500,3513,3526,3539,3551,3564,3576,3588,3600,3612,3624,3636,3647,3659,3670,3681,3692,3703,3713,3724,3734,3745,3755,3765,3775,3784,3794,3803,3812,3822,3831,3839,3848,3857,3865,3873,3881,3889,3897,3905,3912,3920,3927,3934,3941,3948,3954,3961,3967,3973,3979,3985,3991,3996,4002,4007,4012,4017,4022,4027,4031,4036,4040,4044,4048,4052,4055,4059,4062,4065,4068,4071,4074,4076,4079,4081,4083,4085,4087,4088,4090,4091,4092,4093,4094,4095,4095,4096,4096,4096];
  function isin(a) { a &= 1023; return a < 256 ? SIN[a] : a < 512 ? SIN[512 - a] : a < 768 ? -SIN[a - 512] : -SIN[1024 - a]; }
  const icos = a => isin(a + 256);
  function isqrt(n) { if (n <= 0) return 0; let r = Math.floor(Math.sqrt(n)); while (r * r > n) r--; while ((r + 1) * (r + 1) <= n) r++; return r; }
  // úhel vektoru 0..1023 bez atan2 (binární hledání v tabulce)
  function iatan2(y, x) {
    if (!x && !y) return 0;
    const ax = Math.abs(x), ay = Math.abs(y);
    let lo = 0, hi = 256; // úhel v prvním kvadrantu: tan = ay/ax
    while (lo < hi) { const m = (lo + hi) >> 1; if (SIN[m] * ax < SIN[256 - m] * ay) lo = m + 1; else hi = m; }
    const q = lo;
    return x >= 0 ? (y >= 0 ? q : (1024 - q) & 1023) : (y >= 0 ? 512 - q : 512 + q);
  }
  // mulberry32 nad celými čísly: stav je jedno číslo, dá se uložit do stavu hry
  function rnd(s) { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return [s, (t ^ (t >>> 14)) >>> 0]; }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const fx = { isin, icos, isqrt, iatan2, rnd, clamp };

  // obecná hluboká kopie stavu (čísla, pole, typovaná pole, objekty)
  function clone(v) {
    if (v === null || typeof v !== 'object') return v;
    if (ArrayBuffer.isView(v)) return v.slice();
    if (Array.isArray(v)) return v.map(clone);
    const o = {}; for (const k in v) o[k] = clone(v[k]); return o;
  }

  function run(o) {
    const net = o.net, players = net.players, N = players.length;
    const idx = Object.fromEntries(players.map((p, i) => [p.id, i]));
    const me = idx[net.me] == null ? -1 : idx[net.me];
    const cl = o.clone || clone;
    // vstupy: pro každého hráče seřazené záznamy { t, n, v }; moje neodeslané zvlášť
    const inputs = players.map(() => []), pending = [];
    let seq = 0, lead = 3, lastProp = 0, lastSent = null, lastSentAt = -1e9, queued, stopped = false, ended = false, raf = 0;
    let dirty = Infinity;
    function insert(p, e) {
      const a = inputs[p]; let i = a.length;
      while (i > 0 && (a[i - 1].t > e.t || (a[i - 1].t === e.t && a[i - 1].n > e.n))) i--;
      a.splice(i, 0, e);
    }
    function find(a, t) { // poslední záznam s e.t <= t
      let lo = 0, hi = a.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].t <= t) lo = m + 1; else hi = m; }
      return lo ? a[lo - 1] : null;
    }
    const vin = new Array(N);
    function inputsAt(t) {
      for (let p = 0; p < N; p++) {
        let e = find(inputs[p], t);
        if (p === me) for (const q of pending) if (q.t <= t && (!e || q.t >= e.t)) e = q;
        vin[p] = e ? e.v : o.neutral;
      }
      return vin;
    }

    // simulace: cur = stav na začátku tiku T; ring[T % RING] = kopie stavu v tiku T
    let cur = o.init({ players, seed: net.seed >>> 0, me }), T = 0;
    const ring = new Array(RING), ringT = new Array(RING).fill(-1), keys = new Map([[0, cl(cur)]]);
    ring[0] = cl(cur); ringT[0] = 0;
    function restore(t) {
      if (t >= T) return;
      if (ringT[t % RING] === t) { cur = cl(ring[t % RING]); T = t; return; }
      let k = -1; for (const kt of keys.keys()) if (kt <= t && kt > k) k = kt;
      cur = cl(keys.get(k)); T = k;
      for (const kt of [...keys.keys()]) if (kt > k) keys.delete(kt);
    }
    function advance(target, budget) {
      let n = 0;
      while (T < target && n < budget) {
        o.step(cur, inputsAt(T), T); T++; n++;
        ring[T % RING] = cl(cur); ringT[T % RING] = T;
        if (T % KEY === 0) keys.set(T, cl(cur));
      }
    }

    // tahy z místnosti
    function onAct(a) {
      const p = idx[a.id]; if (p == null) return;
      const base = tickOf(a.at);
      if (a.a === '~off') { insert(p, { t: base, n: a.n, v: null }); dirty = Math.min(dirty, base); return; }
      if (a.a[0] === '~') return;
      const m = /^([0-9a-z]{1,6})\.(.*)$/.exec(a.a); if (!m) return;
      const prop = parseInt(m[1], 36), eff = clamp(prop, base, base + 8), v = o.decode(m[2]);
      if (p === me && pending.length) {
        const q = pending.shift();
        if (q.t < T) dirty = Math.min(dirty, q.t);
        const slack = prop - base;
        if (slack < 1) lead = Math.min(8, lead + 1); else if (slack > 4) lead = Math.max(2, lead - 1);
      }
      if (v === undefined) return;
      insert(p, { t: eff, n: a.n, v });
      dirty = Math.min(dirty, eff);
    }
    for (const a of net.acts) { onAct(a); if (a.id === net.me) { const m = /^([0-9a-z]{1,6})\./.exec(a.a); if (m) lastProp = Math.max(lastProp, parseInt(m[1], 36)); } }
    pending.length = 0;
    net.onAct = onAct;

    function send(v) {
      const now = net.now();
      if (me < 0 || ended || now < 0) return;
      const payload = o.encode(v);
      if (payload === lastSent) { queued = undefined; return; }
      if (now - lastSentAt < SEND_GAP) { queued = v; return; }
      const prop = Math.max(lastProp, tickOf(now) + lead);
      if (!net.send(`${prop.toString(36)}.${payload}`)) return;
      lastProp = prop; lastSent = payload; lastSentAt = now; queued = undefined;
      const e = { t: prop, n: 1e12 + seq++, v: o.decode(payload) };
      pending.push(e);
      if (prop < T) dirty = Math.min(dirty, prop);
    }

    function frame() {
      if (stopped) return;
      const now = net.now(), target = Math.max(0, tickOf(now));
      if (queued !== undefined && now - lastSentAt >= SEND_GAP) send(queued);
      if (dirty < T) restore(dirty);
      dirty = Infinity;
      advance(target, BUDGET);
      const behind = target - T;
      const prev = ringT[(T - 1 + RING) % RING] === T - 1 ? ring[(T - 1 + RING) % RING] : cur;
      const alpha = behind > 0 ? 1 : clamp(now / MS - T, 0, 1);
      o.render(prev, cur, alpha, T, behind > 30);
      const end = o.endTick(cur);
      if (!ended && end != null && T >= end + GRACE) { ended = true; o.onEnd(cur); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return {
      setInput: send,
      get state() { return cur; }, get tick() { return T; }, get lead() { return lead; },
      me, players,
      stop() { stopped = true; cancelAnimationFrame(raf); },
    };
  }

  // Přehraje celý záznam bez sítě a kreslení (testy v Node, kontrola determinismu).
  function replay(o, players, seed, acts, ticks) {
    const idx = Object.fromEntries(players.map((p, i) => [p.id, i]));
    const ins = players.map(() => []);
    for (const a of acts) {
      const p = idx[a.id]; if (p == null) continue;
      const base = tickOf(a.at);
      if (a.a === '~off') { ins[p].push({ t: base, n: a.n, v: null }); continue; }
      const m = /^([0-9a-z]{1,6})\.(.*)$/.exec(a.a); if (!m) continue;
      const v = o.decode(m[2]); if (v === undefined) continue;
      ins[p].push({ t: clamp(parseInt(m[1], 36), base, base + 8), n: a.n, v });
    }
    for (const a of ins) a.sort((x, y) => x.t - y.t || x.n - y.n);
    const s = o.init({ players, seed: seed >>> 0, me: -1 }), vin = new Array(players.length), at = players.map(() => 0);
    for (let t = 0; t < ticks; t++) {
      for (let p = 0; p < players.length; p++) { const a = ins[p]; while (at[p] < a.length && a[at[p]].t <= t) at[p]++; vin[p] = at[p] ? a[at[p] - 1].v : o.neutral; }
      o.step(s, vin, t);
    }
    return s;
  }

  // Plocha hry: lišta nahoře, plátno v poměru stran w:h co největší, překryv na nápisy.
  function stage(el, w, h, opts = {}) {
    el.innerHTML = `<div class="ka-stage"><div class="ka-hud"></div><div class="ka-wrap" style="position:relative"><canvas class="ka-canvas"></canvas><div class="ka-over"></div><div class="ka-sync" hidden></div></div><div class="ka-foot"></div></div>`;
    const cv = el.querySelector('canvas'), ctx = cv.getContext('2d'), wrap = el.querySelector('.ka-wrap');
    const S = { el, cv, ctx, wrap, hud: el.querySelector('.ka-hud'), over: el.querySelector('.ka-over'), sync: el.querySelector('.ka-sync'), foot: el.querySelector('.ka-foot'), scale: 1, dpr: 1 };
    let overKey = '';
    S.say = (html, color) => { const k = html + '|' + color; if (k === overKey) return; overKey = k; S.over.style.setProperty('--pc', color || ''); S.over.innerHTML = html; };
    S.fit = () => {
      const vw = (document.getElementById('kView') || el).clientWidth - 20, vh = innerHeight - (opts.reserve == null ? 190 : opts.reserve);
      const sc = Math.max(0.2, Math.min(vw / w, vh / h)), dpr = Math.min(2, devicePixelRatio || 1);
      cv.style.width = `${Math.floor(w * sc)}px`; cv.style.height = `${Math.floor(h * sc)}px`;
      cv.width = Math.floor(w * sc * dpr); cv.height = Math.floor(h * sc * dpr);
      S.scale = sc * dpr; S.dpr = dpr;
      if (opts.onFit) opts.onFit(S);
    };
    S.fit(); addEventListener('resize', S.fit);
    S.destroy = () => removeEventListener('resize', S.fit);
    return S;
  }
  // Zářící kruh jako hotový obrázek (bez shadowBlur v každém snímku).
  const glows = new Map();
  function glow(color, r) {
    const k = color + r; if (glows.has(k)) return glows.get(k);
    const c = document.createElement('canvas'), s = Math.ceil(r * 4); c.width = c.height = s;
    const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, color); gr.addColorStop(0.25, color); gr.addColorStop(0.5, color + '55'); gr.addColorStop(1, color + '00');
    g.fillStyle = gr; g.fillRect(0, 0, s, s); glows.set(k, c); return c;
  }

  return { HZ, MS, tickOf, fx, clone, run, replay, stage, glow };
})();
