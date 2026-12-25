'use strict';
// ── SABOTÉR · Windowling, jen online, 4–8 hráčů ──────────────────────────────
// Ponorka, posádka a mezi ní tajný sabotér (v 6–8 hráčích dva). Každou směnu se posádka
// rozdělí do dvou stanovišť a plní na mobilu rychlé dotykové úkoly. Sabotér dělá totéž,
// jen může stanoviště potají poškodit. Po směně se ukáže, které stanoviště selhalo (ne kdo),
// a na poradě se hlasuje, koho vyhodit z ponorky.
//
// Co nesmí být vidět v záznamu tahů, drží server (místnost s online.secret):
//   - role: každý hráč dostane jen svou (net.role), sabotéři navzájem o sobě vědí;
//   - zapečetěné krabičky: na konci směny každý člen stanoviště zapečetí "o" (poctivě) nebo
//     "x" (sabotáž); server krabičku otevře s hodnotami seřazenými, takže není poznat, kdo co dal;
//   - hlasování: hlasy jsou zapečetěné, dokud nehlasují všichni; kdo dostane většinu hlasů
//     hráčů ve hře, toho server vyhodí a řekne, jestli to byl sabotér (~r.<id>.<1|0>).
// Stav hry je čistá funkce záznamu tahů (KitLive): tahy hráčů "t.<směna>" (splněný úkol),
// tahy serveru ~s (zapečetěno), ~o (otevřeno), ~r (vyhozen), ~on/~off.
const Saboter = (() => {
  const L = Kit.L;
  // velikost sabotérského týmu podle počtu hráčů (index = počet hráčů); posílá se serveru
  const SECRET = [0, 0, 0, 1, 1, 1, 2, 2, 2];
  const MIN_TASKS = 2;
  const INTRO = 8000, ASSIGN = 5000, TASKS = 22000, OPEN_AFTER = 2500, CUT = 6500, REPORT = 7000, MEET = 45000, VCUT = 6500, RESULT = 6000;
  const roundsOf = n => (n >= 7 ? 7 : 6), hullOf = n => (n >= 6 ? 4 : 3);
  const DIFFS = [{ id: 'normal', name: L('Ponorka', 'Submarine'), note: L('4–8 hráčů', '4–8 players') }];
  const STATIONS = [
    [L('Strojovna', 'Engine room'), '#ffb347'], [L('Kyslík', 'Oxygen'), '#55f6ff'], [L('Sonar', 'Sonar'), '#7dff9b'],
    [L('Balastní nádrže', 'Ballast tanks'), '#5d9bff'], [L('Torpéda', 'Torpedoes'), '#ff7a3d'], [L('Reaktor', 'Reactor'), '#c06bff'], [L('Kormidlo', 'Helm'), '#ffd166'],
  ];
  const generate = seed => ({ seed: seed >>> 0 });

  // ── Pravidla nad záznamem tahů ──
  function init(P, players) {
    const ids = players.map(p => p.id), n = ids.length;
    return {
      seed: P.seed, ids, n, team: SECRET[n] || 0, rounds: roundsOf(n), on: Object.fromEntries(ids.map(id => [id, 1])),
      out: {}, hull: hullOf(n), hull0: hullOf(n), r: 0, t0: INTRO, st: null, hist: [], pairs: {}, over: null,
    };
  }
  const alive = (S, id) => !(id in S.out);
  const sabOut = S => Object.values(S.out).filter(v => v === 1).length;
  const sealAt = S => S.t0 + ASSIGN + TASKS;
  const meetAt = S => S.st.reportAt + REPORT;
  const voteEnd = S => meetAt(S) + MEET;

  // Začátek směny: kdo je na palubě a online, rozdělí se do 1–2 stanovišť (co nejméně stejných dvojic).
  function begin(S) {
    const act = S.ids.filter(id => alive(S, id) && S.on[id]);
    if (act.length < 3) { S.over = { at: S.t0, win: 'crew', why: 'empty' }; return; }
    const sizes = act.length <= 3 ? [act.length] : [Math.ceil(act.length / 2), Math.floor(act.length / 2)];
    let best = null, bestScore = Infinity;
    for (let k = 0; k < 40 && bestScore > 0; k++) {
      const order = Kit.shuffle(act.slice(), Kit.rng(Kit.hash(`saboter:${S.seed}:${S.r}:${k}`)));
      let score = 0, i = 0;
      const groups = sizes.map(sz => order.slice(i, (i += sz)));
      for (const g of groups) for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) score += S.pairs[[g[a], g[b]].sort().join('|')] || 0;
      if (score < bestScore) { bestScore = score; best = groups; }
    }
    for (const g of best) for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) { const key = [g[a], g[b]].sort().join('|'); S.pairs[key] = (S.pairs[key] || 0) + 1; }
    const names = Kit.shuffle(STATIONS.map((_, i) => i), Kit.rng(Kit.hash(`saboter:${S.seed}:${S.r}:names`)));
    S.st = {
      stations: best.map((ids, k) => ({ ids: ids.slice().sort(), name: names[k], box: `s${S.r}k${k}`, seals: [], vals: null, tamper: [] })),
      tasks: {}, reportAt: null, resAt: null, damaged: false,
      vote: { box: `v${S.r}`, seals: [], list: null, out: null, sab: null },
    };
  }
  // Hlášení po směně: stanoviště se sabotáží ("x") nebo s někým, kdo nestihl úkoly, je poškozené.
  function report(S, at) {
    const st = S.st; st.reportAt = at;
    for (const s of st.stations) {
      s.sab = s.vals ? s.vals.filter(v => v[0] === 'x').length : 0;
      s.slow = s.ids.filter(id => alive(S, id) && S.on[id] && (st.tasks[id] || 0) < MIN_TASKS);
      s.bad = s.sab > 0 || s.slow.length > 0;
    }
    st.damaged = st.stations.some(s => s.bad);
    if (st.damaged) S.hull--;
    if (S.hull <= 0) S.over = { at, win: 'sab', why: 'hull' };
  }
  // Konec porady: vyhozený hráč, pak kontrola konce hry.
  function result(S, at) {
    const st = S.st; st.resAt = at;
    S.hist.push({
      r: S.r, stations: st.stations.map(s => ({ ids: s.ids, name: s.name, sab: s.sab, slow: s.slow, open: !!s.vals, tamper: s.tamper })),
      damaged: st.damaged, votes: st.vote.list, out: st.vote.out, sab: st.vote.sab,
    });
    const sabs = S.team - sabOut(S), crew = S.n - Object.keys(S.out).length - sabs;
    if (sabs <= 0) S.over = { at, win: 'crew', why: 'caught' };
    else if (sabs >= crew) S.over = { at, win: 'sab', why: 'parity' };
  }
  // Posune hru do času t (termíny, které uplynuly bez tahu).
  function advance(S, t) {
    for (;;) {
      if (S.over) return;
      const st = S.st;
      if (!st) { if (t < S.t0) return; begin(S); continue; }
      if (st.reportAt == null) { if (t < sealAt(S) + CUT) return; report(S, sealAt(S) + CUT); continue; }
      if (st.resAt == null) { if (t < voteEnd(S) + VCUT) return; result(S, voteEnd(S) + VCUT); continue; }
      if (t < st.resAt + RESULT) return;
      if (S.r + 1 >= S.rounds) { S.over = { at: st.resAt + RESULT, win: 'crew', why: 'voyage' }; return; }
      S.r++; S.t0 = st.resAt + RESULT; S.st = null;
    }
  }
  // Nejbližší čas, kdy se stav změní bez tahu (do té doby nemusí pohled kopírovat stav).
  function due(S) {
    if (S.over) return Infinity;
    const st = S.st;
    if (!st) return S.t0;
    if (st.reportAt == null) return sealAt(S) + CUT;
    if (st.resAt == null) return voteEnd(S) + VCUT;
    return st.resAt + RESULT;
  }
  function apply(S, act) {
    if (act.a === '~off') S.on[act.id] = 0; else if (act.a === '~on' && act.id in S.on) S.on[act.id] = 1;
    advance(S, act.at);
    if (S.over || act.a === '~on' || act.a === '~off') return;
    const st = S.st, p = act.a.split('.');
    if (p[0] === 't') { // splněný úkol
      if (st && +p[1] === S.r && act.at >= S.t0 + ASSIGN && act.at < sealAt(S) + 800 && act.id in S.on) st.tasks[act.id] = (st.tasks[act.id] || 0) + 1;
      return;
    }
    if (!st) return;
    if (p[0] === '~s') {
      const s = st.stations.find(x => x.box === p[1]);
      if (s && st.reportAt == null) { if (s.ids.includes(act.id)) { if (!s.seals.includes(act.id)) s.seals.push(act.id); } else if (!s.tamper.includes(act.id)) s.tamper.push(act.id); }
      else if (p[1] === st.vote.box && st.resAt == null && !st.vote.seals.includes(act.id)) st.vote.seals.push(act.id);
      return;
    }
    if (p[0] === '~r') { // server vyhodil hráče (vždy těsně před otevřením hlasování)
      if (p[1] in S.on && alive(S, p[1])) { S.out[p[1]] = +p[2] ? 1 : 0; st.vote.out = p[1]; st.vote.sab = +p[2] ? 1 : 0; }
      return;
    }
    if (p[0] === '~o') {
      const list = p.slice(2).join('.'), vals = list ? list.split(',') : [];
      const s = st.stations.find(x => x.box === p[1]);
      if (s && st.reportAt == null) { s.vals = vals; if (st.stations.every(x => x.vals)) report(S, act.at); return; }
      if (p[1] === st.vote.box && st.reportAt != null && st.resAt == null && !S.over) {
        st.vote.list = vals.map(v => v.split(':')).filter(v => v.length === 2);
        result(S, act.at);
      }
    }
  }
  function view(S, t) {
    if (t < due(S)) return S;
    const V = structuredClone(S);
    advance(V, t);
    return V;
  }
  function phase(V, t) {
    if (V.over) return 'over';
    const st = V.st;
    if (!st) return V.r === 0 ? 'intro' : 'result';
    if (t < V.t0 + ASSIGN) return 'assign';
    if (t < sealAt(V)) return 'tasks';
    if (st.reportAt == null) return 'wait';
    if (t < meetAt(V)) return 'report';
    if (st.resAt == null) return t < voteEnd(V) ? 'meet' : 'count';
    return 'result';
  }

  // ── Dotykové úkoly (místní, do záznamu jde jen "splněno") ──
  const R = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const WIRE = ['#ff4f5e', '#ffd166', '#55f6ff', '#7dff9b'];
  const TASKS_ = {
    wires: { name: L('Propoj kabely', 'Connect the wires'), make(el, done, snd) {
      const n = 4, right = Kit.shuffle([0, 1, 2, 3], Math.random), linked = new Set();
      el.innerHTML = `<div class="sb-wires"><svg viewBox="0 0 300 220" preserveAspectRatio="none"><g class="sb-wl"></g><line class="sb-wdrag" x1="0" y1="0" x2="0" y2="0" hidden/></svg>
        ${[0, 1, 2, 3].map(i => `<button class="sb-plug l" data-c="${i}" style="--k:${WIRE[i]};top:${12 + i * 25}%"></button>`).join('')}
        ${right.map((c, i) => `<button class="sb-plug r" data-c="${c}" style="--k:${WIRE[c]};top:${12 + i * 25}%"></button>`).join('')}</div>`;
      const box = el.firstChild, svg = box.querySelector('svg'), g = svg.querySelector('.sb-wl'), drag = svg.querySelector('.sb-wdrag');
      let from = null;
      const pt = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 300, (e.clientY - r.top) / r.height * 220]; };
      const yOf = i => 220 * (0.12 + i * 0.25) + 14;
      function link(c, j) {
        if (linked.has(c)) return;
        if (right[j] !== c) { snd('error'); return; }
        linked.add(c); snd('tap');
        g.insertAdjacentHTML('beforeend', `<path d="M24 ${yOf(c)} C150 ${yOf(c)} 150 ${yOf(j)} 276 ${yOf(j)}" stroke="${WIRE[c]}"/>`);
        box.querySelectorAll(`[data-c="${c}"]`).forEach(b => b.classList.add('ok'));
        if (linked.size === n) done();
      }
      box.addEventListener('pointerdown', e => {
        const b = e.target.closest('.sb-plug'); if (!b) return;
        e.preventDefault();
        if (b.classList.contains('l')) { from = +b.dataset.c; box.querySelectorAll('.sb-plug.l').forEach(x => x.classList.toggle('sel', x === b)); const [x, y] = pt(e); drag.setAttribute('x1', 24); drag.setAttribute('y1', yOf(from)); drag.setAttribute('x2', x); drag.setAttribute('y2', y); drag.setAttribute('stroke', WIRE[from]); drag.hidden = false; try { box.setPointerCapture(e.pointerId); } catch (err) { /* bez capture */ } }
        else if (from != null) { link(from, [...box.querySelectorAll('.sb-plug.r')].indexOf(b)); from = null; drag.hidden = true; }
      });
      box.addEventListener('pointermove', e => { if (from == null || drag.hidden) return; const [x, y] = pt(e); drag.setAttribute('x2', x); drag.setAttribute('y2', y); });
      box.addEventListener('pointerup', e => {
        if (from == null) return; drag.hidden = true;
        const hit = document.elementFromPoint(e.clientX, e.clientY), b = hit && hit.closest && hit.closest('.sb-plug.r');
        if (b) { link(from, [...box.querySelectorAll('.sb-plug.r')].indexOf(b)); from = null; box.querySelectorAll('.sb-plug.l').forEach(x => x.classList.remove('sel')); }
      });
    } },
    valve: { name: L('Otoč ventilem dvakrát dokola', 'Turn the valve twice around'), make(el, done, snd) {
      el.innerHTML = `<div class="sb-valve"><svg viewBox="0 0 200 200"><circle class="sb-vring" cx="100" cy="100" r="92"/><circle class="sb-vprog" cx="100" cy="100" r="92" pathLength="100"/>
        <g class="sb-vwheel"><circle cx="100" cy="100" r="62"/>${[0, 60, 120, 180, 240, 300].map(a => `<line x1="100" y1="100" x2="${100 + 62 * Math.cos(a * Math.PI / 180)}" y2="${100 + 62 * Math.sin(a * Math.PI / 180)}"/>`).join('')}<circle cx="100" cy="100" r="16"/></g></svg><span>↻</span></div>`;
      const box = el.firstChild, svg = box.querySelector('svg'), wheel = svg.querySelector('.sb-vwheel'), prog = svg.querySelector('.sb-vprog');
      let last = null, total = 0, fin = false, ticks = 0;
      const ang = e => { const r = svg.getBoundingClientRect(); return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)); };
      box.addEventListener('pointerdown', e => { e.preventDefault(); last = ang(e); try { box.setPointerCapture(e.pointerId); } catch (err) { /* bez capture */ } });
      box.addEventListener('pointermove', e => {
        if (last == null || fin) return;
        const a = ang(e); let d = a - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; last = a;
        total = Math.max(0, total + d);
        const deg = total * 180 / Math.PI;
        wheel.style.transform = `rotate(${deg}deg)`; prog.style.strokeDasharray = `${Math.min(100, deg / 7.2)} 100`;
        if (Math.floor(deg / 90) > ticks) { ticks = Math.floor(deg / 90); snd('tap'); }
        if (deg >= 720) { fin = true; done(); }
      });
      box.addEventListener('pointerup', () => { last = null; });
    } },
    gauge: { name: L('Zastav ručičku v zeleném', 'Stop the needle in the green'), make(el, done, snd) {
      let hits = 0, lo = 0, raf = 0;
      const zone = () => { lo = 0.15 + Math.random() * 0.55; };
      zone();
      el.innerHTML = `<div class="sb-gauge"><svg viewBox="0 0 200 120"><path class="sb-garc" d="M20 105 A80 80 0 0 1 180 105"/><path class="sb-gzone" d="M20 105 A80 80 0 0 1 180 105" pathLength="100"/><line class="sb-gneedle" x1="100" y1="105" x2="100" y2="35"/><circle cx="100" cy="105" r="8"/></svg>
        <div class="sb-gdots"><i></i><i></i></div><button class="sb-big">${L('STOP', 'STOP')}</button></div>`;
      const box = el.firstChild, needle = box.querySelector('.sb-gneedle'), z = box.querySelector('.sb-gzone');
      const showZone = () => { z.style.strokeDasharray = `0 ${lo * 100} 18 100`; };
      showZone();
      const t0 = performance.now(), period = 1500 + Math.random() * 500;
      const pos = () => { const ph = ((performance.now() - t0) % period) / period; return ph < 0.5 ? ph * 2 : 2 - ph * 2; };
      const tick = () => { if (!box.isConnected) return; needle.style.transform = `rotate(${(pos() - 0.5) * 180}deg)`; raf = requestAnimationFrame(tick); };
      tick();
      box.querySelector('.sb-big').addEventListener('pointerdown', e => {
        e.preventDefault(); const p = pos();
        if (p >= lo && p <= lo + 0.18) { hits++; snd('tap'); box.querySelectorAll('.sb-gdots i')[hits - 1].classList.add('on'); if (hits >= 2) { cancelAnimationFrame(raf); done(); } else { zone(); showZone(); } }
        else { snd('error'); box.classList.remove('miss'); void box.offsetWidth; box.classList.add('miss'); }
      });
    } },
    code: { name: L('Zadej kód z obrazovky', 'Enter the code'), make(el, done, snd) {
      const code = Array.from({ length: 4 }, () => R(0, 9)).join('');
      let typed = '';
      el.innerHTML = `<div class="sb-code"><div class="sb-cshow">${code}</div><div class="sb-cin"></div><div class="sb-keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<i></i>' : `<button data-k="${k}">${k}</button>`).join('')}</div></div>`;
      const box = el.firstChild, inp = box.querySelector('.sb-cin');
      const show = () => { inp.innerHTML = [0, 1, 2, 3].map(i => `<b class="${typed[i] != null ? 'on' : ''}">${typed[i] != null ? typed[i] : ''}</b>`).join(''); };
      show();
      box.querySelector('.sb-keys').addEventListener('pointerdown', e => {
        const b = e.target.closest('button'); if (!b) return; e.preventDefault();
        if (b.dataset.k === '⌫') typed = typed.slice(0, -1); else typed += b.dataset.k;
        snd('tap');
        if (typed.length === 4) { if (typed === code) { show(); done(); return; } snd('error'); typed = ''; box.classList.remove('miss'); void box.offsetWidth; box.classList.add('miss'); }
        show();
      });
    } },
    sonar: { name: L('Klepni na všechny ozvěny', 'Tap every echo'), make(el, done, snd) {
      const pts = []; while (pts.length < 5) { const a = Math.random() * Math.PI * 2, d = 0.25 + Math.random() * 0.62, x = 50 + Math.cos(a) * d * 42, y = 50 + Math.sin(a) * d * 42; if (pts.every(([px, py]) => Math.hypot(px - x, py - y) > 17)) pts.push([x, y]); }
      let left = pts.length;
      el.innerHTML = `<div class="sb-sonar"><div class="sb-sweep"></div>${pts.map(([x, y], i) => `<button class="sb-echo" style="left:${x}%;top:${y}%;--d:${i * 0.25}s"></button>`).join('')}</div>`;
      el.firstChild.addEventListener('pointerdown', e => { const b = e.target.closest('.sb-echo'); if (!b || b.classList.contains('ok')) return; e.preventDefault(); b.classList.add('ok'); snd('tap'); if (--left === 0) done(); });
    } },
    switches: { name: L('Zapni všechny pojistky', 'Switch every breaker on'), make(el, done, snd) {
      const on = Array.from({ length: 8 }, () => Math.random() < 0.35);
      if (on.every(Boolean)) on[R(0, 7)] = false;
      el.innerHTML = `<div class="sb-sw">${on.map((v, i) => `<button class="${v ? 'on' : ''}" data-i="${i}"><i></i></button>`).join('')}</div>`;
      el.firstChild.addEventListener('pointerdown', e => {
        const b = e.target.closest('button'); if (!b) return; e.preventDefault();
        const i = +b.dataset.i; on[i] = !on[i]; b.classList.toggle('on', on[i]); snd(on[i] ? 'tap' : 'soft');
        if (on.every(Boolean)) done();
      });
    } },
  };
  const TASK_IDS = Object.keys(TASKS_);

  // ── Kreslení ──
  const esc = s => KitLive.esc(s);
  const ICON = {
    hull: '<svg viewBox="0 0 24 24"><path d="M3 13c2-3 5-4 9-4s7 1 9 4c-2 3-5 5-9 5s-7-2-9-5z"/><circle cx="9" cy="13" r="1.6"/><circle cx="14" cy="13" r="1.6"/><path d="M11 9V6h3"/></svg>',
    eye: '<svg viewBox="0 0 24 24"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
    warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  };

  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Sabotér se hraje jen online.', 'Sabotér is online only.')}</p>`; return { getState: () => null }; }
    el.innerHTML = `<div class="sb">
      <div class="sb-top"><div class="sb-hull" id="sbHull"></div><div class="sb-phase"><b id="sbPh"></b><span id="sbClock"></span></div><button class="sb-peek" id="sbPeek">${ICON.eye}<span>${L('Role', 'Role')}</span></button></div>
      <div class="sb-time"><u id="sbTime"></u></div>
      <div class="sb-main" id="sbMain"></div>
      <div class="sb-task" id="sbTask" hidden><div class="sb-tname" id="sbTName"></div><div class="sb-tbody" id="sbTBody"></div><div class="sb-tdone" id="sbTDone"></div></div>
      <div class="sb-sab" id="sbSab" hidden></div>
      <div class="sb-rolecard" id="sbRole" hidden></div>
    </div>`;
    const $ = s => el.querySelector(s);
    const main = $('#sbMain'), taskBox = $('#sbTask'), tBody = $('#sbTBody'), tName = $('#sbTName'), tDone = $('#sbTDone'), sabBox = $('#sbSab'), roleCard = $('#sbRole');
    const nick = id => esc(KitLive.nickOf(net, id));
    const color = id => KitLive.colorOf(net, id);
    const chip = (id, extra = '') => `<span class="sb-chip ${id === net.me ? 'me' : ''} ${extra}" style="--pc:${color(id)}"><i></i>${nick(id)}</span>`;
    const isSab = () => { const r = net.role; return !!r && r.card < r.team; };
    const mates = () => (net.role && net.role.mates) || [];
    let shown = '', sabotage = false, myVote = null, taskRound = -1, taskN = 0, lastTask = '', sent = {}, ended = false;
    const throttle = (key, ms = 1200) => { const t = performance.now(); if (sent[key] && t - sent[key] < ms) return false; sent[key] = t; return true; };

    // Podrž tlačítko Role: ukáže tvou roli (ať ji nikdo nezahlédne přes rameno).
    function roleHtml() {
      if (!net.role) return `<b>${L('Role se načítá…', 'Loading your role…')}</b>`;
      if (isSab()) return `<div class="sb-rc sab"><small>${L('Tvoje role', 'Your role')}</small><b>${L('SABOTÉR', 'SABOTEUR')}</b><p>${L('Potají poškozuj stanoviště a nenech se vyhodit.', 'Secretly damage the stations and don\'t get thrown out.')}</p>${mates().length ? `<p>${L('Tvůj parťák', 'Your partner')}: ${mates().map(id => chip(id)).join(' ')}</p>` : ''}</div>`;
      return `<div class="sb-rc crew"><small>${L('Tvoje role', 'Your role')}</small><b>${L('POSÁDKA', 'CREW')}</b><p>${L('Plň úkoly a najdi sabotéra.', 'Do your tasks and find the saboteur.')}</p></div>`;
    }
    const peek = $('#sbPeek');
    const showRole = on => { roleCard.hidden = !on; if (on) roleCard.innerHTML = roleHtml(); };
    peek.addEventListener('pointerdown', e => { e.preventDefault(); showRole(true); api.sound('soft'); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) peek.addEventListener(ev, () => showRole(false));

    function hullHtml(V) { return `${Array.from({ length: V.hull0 }, (_, i) => `<i class="${i < V.hull ? 'on' : ''}">${ICON.hull}</i>`).join('')}`; }
    function stationCard(V, s, opts2 = {}) {
      const [nm, col] = STATIONS[s.name];
      let status = '';
      if (opts2.result) {
        if (!s.open && !s.vals) status = `<em class="sb-st-res mute">${L('bez hlášení', 'no report')}</em>`;
        else if (s.bad) status = `<em class="sb-st-res bad">${ICON.warn}${s.sab ? L(`sabotáž ×${s.sab}`, `sabotage ×${s.sab}`) : L('porucha', 'failure')}</em>`;
        else status = `<em class="sb-st-res good">${ICON.ok}${L('v pořádku', 'all good')}</em>`;
      }
      const slow = opts2.result && s.slow && s.slow.length ? `<p class="sb-st-note">${ICON.clock}${L('Nestihl úkoly', 'Too slow')}: ${s.slow.map(id => nick(id)).join(', ')}</p>` : '';
      const tamper = s.tamper && s.tamper.length ? `<p class="sb-st-note bad">${ICON.warn}${L('Cizí zásah od', 'Tampered by')}: ${s.tamper.map(id => nick(id)).join(', ')}</p>` : '';
      const prog = opts2.progress ? s.ids.map(id => `<span class="sb-tp" style="--pc:${color(id)}"><b>${nick(id)}</b><em>${Array.from({ length: Math.max(MIN_TASKS, opts2.tasks[id] || 0) }, (_, k) => `<i class="${k < (opts2.tasks[id] || 0) ? 'on' : ''}"></i>`).join('')}</em></span>`).join('') : '';
      return `<div class="sb-st ${s.ids.includes(net.me) ? 'mine' : ''} ${opts2.result && s.bad ? 'bad' : ''}" style="--sc:${col}"><div class="sb-st-h"><b>${nm}</b>${status}</div>
        ${opts2.progress ? `<div class="sb-tps">${prog}</div>` : `<div class="sb-st-ids">${s.ids.map(id => chip(id)).join('')}</div>`}${slow}${tamper}</div>`;
    }
    function historyHtml(V) {
      if (!V.hist.length) return '';
      return `<details class="sb-hist" open><summary>${L('Deník plavby', 'Logbook')}</summary>${V.hist.slice().reverse().map(h => `<div class="sb-h"><span class="sb-h-r">${h.r + 1}</span><div>${h.stations.map(s => `<p class="${s.sab || (s.slow && s.slow.length) ? 'bad' : ''}">${s.sab ? ICON.warn : s.slow && s.slow.length ? ICON.clock : ICON.ok}${s.ids.map(id => `<b style="color:${color(id)}">${nick(id)}</b>`).join(' + ')}${s.sab ? ` <em>${L('sabotáž', 'sabotage')}${s.sab > 1 ? ` ×${s.sab}` : ''}</em>` : ''}${s.tamper.length ? ` <em>${L('zásah', 'tamper')}: ${s.tamper.map(nick).join(', ')}</em>` : ''}</p>`).join('')}
        ${h.out ? `<p class="out">${L('Vyhozen', 'Thrown out')}: <b style="color:${color(h.out)}">${nick(h.out)}</b> · ${h.sab ? L('sabotér', 'saboteur') : L('nevinný', 'innocent')}</p>` : ''}</div></div>`).join('')}</details>`;
    }
    function votesHtml(V) {
      const st = V.st, list = st.vote.list || [];
      const by = {}; for (const [voter, tgt] of list) (by[tgt] = by[tgt] || []).push(voter);
      const ids = V.ids.filter(id => alive(V, id) || id === st.vote.out);
      return `<div class="sb-votes">${ids.map(id => `<div class="sb-vrow ${id === st.vote.out ? 'out' : ''}">${chip(id)}<span>${(by[id] || []).map(v => `<i style="--pc:${color(v)}" title="${nick(v)}"></i>`).join('')}</span></div>`).join('')}
        <div class="sb-vrow skip"><span class="sb-chip"><i></i>${L('Přeskočit', 'Skip')}</span><span>${(by.skip || []).map(v => `<i style="--pc:${color(v)}"></i>`).join('')}</span></div></div>`;
    }
    function endHtml(V) {
      const crew = V.over.win === 'crew';
      const why = { hull: L('Trup ponorky nevydržel.', 'The hull gave way.'), parity: L('Sabotérů je na palubě stejně jako posádky.', 'The saboteurs are as many as the crew.'), caught: L('Všichni sabotéři jsou venku.', 'Every saboteur is out.'), voyage: L('Ponorka doplula do přístavu.', 'The submarine made it to port.'), empty: L('Na palubě zbylo příliš málo lidí.', 'Too few people left aboard.') }[V.over.why];
      const deal = net.deal, sabs = deal ? Object.keys(deal.cards).filter(id => deal.cards[id] < deal.team) : null;
      const known = Object.keys(V.out).filter(id => V.out[id] === 1);
      const list = sabs || (isSab() ? [net.me, ...mates()] : known);
      return `<div class="sb-end ${crew ? 'crew' : 'sab'}"><small>${L('Konec plavby', 'Voyage over')}</small><h2>${crew ? L('Vyhrává posádka', 'The crew wins') : L('Vyhrávají sabotéři', 'The saboteurs win')}</h2><p>${why}</p>
        <div class="sb-reveal"><small>${V.team > 1 ? L('Sabotéři byli', 'The saboteurs were') : L('Sabotér byl', 'The saboteur was')}</small><div>${list.length ? list.map(id => chip(id, 'big')).join('') : `<span class="k-muted">${L('odhalí se za chvilku…', 'revealing…')}</span>`}</div></div>${historyHtml(V)}</div>`;
    }

    function render(S, t) {
      if (ended && net.deal) modalReveal();
      const V = view(S, t), ph = phase(V, t), st = V.st, me = net.me, imOut = !alive(V, me);
      const myStation = st && st.stations.find(s => s.ids.includes(me));
      // hodiny fáze
      let from = 0, to = 1, label = '';
      if (ph === 'intro') { to = V.t0; label = L('Nalodění', 'Boarding'); }
      else if (ph === 'assign') { from = V.t0; to = V.t0 + ASSIGN; label = L(`Směna ${V.r + 1}/${V.rounds}`, `Shift ${V.r + 1}/${V.rounds}`); }
      else if (ph === 'tasks') { from = V.t0 + ASSIGN; to = sealAt(V); label = L(`Směna ${V.r + 1}/${V.rounds}`, `Shift ${V.r + 1}/${V.rounds}`); }
      else if (ph === 'wait') label = L('Hlášení…', 'Reporting…');
      else if (ph === 'report') { from = st.reportAt; to = meetAt(V); label = L('Hlášení', 'Report'); }
      else if (ph === 'meet') { from = meetAt(V); to = voteEnd(V); label = L('Porada', 'Meeting'); }
      else if (ph === 'count') label = L('Sčítání hlasů…', 'Counting votes…');
      else if (ph === 'result') { from = st.resAt; to = st.resAt + RESULT; label = L('Výsledek porady', 'Verdict'); }
      else label = L('Konec', 'The end');
      const left = to > from ? Math.max(0, Math.min(1, (to - t) / (to - from))) : 0;
      $('#sbTime').style.width = `${ph === 'over' || ph === 'wait' || ph === 'count' ? 0 : left * 100}%`;
      $('#sbTime').classList.toggle('hot', ph === 'tasks' && left < 0.25);
      $('#sbClock').textContent = to > from && ph !== 'over' && ph !== 'wait' && ph !== 'count' ? `${Math.ceil(Math.max(0, to - t) / 1000)} s` : '';
      $('#sbPh').textContent = label;

      // úkoly: jen pro člena stanoviště během směny
      const working = ph === 'tasks' && myStation && !imOut;
      if (working && taskRound !== V.r) { taskRound = V.r; taskN = 0; nextTask(); }
      taskBox.hidden = !working;
      sabBox.hidden = !(working && isSab());
      if (working) tDone.innerHTML = `${L('Splněno', 'Done')} <b>${st.tasks[me] || 0}</b>${(st.tasks[me] || 0) < MIN_TASKS ? ` · ${L(`aspoň ${MIN_TASKS}`, `at least ${MIN_TASKS}`)}` : ` ${ICON.ok}`}`;
      else if (taskRound !== -1 && ph !== 'tasks') { tBody.innerHTML = ''; }

      // síť: zapečetit, požádat o otevření, hlasovat
      if (st && !imOut && !V.over) netTick(V, t, ph, myStation);

      const key = `${ph}|${V.r}|${V.hull}|${st ? `${st.stations.map(s => `${s.seals.length}${s.vals ? 'o' : ''}${s.tamper.length}`).join()}|${ph === 'tasks' ? JSON.stringify(st.tasks) : ''}|${st.vote.seals.length}|${!!st.vote.list}` : ''}|${myVote}|${!!net.role}|${!!net.deal}|${sabotage}`;
      if (key === shown) return;
      shown = key;
      $('#sbHull').innerHTML = hullHtml(V);
      sabBox.innerHTML = `<button class="sb-sabbtn ${sabotage ? 'on' : ''}" id="sbSabBtn"><i></i><span>${sabotage ? L('Sabotáž nachystána', 'Sabotage armed') : L('Sabotovat tuto směnu', 'Sabotage this shift')}</span></button><small>${L('Vidíš jen ty. Úkoly dělej dál, ať nejsi nápadný.', 'Only you see this. Keep doing tasks so you don\'t stand out.')}</small>`;
      main.className = `sb-main ph-${ph}`;
      if (ph === 'intro') {
        main.innerHTML = `<div class="sb-intro"><div class="sb-sub"></div><h2>${L('Ponorka vyplouvá', 'The submarine sets sail')}</h2><p>${V.team > 1 ? L(`Na palubě jsou ${V.team} sabotéři.`, `There are ${V.team} saboteurs aboard.`) : L('Na palubě je jeden sabotér.', 'There is one saboteur aboard.')} ${L(`Ponorka vydrží ${V.hull0} poškození, plavba má ${V.rounds} směn.`, `The hull takes ${V.hull0} hits, the voyage has ${V.rounds} shifts.`)}</p>
          <div class="sb-hold" id="sbHold">${ICON.lock}<span>${L('Podrž a uvidíš svou roli', 'Hold to see your role')}</span></div></div>`;
        const h = $('#sbHold');
        h.addEventListener('pointerdown', e => { e.preventDefault(); h.classList.add('open'); h.innerHTML = roleHtml(); api.sound('soft'); });
        for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) h.addEventListener(ev, () => { if (h.classList.contains('open')) { h.classList.remove('open'); h.innerHTML = `${ICON.lock}<span>${L('Podrž a uvidíš svou roli', 'Hold to see your role')}</span>`; } });
        return;
      }
      if (ph === 'over') { main.innerHTML = endHtml(V); return; }
      if (ph === 'assign') {
        main.innerHTML = `<div class="sb-assign"><p class="sb-lead">${imOut ? L('Jsi mimo ponorku. Sleduj a raď v chatu.', 'You are off the boat. Watch and advise in the chat.') : myStation ? L(`Jdeš na stanoviště <b>${STATIONS[myStation.name][0]}</b>`, `You go to <b>${STATIONS[myStation.name][0]}</b>`) : L('Tuto směnu čekáš.', 'You sit this shift out.')}</p>${st.stations.map(s => stationCard(V, s)).join('')}</div>`;
        return;
      }
      if (ph === 'tasks') {
        main.innerHTML = `<div class="sb-progress">${st.stations.map(s => stationCard(V, s, { progress: true, tasks: st.tasks })).join('')}</div>`;
        return;
      }
      if (ph === 'wait') { main.innerHTML = `<div class="sb-wait"><div class="sb-sub small"></div><p>${L('Stanoviště hlásí výsledky…', 'The stations report…')}</p></div>`; return; }
      if (ph === 'report') {
        main.innerHTML = `<div class="sb-report"><h2 class="${st.damaged ? 'bad' : 'good'}">${st.damaged ? L('Ponorka utrpěla poškození!', 'The submarine took damage!') : L('Směna proběhla v pořádku', 'A clean shift')}</h2>${st.stations.map(s => stationCard(V, s, { result: true })).join('')}<p class="k-muted">${L('Za chvíli porada. Kdo za to může?', 'The meeting starts soon. Who did it?')}</p></div>`;
        return;
      }
      if (ph === 'meet' || ph === 'count') {
        const voted = st.vote.seals.includes(me), aliveIds = V.ids.filter(id => alive(V, id));
        main.innerHTML = `<div class="sb-meet"><p class="sb-lead">${imOut ? L('Jsi mimo ponorku, nehlasuješ.', 'You are off the boat and don\'t vote.') : voted ? L('Hlasoval jsi. Čeká se na ostatní…', 'You voted. Waiting for the others…') : L('Koho vyhodíte? Většina hráčů na palubě rozhodne. Domluvte se v chatu.', 'Who goes overboard? A majority of those aboard decides. Talk in the chat.')}</p>
          <div class="sb-pick ${voted || imOut ? 'locked' : ''}">${aliveIds.map(id => `<button data-v="${id}" class="${myVote === id ? 'sel' : ''} ${st.vote.seals.includes(id) ? 'did' : ''}" style="--pc:${color(id)}"><i></i><b>${nick(id)}${id === me ? ` <small>(${L('ty', 'you')})</small>` : ''}</b>${st.vote.seals.includes(id) ? `<em>${ICON.ok}</em>` : ''}</button>`).join('')}
          <button data-v="skip" class="skip ${myVote === 'skip' ? 'sel' : ''}"><b>${L('Přeskočit', 'Skip vote')}</b></button></div>
          ${voted || imOut ? '' : `<button class="k-btn primary sb-cast" id="sbCast" ${myVote ? '' : 'disabled'}>${L('Hlasovat', 'Vote')}</button>`}
          <div class="sb-now"><small>${L(`Směna ${V.r + 1}`, `Shift ${V.r + 1}`)}</small>${st.stations.map(s => stationCard(V, s, { result: true })).join('')}</div>
          ${historyHtml(V)}</div>`;
        main.querySelectorAll('.sb-pick button').forEach(b => b.addEventListener('click', () => { if (voted || imOut) return; myVote = b.dataset.v; api.sound('tap'); shown = ''; }));
        const cast = $('#sbCast');
        if (cast) cast.addEventListener('click', () => { if (!myVote) return; net.seal(st.vote.box, myVote); sent.vote = performance.now(); api.sound('tap'); cast.disabled = true; });
        return;
      }
      if (ph === 'result') {
        const out = st.vote.out;
        main.innerHTML = `<div class="sb-result">${out ? `<h2 class="${st.vote.sab ? 'good' : 'bad'}">${chip(out, 'big')}<span>${st.vote.sab ? L('BYL sabotér!', 'WAS a saboteur!') : L('nebyl sabotér.', 'was not a saboteur.')}</span></h2>` : `<h2>${L('Nikdo nebyl vyhozen.', 'Nobody was thrown out.')}</h2>`}${st.vote.list ? votesHtml(V) : `<p class="k-muted">${L('Hlasování se nesešlo.', 'The vote did not come together.')}</p>`}</div>`;
      }
    }
    sabBox.addEventListener('click', e => { if (!e.target.closest('#sbSabBtn')) return; sabotage = !sabotage; api.sound(sabotage ? 'error' : 'soft'); shown = ''; });

    function nextTask() {
      let id; do { id = TASK_IDS[Math.floor(Math.random() * TASK_IDS.length)]; } while (id === lastTask);
      lastTask = id;
      const r = taskRound, T = TASKS_[id];
      tName.textContent = T.name;
      tBody.innerHTML = '';
      const host = document.createElement('div'); host.className = `sb-t sb-t-${id}`; tBody.appendChild(host);
      let fin = false;
      T.make(host, () => {
        if (fin || r !== taskRound) return; fin = true; taskN++;
        net.send(`t.${r}`);
        api.sound('win');
        const b = host.getBoundingClientRect(); api.burst(b.left + b.width / 2, b.top + b.height / 2, 24);
        host.classList.add('fin');
        setTimeout(() => { if (r === taskRound && !taskBox.hidden) nextTask(); }, 450);
      }, n => api.sound(n));
    }

    function netTick(V, t, ph, myStation) {
      const st = V.st, me = net.me;
      if (st.reportAt == null && t >= sealAt(V)) {
        // na konci směny zapečetí každý člen naráz: časování nic neprozradí
        if (myStation && !myStation.seals.includes(me) && throttle(`s${V.r}`)) net.seal(myStation.box, isSab() && sabotage ? 'x' : 'o');
        for (const s of st.stations) {
          if (s.vals) continue;
          const here = s.ids.filter(id => V.on[id] && alive(V, id));
          if ((here.every(id => s.seals.includes(id)) || t >= sealAt(V) + OPEN_AFTER) && throttle(`o${s.box}`)) net.open(s.box);
        }
      }
      if (ph === 'tasks') sabotage = sabotage && isSab();
      if (st.reportAt != null && st.resAt == null && t >= meetAt(V)) {
        const v = st.vote, here = V.ids.filter(id => V.on[id] && alive(V, id));
        if (myVote && !v.seals.includes(me) && sent.vote && throttle('vote', 1500)) net.seal(v.box, myVote);
        if ((here.every(id => v.seals.includes(id)) || t >= voteEnd(V)) && v.seals.length && throttle(`o${v.box}`)) net.open(v.box);
      }
      if (ph === 'result' || ph === 'assign') { if (myVote) myVote = null; delete sent.vote; if (ph === 'assign') sabotage = false; }
    }

    const game = KitLive.run({
      net, init: () => init(P, net.players), apply, render, grace: 3000,
      onAct(S, a) {
        if (a.a.startsWith('~r.')) api.sound(a.a.endsWith('.1') ? 'win' : 'error');
        else if (a.a.startsWith('~o.s') && S.st && S.st.reportAt != null && S.st.reportAt === a.at) api.sound(S.st.damaged ? 'error' : 'soft');
      },
      endAt: S => { const V = view(S, net.now()); return V.over ? V.over.at : null; },
      onEnd(S) {
        if (ended) return; ended = true;
        const V = view(S, net.now()), won = (V.over.win === 'sab') === isSab();
        const title = won ? (isSab() ? L('Sabotáž se povedla!', 'Sabotage complete!') : L('Posádka vyhrála!', 'The crew wins!')) : (V.over.win === 'sab' ? L('Vyhráli sabotéři', 'The saboteurs win') : L('Posádka tě dostala', 'The crew got you'));
        if (won) api.solved({ score: 1, title }); else api.failed({ score: 0, title });
      },
    });
    // Konec: karty všech přijdou ze serveru, až skončí většina hráčů; ukážou se i v okně výsledku
    // (kit ho překresluje, proto se kontroluje každý snímek).
    net.onDeal = () => { shown = ''; };
    function modalReveal() {
      const box = document.querySelector('#kModal:not([hidden]) .k-result');
      if (box && !box.querySelector('.sb-modal-reveal')) {
        const d = net.deal, sabs = Object.keys(d.cards).filter(id => d.cards[id] < d.team);
        const h = box.querySelector('h2');
        if (h) h.insertAdjacentHTML('afterend', `<div class="sb-modal-reveal"><small>${sabs.length > 1 ? L('Sabotéři', 'Saboteurs') : L('Sabotér', 'Saboteur')}</small><div>${sabs.map(id => chip(id, 'big')).join('')}</div></div>`);
      }
    }
    net.onRole = () => { shown = ''; };
    return {
      getState: () => null,
      destroy() { game.stop(); },
      _state: () => view(game.state, net.now()),
      _phase: () => phase(view(game.state, net.now()), net.now()),
      _finishTask: () => { const r = taskRound; if (r < 0 || taskBox.hidden) return false; net.send(`t.${r}`); return true; },
      _sabotage: on => { sabotage = !!on; shown = ''; },
      _vote: id => { const V = view(game.state, net.now()); if (!V.st) return; myVote = id; net.seal(V.st.vote.box, id); sent.vote = performance.now(); shown = ''; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="sb-art" viewBox="0 0 160 110"><defs><radialGradient id="sbg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#3fe0c5" stop-opacity=".35"/><stop offset="1" stop-color="#3fe0c5" stop-opacity="0"/></radialGradient></defs>
      <circle cx="80" cy="55" r="52" fill="url(#sbg)"/><path d="M22 62c8-14 30-20 58-20s50 6 58 20c-8 14-30 20-58 20S30 76 22 62z" fill="#0e3a48" stroke="#3fe0c5" stroke-width="2"/>
      <path d="M70 42V28h18v14" fill="#0e3a48" stroke="#3fe0c5" stroke-width="2"/><path d="M82 28v-8h8" stroke="#3fe0c5" stroke-width="2" fill="none"/>
      <circle cx="56" cy="62" r="6" fill="#55f6ff"/><circle cx="80" cy="62" r="6" fill="#55f6ff"/><circle cx="104" cy="62" r="6" fill="#ff4f5e"/>
      <path d="M138 62l12-8v16z" fill="#3fe0c5"/></svg>`;
  }

  return { DIFFS, SECRET, generate, init, apply, view, phase, advance, create, art, _T: { INTRO, ASSIGN, TASKS, CUT, REPORT, MEET, VCUT, RESULT, MIN_TASKS } };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'saboter', title: 'SABOTÉR', wording: 'win', onlineOnly: true,
  palette: { a: '#3fe0c5', b: '#ff4f5e', c: '#1f6f8b', bg: '#031722' },
  tagline: Kit.L('Ponorka, posádka a mezi vámi tajný sabotér. Plňte na mobilu rychlé úkoly, sledujte, kde se co pokazí, a vyhoďte toho pravého. Jen online, 4–8 hráčů.', 'A submarine, a crew and a secret saboteur among you. Do quick tasks on your phone, watch where things break and throw the right one out. Online only, 4–8 players.'),
  diffs: Saboter.DIFFS, generate: Saboter.generate, create: Saboter.create, art: Saboter.art,
  online: { kind: 'live', min: 4, max: 8, secret: Saboter.SECRET, unit: Kit.L('výher', 'wins') },
  rules: Kit.L(`<p>Sabotér je hra na odhalování zrádce jen online, pro 4 až 8 hráčů. Hrát jde v jedné místnosti i na dálku přes chat.</p>
    <ul><li>Na začátku dostane každý tajnou roli: <b>posádka</b>, nebo <b>sabotér</b> (v 6–8 hráčích jsou dva a znají se). Roli uvidíš, když podržíš tlačítko <b>Role</b>.</li>
    <li>Každá <b>směna</b> rozdělí hráče do dvou stanovišť. Na mobilu plníš rychlé dotykové úkoly: kabely, ventil, kód, sonar, pojistky a tlakoměr. Splň aspoň ${2}, jinak stanoviště selže kvůli tobě.</li>
    <li>Sabotér úkoly dělá taky, ale může stanoviště potají <b>sabotovat</b>. Po směně se ukáže, které stanoviště selhalo, ne kdo to byl. Každá směna s poruchou stojí ponorku jeden díl trupu (trup vydrží 3 poruchy, v 6–8 hráčích 4).</li>
    <li>Pak je <b>porada</b>: hlasujte, koho vyhodit. Vyhozen je, kdo dostane hlasy většiny hráčů na palubě, a hned se ukáže, jestli byl sabotér. Hlasy se ukážou, až hlasují všichni.</li>
    <li><b>Posádka vyhrává</b>, když vyhodí všechny sabotéry, nebo když ponorka vydrží celou plavbu (6 směn, v 7–8 hráčích 7). <b>Sabotéři vyhrávají</b>, když se trup rozpadne, nebo když jich je na palubě stejně jako posádky.</li></ul>`,
    `<p>Sabotér is an online-only hidden-traitor game for 4 to 8 players. Play in one room or remotely over the chat.</p>
    <ul><li>Everyone gets a secret role: <b>crew</b> or <b>saboteur</b> (two with 6–8 players, and they know each other). Hold the <b>Role</b> button to see yours.</li>
    <li>Every <b>shift</b> splits the players into two stations. On your phone you do quick touch tasks: wires, a valve, a code, sonar, breakers and a gauge. Finish at least ${2}, or the station fails because of you.</li>
    <li>The saboteur does tasks too, but can secretly <b>sabotage</b> the station. After the shift you see which station failed, not who did it. Every shift with a failure costs the submarine one hull piece (the hull takes 3 failures, 4 with 6–8 players).</li>
    <li>Then comes the <b>meeting</b>: vote whom to throw out. Whoever gets the votes of a majority of the players aboard is out, and you see at once whether they were a saboteur. Votes show once everyone has voted.</li>
    <li><b>The crew wins</b> by throwing out every saboteur, or if the submarine survives the voyage (6 shifts, 7 with 7–8 players). <b>The saboteurs win</b> if the hull breaks, or once they are as many as the crew aboard.</li></ul>`),
});
