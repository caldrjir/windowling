'use strict';
// ── POSTŘEH · Windowling, jen online ─────────────────────────────────────────
// Postřehovka pro 2–8 hráčů na mobilu. Každé kolo ukáže úkol (najdi tvar, lichý kousek,
// největší číslo, počet teček) a mřížku dlaždic. Bod bere, kdo první klepne správně
// (pořadí určuje server); kdo klepne špatně, má do konce kola stop.
// Stav je čistá funkce záznamu tahů (KitLive): tah "r.i" = v kole r klepnutí na dlaždici i.
const Postreh = (() => {
  const L = Kit.L;
  const ROUNDS = 12, ROUND_MAX = 7000, GAP = 1500, FIRST = 400;
  const DIFFS = [
    { id: 'normal', name: L('Normální', 'Normal'), note: L('4×4 dlaždice', '4×4 tiles'), n: 4 },
    { id: 'hard', name: L('Rychlík', 'Hard'), note: L('5×5 dlaždic', '5×5 tiles'), n: 5 },
  ];
  const SHAPES = [
    '<circle cx="12" cy="12" r="7.5"/>',
    '<path d="M12 3.5l8.5 8.5-8.5 8.5-8.5-8.5z"/>',
    '<path d="M12 4l8.5 15h-17z"/>',
    '<rect x="5" y="5" width="14" height="14" rx="2.5"/>',
    '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    '<path d="M12 3.5l7.4 4.25v8.5L12 20.5l-7.4-4.25v-8.5z"/>',
  ];
  const COLS = ['#ff5f7e', '#ffc04d', '#3ddc97', '#5d9bff', '#c06bff'];
  const TYPES = ['find', 'odd', 'max', 'count'];

  // Kolo r: druh úkolu, dlaždice a správná odpověď. Stejné pro všechny (seed kola).
  function round(seed, r, n) {
    const rnd = Kit.rng(Kit.hash(`postreh:${seed}:${r}`)), N = n * n, pick = k => Math.floor(rnd() * k);
    const type = TYPES[(r + (seed % 4)) % 4];
    const at = pick(N);
    if (type === 'find') {
      const s = pick(SHAPES.length), c = pick(COLS.length), tiles = [];
      for (let i = 0; i < N; i++) {
        if (i === at) { tiles.push({ s, c }); continue; }
        // návnady: polovina má stejný tvar nebo stejnou barvu
        let t;
        do { const near = rnd() < 0.55; t = near ? (rnd() < 0.5 ? { s, c: pick(COLS.length) } : { s: pick(SHAPES.length), c }) : { s: pick(SHAPES.length), c: pick(COLS.length) }; } while (t.s === s && t.c === c);
        tiles.push(t);
      }
      return { type, tiles, answer: at, target: { s, c } };
    }
    if (type === 'odd') {
      const s = pick(SHAPES.length), c = pick(COLS.length), tiles = [];
      const byShape = rnd() < 0.5;
      const os = byShape ? (s + 1 + pick(SHAPES.length - 1)) % SHAPES.length : s, oc = byShape ? c : (c + 1 + pick(COLS.length - 1)) % COLS.length;
      for (let i = 0; i < N; i++) tiles.push(i === at ? { s: os, c: oc } : { s, c });
      return { type, tiles, answer: at };
    }
    if (type === 'max') {
      const pool = []; for (let v = 10; v < 100; v++) pool.push(v);
      Kit.shuffle(pool, rnd);
      const nums = pool.slice(0, N), max = Math.max(...nums);
      return { type, tiles: nums.map(v => ({ v })), answer: nums.indexOf(max) };
    }
    const k = 3 + pick(Math.min(N, 12) - 2), nums = [];
    for (let v = 1; v <= N; v++) nums.push(v);
    Kit.shuffle(nums, rnd);
    const dots = []; // tečky na volných místech 6×4
    const spots = Kit.shuffle(Array.from({ length: 24 }, (_, i) => i), rnd).slice(0, k);
    for (const p of spots) dots.push([p % 6, (p / 6) | 0]);
    return { type, tiles: nums.map(v => ({ v })), answer: nums.indexOf(k), dots, k };
  }

  function generate(seed, diffId) {
    const D = DIFFS.find(d => d.id === diffId) || DIFFS[0];
    const rounds = []; for (let r = 0; r < ROUNDS; r++) rounds.push(round(seed, r, D.n));
    return { n: D.n, rounds };
  }

  // ── Pravidla nad záznamem tahů ──
  function init(P, players) {
    const pres = KitLive.presence(players);
    return { P, pres, r: 0, start: FIRST, end: null, winner: null, locked: new Set(), score: Object.fromEntries(players.map(p => [p.id, 0])), log: [], over: null };
  }
  // Posune hru do času t: kola, která vypršela, a přestávky mezi nimi.
  function advance(S, t) {
    for (;;) {
      if (S.over != null) return;
      if (S.end == null && t >= S.start + ROUND_MAX) { S.end = S.start + ROUND_MAX; S.winner = null; }
      if (S.end != null && t >= S.end + GAP) {
        S.log.push({ r: S.r, winner: S.winner });
        S.r++; S.start = S.end + GAP; S.end = null; S.winner = null; S.locked = new Set();
        if (S.r >= ROUNDS) { S.over = S.start - GAP; return; }
        continue;
      }
      return;
    }
  }
  function apply(S, act) {
    S.lastTap = null;
    S.pres.apply(act);
    advance(S, act.at);
    if (act.a[0] === '~' || S.over != null) return;
    const m = /^(\d+)\.(\d+)$/.exec(act.a); if (!m) return;
    const r = +m[1], i = +m[2];
    if (r !== S.r || S.end != null || act.at < S.start || S.locked.has(act.id) || !(act.id in S.score)) return;
    const R = S.P.rounds[r]; if (i >= R.tiles.length) return;
    if (i === R.answer) { S.winner = act.id; S.end = act.at; S.score[act.id]++; S.lastTap = { id: act.id, i, ok: true }; return; }
    S.locked.add(act.id); S.lastTap = { id: act.id, i, ok: false };
    // všichni přítomní mají stop: kolo končí bez bodu
    if (S.pres.active().every(id => S.locked.has(id))) { S.end = act.at; S.winner = null; }
  }
  // Pohled v čase t bez změny stavu (místní hodiny stav nemění, jen tahy).
  function view(S, t) {
    if (S.over != null || (S.end == null && t < S.start + ROUND_MAX) || (S.end != null && t < S.end + GAP)) return S;
    const V = { ...S, locked: new Set(S.locked), log: S.log.slice() };
    advance(V, t);
    return V;
  }

  // ── Kreslení ──
  const svg = (t, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" style="--k:${COLS[t.c]}">${SHAPES[t.s]}</svg>`;
  function prompt(R) {
    if (R.type === 'find') return `<span>${L('Najdi', 'Find')}</span>${svg(R.target, 'pr-target')}`;
    if (R.type === 'odd') return `<span>${L('Najdi ten jiný', 'Find the odd one')}</span>`;
    if (R.type === 'max') return `<span>${L('Největší číslo', 'Biggest number')}</span>`;
    return `<span>${L('Kolik je teček?', 'How many dots?')}</span><svg class="pr-dots" viewBox="0 0 60 40">${R.dots.map(([x, y]) => `<circle cx="${x * 10 + 5 + ((y % 2) * 2)}" cy="${y * 10 + 5}" r="3.2"/>`).join('')}</svg>`;
  }

  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Postřeh se hraje jen online.', 'Postřeh is online only.')}</p>`; return { getState: () => null }; }
    el.innerHTML = `<div class="pr-wrap">
      <div class="pr-top" id="prTop"></div>
      <div class="pr-prompt" id="prPrompt"></div>
      <div class="pr-time"><u id="prTime"></u></div>
      <div class="pr-grid" id="prGrid" style="--n:${P.n}"></div>
      <div class="pr-msg" id="prMsg"></div></div>`;
    const top = el.querySelector('#prTop'), pr = el.querySelector('#prPrompt'), grid = el.querySelector('#prGrid'), msg = el.querySelector('#prMsg'), bar = el.querySelector('#prTime');
    let shown = '', pressed = -1;
    const nick = id => KitLive.esc(KitLive.nickOf(net, id));
    function render(S, t) {
      const V = view(S, t), R = P.rounds[Math.min(V.r, ROUNDS - 1)];
      const key = `${V.r}|${V.end}|${V.winner}|${[...V.locked].join()}|${JSON.stringify(V.score)}|${V.over}|${t < V.start}`;
      // čas kola
      const left = V.over != null || V.end != null ? 0 : t < V.start ? 1 : Math.max(0, 1 - (t - V.start) / ROUND_MAX);
      bar.style.width = `${left * 100}%`;
      if (key === shown) return;
      shown = key;
      top.innerHTML = `<b class="pr-round">${Math.min(V.r + 1, ROUNDS)}/${ROUNDS}</b>${KitLive.scoreboard(net, V.score, { off: id => !S.pres.has(id) })}`;
      if (V.over != null) {
        const best = Math.max(...Object.values(V.score)), win = Object.keys(V.score).filter(id => V.score[id] === best);
        pr.innerHTML = `<span>${L('Konec!', 'Finished!')}</span>`; grid.innerHTML = '';
        msg.innerHTML = best ? `<b>${win.map(nick).join(', ')}</b> · ${best} ${L('b.', 'pts')}` : '';
        return;
      }
      if (t < V.start) { pr.innerHTML = `<span>${L('Připrav se…', 'Get ready…')}</span>`; grid.innerHTML = ''; msg.innerHTML = V.r ? lastLine(V) : ''; grid.classList.remove('done'); return; }
      pr.innerHTML = prompt(R);
      const me = V.locked.has(net.me);
      grid.classList.toggle('locked', me);
      grid.classList.toggle('done', V.end != null);
      grid.innerHTML = R.tiles.map((x, i) => `<button class="pr-t ${V.end != null && i === R.answer ? 'ans' : ''} ${pressed === V.r * 100 + i ? 'press' : ''}" data-i="${i}">${x.v != null ? `<b>${x.v}</b>` : svg(x)}</button>`).join('');
      msg.innerHTML = V.end != null ? (V.winner ? `<b style="color:${KitLive.colorOf(net, V.winner)}">${nick(V.winner)}</b> ${L('bere bod!', 'scores!')}` : L('Nikdo to netrefil.', 'Nobody got it.')) : me ? L('Vedle! Teď počkej na další kolo.', 'Missed! Wait for the next round.') : '';
    }
    function lastLine(V) {
      const l = V.log[V.log.length - 1];
      return l && l.winner ? `${L('Minulé kolo', 'Last round')}: <b style="color:${KitLive.colorOf(net, l.winner)}">${nick(l.winner)}</b>` : '';
    }
    let lastR = -1;
    const game = KitLive.run({
      net, init: () => init(P, net.players), apply, render,
      onAct(S, a) {
        if (a.a[0] === '~' || !S.lastTap || a.id !== S.lastTap.id) return;
        if (S.lastTap.ok && S.winner === a.id && lastR !== S.r) { lastR = S.r; if (a.id === net.me) { api.sound('win'); const b = grid.querySelector(`[data-i="${S.lastTap.i}"]`); if (b) { const r = b.getBoundingClientRect(); api.burst(r.left + r.width / 2, r.top + r.height / 2, 30); } } else api.sound('soft'); }
        else if (!S.lastTap.ok && a.id === net.me) api.sound('error');
      },
      endAt: S => view(S, net.now()).over,
      onEnd(S) {
        const V = view(S, net.now()), mine = V.score[net.me] || 0, best = Math.max(...Object.values(V.score));
        api.solved({ score: mine, title: mine && mine === best ? L('Nejrychlejší oči!', 'Sharpest eyes!') : L('Konec hry', 'Game over') });
      },
    });
    grid.addEventListener('pointerdown', e => {
      const b = e.target.closest('.pr-t'); if (!b) return;
      const S = view(game.state, net.now());
      if (S.over != null || S.end != null || net.now() < S.start || S.locked.has(net.me)) return;
      pressed = S.r * 100 + +b.dataset.i; b.classList.add('press'); api.sound('tap');
      net.send(`${S.r}.${b.dataset.i}`);
    });
    return {
      getState: () => null,
      destroy() { game.stop(); },
      _state: () => game.state,
      _answer: () => { const V = view(game.state, net.now()); return V.over == null && V.end == null && net.now() >= V.start ? { r: V.r, i: P.rounds[V.r].answer } : null; },
    };
  }

  function art(el) {
    const R = round(7, 0, 4);
    el.innerHTML = `<div class="pr-art">${R.tiles.slice(0, 9).map((t, i) => `<i style="--d:${i * 0.15}s">${t.v != null ? `<b>${t.v}</b>` : svg(t)}</i>`).join('')}</div>`;
  }

  return { DIFFS, ROUNDS, generate, init, apply, view, create, art };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'postreh', title: 'POSTŘEH', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Postřehovka jen pro více hráčů. Úkol, mřížka, a kdo klepne první správně, bere bod. Hraje se na mobilu, 2–8 lidí naráz.', 'A reflex party game for 2–8 players. One task, one grid: the first correct tap scores. Made for phones.'),
  diffs: Postreh.DIFFS, generate: Postreh.generate, create: Postreh.create, art: Postreh.art,
  online: { kind: 'live', min: 2, unit: Kit.L('b.', 'pts') },
  rules: Kit.L(`<p>Postřeh se hraje jen online, ve 2 až 8 hráčích. Založ hru, pošli kód kamarádům a odstartuj.</p>
    <ul><li>Hra má ${12} kol. V každém se ukáže úkol a mřížka dlaždic: <b>najdi tvar</b> v dané barvě, <b>najdi ten jiný</b> kousek, klepni na <b>největší číslo</b>, nebo spočítej <b>tečky</b>.</li>
    <li>Bod bere, kdo <b>první</b> klepne správně. O pořadí rozhoduje server, takže je to fér i při horším signálu.</li>
    <li>Kdo klepne vedle, má do konce kola stop. Spěchej, ale netrefuj se naslepo.</li>
    <li>Kolo trvá nejvýš 7 sekund. Vyhrává, kdo má po posledním kole nejvíc bodů.</li></ul>`,
    `<p>Postřeh is online only, for 2 to 8 players. Create a game, send the code to friends and start.</p>
    <ul><li>A game has ${12} rounds. Each shows a task and a grid of tiles: <b>find the shape</b> in a colour, <b>find the odd one</b>, tap the <b>biggest number</b>, or count the <b>dots</b>.</li>
    <li>The <b>first</b> correct tap scores. The server decides the order, so it is fair on a weaker signal too.</li>
    <li>A wrong tap locks you out until the round ends. Hurry, but don't guess blindly.</li>
    <li>A round lasts at most 7 seconds. Most points after the last round wins.</li></ul>`),
});
