'use strict';
// ── SOUČTY · Windowling, jen online ──────────────────────────────────────────
// Všichni hráči hrají na jedné společné ploše číslic. Tahem prstu spoj sousední políčka
// (stranou), jejichž součet je přesně cílové číslo: políčka jsou tvoje, zmizí a shora
// dopadnou nová. Kdo je u čísla dřív (pořadí určuje server), ten ho má. 90 sekund.
// Políčko má stálé id (sloupec × 10000 + pořadí v sloupci), nová čísla dává seed sloupce,
// takže plocha je u všech stejná. Tah = seznam id, např. "20003,30003,30004".
const Soucty = (() => {
  const L = Kit.L;
  const W = 6, H = 8, TIME = 90000, MAX_PATH = 10;
  const DIFFS = [
    { id: 'ten', name: L('Desítky', 'Tens'), note: L('cíl 10', 'target 10'), target: 10 },
    { id: 'fifteen', name: L('Patnáctky', 'Fifteens'), note: L('cíl 15', 'target 15'), target: 15 },
  ];
  const value = (seed, c, k) => 1 + Math.floor(Kit.rng(Kit.hash(`soucty:${seed}:${c}:${k}`))() * 9);

  function generate(seed, diffId) {
    const D = DIFFS.find(d => d.id === diffId) || DIFFS[0];
    return { seed, target: D.target };
  }

  // ── Pravidla nad záznamem tahů ──
  function init(P, players) {
    // sloupce odspodu nahoru; next = kolik políček už sloupec vydal
    const cols = [], next = [];
    for (let c = 0; c < W; c++) { cols.push([]); for (let k = 0; k < H; k++) cols[c].push({ id: c * 10000 + k, v: value(P.seed, c, k) }); next.push(H); }
    const S = { P, cols, next, score: Object.fromEntries(players.map(p => [p.id, 0])), cells: Object.fromEntries(players.map(p => [p.id, 0])), pres: KitLive.presence(players), last: null, n: 0 };
    unstick(S);
    return S;
  }
  // Plocha bez jediného tahu se celá vymění za nová čísla (u všech stejně).
  function unstick(S) {
    for (let i = 0; i < 20 && !anyMove(S); i++) for (let c = 0; c < W; c++) S.cols[c] = S.cols[c].map(() => { const k = S.next[c]++; return { id: c * 10000 + k, v: value(S.P.seed, c, k) }; });
  }
  function where(S, id) {
    const c = Math.floor(id / 10000); if (c < 0 || c >= W) return null;
    const y = S.cols[c].findIndex(x => x.id === id);
    return y < 0 ? null : { c, y, v: S.cols[c][y].v };
  }
  // Je tah platný na současné ploše? Vrátí políčka, nebo null.
  function check(S, ids) {
    if (ids.length < 2 || ids.length > MAX_PATH || new Set(ids).size !== ids.length) return null;
    const cells = ids.map(id => where(S, id));
    if (cells.some(x => !x)) return null;
    for (let i = 1; i < cells.length; i++) if (Math.abs(cells[i].c - cells[i - 1].c) + Math.abs(cells[i].y - cells[i - 1].y) !== 1) return null;
    return cells.reduce((s, x) => s + x.v, 0) === S.P.target ? cells : null;
  }
  const points = n => n * n;
  function apply(S, act) {
    S.pres.apply(act);
    if (act.a[0] === '~' || act.at > TIME || !(act.id in S.score)) return;
    if (!/^\d{1,6}(,\d{1,6}){1,9}$/.test(act.a)) return;
    const ids = act.a.split(',').map(Number), cells = check(S, ids);
    if (!cells) { S.last = { id: act.id, ids, ok: false, n: ++S.n }; return; }
    const gone = new Set(ids);
    for (let c = 0; c < W; c++) {
      const keep = S.cols[c].filter(x => !gone.has(x.id));
      while (keep.length < H) { const k = S.next[c]++; keep.push({ id: c * 10000 + k, v: value(S.P.seed, c, k) }); }
      S.cols[c] = keep;
    }
    unstick(S);
    S.score[act.id] += points(ids.length); S.cells[act.id] += ids.length;
    S.last = { id: act.id, ids, ok: true, n: ++S.n, cells: cells.map(x => [x.c, x.y]) };
  }
  // Má plocha aspoň jeden platný tah? (jen nápověda pro hráče, pravidla to nepotřebují)
  function anyMove(S) {
    const at = (c, y) => (c >= 0 && c < W && y >= 0 && y < H ? S.cols[c][y].v : 0);
    const seen = new Set();
    function dfs(c, y, sum, len) {
      if (sum === S.P.target) return len >= 2;
      if (sum > S.P.target || len >= MAX_PATH) return false;
      for (const [dc, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nc = c + dc, ny = y + dy, v = at(nc, ny), k = nc * 100 + ny;
        if (!v || seen.has(k)) continue;
        seen.add(k); const ok = dfs(nc, ny, sum + v, len + 1); seen.delete(k);
        if (ok) return true;
      }
      return false;
    }
    for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) { seen.clear(); seen.add(c * 100 + y); if (dfs(c, y, at(c, y), 1)) return true; }
    return false;
  }

  // ── Kreslení a ovládání ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Součty se hrají jen online.', 'Součty is online only.')}</p>`; return { getState: () => null }; }
    el.innerHTML = `<div class="sc-wrap">
      <div class="sc-top" id="scTop"></div>
      <div class="sc-head"><div><small>${L('CÍL', 'TARGET')}</small><b>${P.target}</b></div><div class="sc-sum"><small>${L('SOUČET', 'SUM')}</small><b id="scSum">0</b></div><div><small>${L('ČAS', 'TIME')}</small><b id="scTime">1:30</b></div></div>
      <div class="sc-board" id="scBoard" style="--w:${W};--h:${H}"><svg class="sc-line" id="scLine"></svg></div>
      <div class="sc-msg" id="scMsg"></div></div>`;
    const top = el.querySelector('#scTop'), bd = el.querySelector('#scBoard'), sumEl = el.querySelector('#scSum'), timeEl = el.querySelector('#scTime'), msg = el.querySelector('#scMsg'), line = el.querySelector('#scLine');
    const els = new Map();
    let path = [], drawn = -1, fading = new Set();
    const pos = (c, y) => `translate(calc(${c} * var(--c)), calc(${H - 1 - y} * var(--c)))`;
    function draw(S) {
      const live = new Set();
      for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) {
        const x = S.cols[c][y]; live.add(x.id);
        let b = els.get(x.id);
        if (!b) {
          b = document.createElement('div'); b.className = 'sc-c'; b.dataset.id = x.id; b.innerHTML = `<b>${x.v}</b>`;
          // nové číslo přiletí shora
          b.style.transition = 'none'; b.style.transform = pos(c, H + 1); bd.appendChild(b); b.offsetWidth; b.style.transition = '';
          els.set(x.id, b);
        }
        b.style.transform = pos(c, y); b.dataset.c = c; b.dataset.y = y;
      }
      for (const [id, b] of els) if (!live.has(id) && !fading.has(id)) {
        fading.add(id); b.classList.add('gone'); els.delete(id);
        setTimeout(() => { b.remove(); fading.delete(id); }, 420);
      }
      // cesta, která už neplatí (někdo byl rychlejší), se zruší
      if (path.length && path.some(id => !els.has(id))) setPath([]);
      top.innerHTML = KitLive.scoreboard(net, S.score, { off: id => !S.pres.has(id) });
    }
    function flash(S) {
      const l = S.last; if (!l || !l.ok) return;
      const col = KitLive.colorOf(net, l.id);
      for (const id of l.ids) { const b = bd.querySelector(`.sc-c[data-id="${id}"]`); if (b) { b.style.setProperty('--pc', col); b.classList.add('own'); } }
      msg.innerHTML = `<b style="color:${col}">${KitLive.esc(KitLive.nickOf(net, l.id))}</b> +${points(l.ids.length)}`;
      if (l.id === net.me) {
        api.sound(l.ids.length >= 4 ? 'line' : 'place');
        const r = bd.getBoundingClientRect(), c = bd.clientWidth / W;
        const [cx, cy] = l.cells.reduce(([a, b], [x, y]) => [a + x, b + y], [0, 0]).map(v => v / l.cells.length);
        api.burst(r.left + (cx + 0.5) * c, r.top + (H - cy - 0.5) * c, 10 + l.ids.length * 4);
      }
    }
    function setPath(p) {
      path = p;
      for (const b of bd.querySelectorAll('.sc-c.sel')) b.classList.remove('sel');
      let sum = 0; const pts = [];
      const c = bd.clientWidth / W;
      for (const id of path) { const b = els.get(id); if (!b) continue; b.classList.add('sel'); sum += +b.textContent; pts.push(`${(+b.dataset.c + 0.5) * c},${(H - 1 - b.dataset.y + 0.5) * c}`); }
      sumEl.textContent = sum;
      const sc = sumEl.parentElement; sc.classList.toggle('ok', sum === P.target && path.length > 1); sc.classList.toggle('over', sum > P.target);
      line.innerHTML = pts.length > 1 ? `<polyline points="${pts.join(' ')}"/>` : '';
    }
    const game = KitLive.run({
      net, init: () => init(P, net.players), apply,
      render(S, t, dirty) {
        if (dirty) { draw(S); if (S.n !== drawn) { drawn = S.n; flash(S); } }
        const left = Math.max(0, Math.ceil((TIME - t) / 1000));
        timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        timeEl.parentElement.classList.toggle('hot', left <= 10 && left > 0);
        bd.classList.toggle('done', t >= TIME);
        if (t >= TIME && !msg.dataset.end) { msg.dataset.end = 1; setPath([]); msg.innerHTML = L('Čas! Počítám body…', 'Time! Counting…'); }
      },
      onAct(S, a) { if (S.last && S.last.n === S.n && !S.last.ok && a.id === net.me && a.a[0] !== '~') { api.sound('error'); } },
      endAt: () => TIME,
      onEnd(S) {
        const mine = S.score[net.me] || 0, best = Math.max(...Object.values(S.score));
        api.solved({ score: mine, title: mine && mine === best ? L('Nejrychlejší počty!', 'Fastest sums!') : L('Konec hry', 'Game over') });
      },
    });
    function fit() {
      const vw = (document.getElementById('kView') || el).clientWidth - 24, hh = innerHeight - 260;
      bd.style.setProperty('--c', Math.max(34, Math.min(Math.floor(vw / W), Math.floor(hh / H), 72)) + 'px');
      setPath(path);
    }
    fit(); addEventListener('resize', fit);

    // tah prstem: začni na čísle, táhni přes sousedy, pusť; zpět o krok vrátí poslední číslo
    let dragging = false;
    const cellAt = (x, y) => { const b = document.elementFromPoint(x, y); const c = b && b.closest && b.closest('.sc-c'); return c && !c.classList.contains('gone') && bd.contains(c) ? +c.dataset.id : null; };
    const adj = (a, b) => { const A = els.get(a), B = els.get(b); return A && B && Math.abs(A.dataset.c - B.dataset.c) + Math.abs(A.dataset.y - B.dataset.y) === 1; };
    function over(id) {
      if (id == null) return;
      const i = path.indexOf(id);
      if (i >= 0) { if (i === path.length - 2) setPath(path.slice(0, -1)); return; }
      if (path.length && !adj(path[path.length - 1], id)) return;
      if (path.length >= MAX_PATH) return;
      setPath(path.concat(id)); api.sound('tap');
    }
    function finish() {
      dragging = false;
      if (path.length > 1 && net.now() < TIME && +sumEl.textContent === P.target) net.send(path.join(','));
      else if (path.length > 1) api.sound('error');
      setPath([]);
    }
    bd.addEventListener('pointerdown', e => {
      if (net.now() >= TIME || net.now() < 0) return;
      const id = cellAt(e.clientX, e.clientY); if (id == null) return;
      e.preventDefault(); dragging = true; setPath([]); over(id);
      try { bd.setPointerCapture(e.pointerId); } catch (err) { /* nepodporováno */ }
    });
    bd.addEventListener('pointermove', e => { if (dragging) over(cellAt(e.clientX, e.clientY)); });
    bd.addEventListener('pointerup', () => { if (dragging) finish(); });
    bd.addEventListener('pointercancel', () => { dragging = false; setPath([]); });

    return {
      getState: () => null,
      destroy() { game.stop(); removeEventListener('resize', fit); },
      _state: () => game.state,
      _move: () => { const S = game.state; for (let c = 0; c < W; c++) for (let y = 0; y < H; y++) for (const [dc, dy] of [[1, 0], [0, 1]]) { const a = S.cols[c][y], bc = S.cols[c + dc], b = bc && bc[y + dy]; if (b && a.v + b.v === P.target) return `${a.id},${b.id}`; } return null; },
    };
  }

  function art(el) {
    const v = [3, 7, 2, 5, 8, 1, 4, 6, 9, 2, 6, 4];
    el.innerHTML = `<div class="sc-art">${v.map((x, i) => `<i class="${[1, 2, 5].includes(i) ? 'on' : ''}">${x}</i>`).join('')}</div>`;
  }

  return { DIFFS, W, H, TIME, generate, init, apply, check, anyMove, create, art };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'soucty', title: 'SOUČTY', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Jedna plocha čísel pro všechny. Spoj prstem sousedy, které dají cílový součet, a seber je dřív než ostatní. 2–8 hráčů, 90 sekund.', 'One board of digits for everyone. Swipe neighbours that add up to the target and grab them before the others do. 2–8 players, 90 seconds.'),
  diffs: Soucty.DIFFS, generate: Soucty.generate, create: Soucty.create, art: Soucty.art,
  online: { kind: 'live', min: 2, unit: Kit.L('b.', 'pts') },
  rules: Kit.L(`<p>Součty se hrají jen online, ve 2 až 8 hráčích, všichni na <b>jedné společné ploše</b>.</p>
    <ul><li>Tahem prstu spoj čísla, která spolu sousedí stranou (ne úhlopříčně) a dají přesně <b>cílový součet</b> (10 nebo 15).</li>
    <li>Pusť prst: spojená čísla jsou tvoje, zmizí a shora dopadnou nová. Krok zpět vrátí poslední číslo z cesty.</li>
    <li>Body: cesta z n čísel dá n² (2 čísla = 4 b., 4 čísla = 16 b.). Delší cesty se vyplatí, ale kdo je u čísel dřív, ten je má.</li>
    <li>Hra trvá 90 sekund. Vyhrává nejvíc bodů.</li></ul>`,
    `<p>Součty is online only, for 2 to 8 players, all on <b>one shared board</b>.</p>
    <ul><li>Swipe across digits that touch by their sides (not diagonally) and add up to exactly the <b>target</b> (10 or 15).</li>
    <li>Lift your finger: the digits are yours, they vanish and new ones drop in. Stepping back removes the last digit from the path.</li>
    <li>Score: a path of n digits gives n² (2 digits = 4, 4 digits = 16). Longer paths pay off, but whoever is first gets the digits.</li>
    <li>A game lasts 90 seconds. Most points wins.</li></ul>`),
});
