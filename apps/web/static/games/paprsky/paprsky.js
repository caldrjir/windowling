'use strict';
// ── PAPRSKY · Windowling, jen online, kooperativní ──────────────────────────
// 2–8 hráčů řeší společně jednu desku: laser musí zasáhnout všechny krystaly. Každé
// zrcadlo patří jednomu hráči (podle barvy) a otočit ho může jen on, takže se tým musí
// domluvit. Za 150 sekund co nejvíc desek; desku jde přeskočit, když pro to hlasují všichni.
// Tahy: "t.<deska>.<zrcadlo>" otočí zrcadlo, "s.<deska>" hlas pro přeskočení.
const Paprsky = (() => {
  const L = Kit.L;
  const TIME = 150000;
  const DIFFS = [
    { id: 'easy', name: L('Pohodové', 'Relaxed'), note: L('6×6, 2 krystaly', '6×6, 2 crystals'), n: 6, targets: 2, minM: 3, decoys: 3, walls: 2 },
    { id: 'hard', name: L('Zapeklité', 'Tricky'), note: L('7×7, 3 krystaly', '7×7, 3 crystals'), n: 7, targets: 3, minM: 4, decoys: 5, walls: 3 },
  ];
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  // zrcadlo 0 = "/", 1 = "\"
  const REFLECT = [[3, 2, 1, 0], [1, 0, 3, 2]];
  const EMPTY = 0, WALL = 1, GEM = 2, MIRROR = 3;

  // Deska b ze seedu hry: laser, zrcadla, krystaly, zdi. Řešení vzniká spolu s deskou
  // (paprsek se nejdřív projde a zrcadla se pak zamíchají), takže je vždy řešitelná.
  function board(seed, b, D) {
    const rnd = Kit.rng(Kit.hash(`paprsky:${seed}:${b}`)), N = D.n, pick = k => Math.floor(rnd() * k);
    for (let attempt = 0; attempt < 400; attempt++) {
      const g = new Array(N * N).fill(EMPTY), mo = new Array(N * N).fill(-1);
      const side = pick(4), k = pick(N);
      // laser stojí mimo desku a svítí dovnitř
      let x = side === 0 ? -1 : side === 2 ? N : k, y = side === 1 ? -1 : side === 3 ? N : k;
      let dir = side === 0 ? 0 : side === 1 ? 1 : side === 2 ? 2 : 3;
      const emit = { x, y, dir }, seen = new Set(), straight = [];
      let mirrors = 0, ok = true, since = 2, len = 0;
      for (let step = 0; step < N * N * 2; step++) {
        x += DX[dir]; y += DY[dir];
        if (x < 0 || y < 0 || x >= N || y >= N) break;
        const i = y * N + x;
        if (g[i] === MIRROR) { ok = false; break; }
        len++;
        if (!seen.has(i) && since >= 1 && rnd() < 0.34) {
          const turn = rnd() < 0.5 ? 1 : 3, nd = (dir + turn) % 4;
          const o = REFLECT[0][dir] === nd ? 0 : 1;
          g[i] = MIRROR; mo[i] = o; dir = nd; mirrors++; since = 0;
        } else { if (!seen.has(i)) straight.push(i); since++; }
        seen.add(i);
      }
      if (!ok || mirrors < D.minM || len < 9 || straight.length < D.targets + 2) continue;
      // krystaly na rovných úsecích, spíš dál od laseru
      const later = straight.slice(Math.floor(straight.length / 3));
      Kit.shuffle(later, rnd);
      const gems = later.slice(0, D.targets);
      if (gems.length < D.targets) continue;
      for (const i of gems) g[i] = GEM;
      const free = []; for (let i = 0; i < N * N; i++) if (!seen.has(i)) free.push(i);
      Kit.shuffle(free, rnd);
      for (const i of free.slice(0, D.decoys)) { g[i] = MIRROR; mo[i] = pick(2); }
      for (const i of free.slice(D.decoys, D.decoys + D.walls)) g[i] = WALL;
      const cells = []; for (let i = 0; i < N * N; i++) if (g[i] === MIRROR) cells.push(i);
      Kit.shuffle(cells, rnd);
      const sol = cells.map(i => mo[i]);
      const start = sol.map(o => (rnd() < 0.6 ? 1 - o : o));
      const B = { n: N, g, emit, cells, sol, start };
      if (trace(B, start).done) { const first = cells.findIndex(i => seen.has(i)); start[first] = 1 - start[first]; }
      if (trace(B, start).done) continue;
      return B;
    }
    throw new Error('paprsky: no board');
  }

  // Paprsek pro dané natočení zrcadel: body lomené čáry, zasažené krystaly, hotovo?
  function trace(B, o) {
    const N = B.n, at = new Map(B.cells.map((c, k) => [c, k]));
    let { x, y, dir } = B.emit;
    const pts = [[x, y]], hit = new Set();
    for (let step = 0; step < N * N * 4; step++) {
      const nx = x + DX[dir], ny = y + DY[dir];
      if (nx < 0 || ny < 0 || nx >= N || ny >= N) { pts.push([nx, ny]); break; }
      x = nx; y = ny;
      const i = y * N + x, t = B.g[i];
      if (t === WALL) { pts.push([x - DX[dir] * 0.5, y - DY[dir] * 0.5]); break; }
      if (t === GEM) hit.add(i);
      if (t === MIRROR) { dir = REFLECT[o[at.get(i)]][dir]; pts.push([x, y]); }
    }
    let gems = 0; for (const t of B.g) if (t === GEM) gems++;
    return { pts, hit, done: hit.size === gems };
  }

  function generate(seed, diffId) {
    const D = DIFFS.find(d => d.id === diffId) || DIFFS[0];
    const P = { seed, diff: D.id, D, boards: [] };
    P.board = b => (P.boards[b] = P.boards[b] || board(seed, b, D));
    P.board(0);
    return P;
  }

  // ── Pravidla nad záznamem tahů ──
  function init(P, players) {
    const S = { P, pres: KitLive.presence(players), b: 0, o: P.board(0).start.slice(), solved: 0, skipped: 0, votes: new Set(), last: null, n: 0 };
    return S;
  }
  // Kdo otáčí zrcadlo k: hráči, kteří jsou právě ve hře, popořadě (a každou desku posunutě).
  function owner(S, k) {
    const act = S.pres.active();
    return act.length ? act[(k + S.b) % act.length] : null;
  }
  function next(S, at, solved) {
    if (solved) S.solved++; else S.skipped++;
    S.b++; S.o = S.P.board(S.b).start.slice(); S.votes = new Set(); S.last = { solved, at, n: ++S.n };
  }
  function skipReady(S) { const act = S.pres.active(); return act.length > 0 && act.every(id => S.votes.has(id)); }
  function apply(S, act) {
    S.pres.apply(act);
    if (act.at > TIME) return;
    if (act.a[0] === '~') { if (act.a === '~off') S.votes.delete(act.id); if (S.votes.size && skipReady(S)) next(S, act.at, false); return; }
    let m = /^t\.(\d+)\.(\d+)$/.exec(act.a);
    if (m) {
      const b = +m[1], k = +m[2], B = S.P.board(S.b);
      if (b !== S.b || k >= B.cells.length || owner(S, k) !== act.id) return;
      S.o[k] = 1 - S.o[k]; S.last = { turn: k, by: act.id, n: ++S.n };
      if (trace(B, S.o).done) next(S, act.at, true);
      return;
    }
    m = /^s\.(\d+)$/.exec(act.a);
    if (m && +m[1] === S.b && S.pres.has(act.id)) {
      if (S.votes.has(act.id)) S.votes.delete(act.id); else S.votes.add(act.id);
      S.last = { vote: act.id, n: ++S.n };
      if (skipReady(S)) next(S, act.at, false);
    }
  }

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Paprsky se hrají jen online.', 'Paprsky is online only.')}</p>`; return { getState: () => null }; }
    el.innerHTML = `<div class="pp-wrap">
      <div class="pp-top" id="ppTop"></div>
      <div class="pp-head"><div><small>${L('DESKY', 'BOARDS')}</small><b id="ppSolved">0</b></div><div><small>${L('ČAS', 'TIME')}</small><b id="ppTime">2:30</b></div></div>
      <p class="pp-hint" id="ppHint"></p>
      <div class="pp-board" id="ppBoard"></div>
      <div class="pp-acts"><button class="k-btn ghost" id="ppSkip"></button></div></div>`;
    const top = el.querySelector('#ppTop'), bd = el.querySelector('#ppBoard'), solvedEl = el.querySelector('#ppSolved'), timeEl = el.querySelector('#ppTime'), hint = el.querySelector('#ppHint'), skip = el.querySelector('#ppSkip');
    let drawnN = -1, drawnB = -1;
    function draw(S) {
      const B = S.P.board(S.b), N = B.n, T = trace(B, S.o), at = new Map(B.cells.map((c, k) => [c, k]));
      const C = 10, pad = C;
      const px = v => v * C + C / 2;
      let s = `<svg viewBox="${-pad} ${-pad} ${N * C + pad * 2} ${N * C + pad * 2}">`;
      s += `<rect x="0" y="0" width="${N * C}" height="${N * C}" rx="2" class="pp-bg"/>`;
      for (let i = 1; i < N; i++) s += `<path class="pp-grid" d="M${i * C} 0V${N * C}M0 ${i * C}H${N * C}"/>`;
      for (let i = 0; i < N * N; i++) {
        const x = i % N, y = (i / N) | 0, cx = px(x), cy = px(y), t = B.g[i];
        if (t === WALL) s += `<rect class="pp-wall" x="${x * C + 1}" y="${y * C + 1}" width="${C - 2}" height="${C - 2}" rx="1.5"/>`;
        if (t === GEM) s += `<path class="pp-gem ${T.hit.has(i) ? 'lit' : ''}" d="M${cx} ${cy - 3.6}l3 3.6-3 3.6-3-3.6z"/>`;
        if (t === MIRROR) {
          const k = at.get(i), who = owner(S, k), col = who ? KitLive.colorOf(net, who) : '#888', mine = who === net.me;
          const d = S.o[k] === 0 ? `M${cx - 3.9} ${cy + 3.9}L${cx + 3.9} ${cy - 3.9}` : `M${cx - 3.9} ${cy - 3.9}L${cx + 3.9} ${cy + 3.9}`;
          s += `<g class="pp-m ${mine ? 'mine' : ''}" data-k="${k}" style="--pc:${col}"><rect x="${x * C}" y="${y * C}" width="${C}" height="${C}" fill="transparent"/><circle cx="${cx}" cy="${cy}" r="4.4"/><path d="${d}"/></g>`;
        }
      }
      const e = B.emit;
      s += `<polyline class="pp-beam" points="${T.pts.map(([x, y]) => `${px(x)},${px(y)}`).join(' ')}"/>`;
      s += `<circle class="pp-laser" cx="${px(e.x)}" cy="${px(e.y)}" r="3"/>`;
      bd.innerHTML = s + '</svg>';
      bd.classList.toggle('won', T.done);
      top.innerHTML = KitLive.scoreboard(net, null, { off: id => !S.pres.has(id) });
      solvedEl.textContent = S.solved;
      const act = S.pres.active();
      skip.textContent = `${L('Přeskočit desku', 'Skip board')} (${S.votes.size}/${act.length})`;
      skip.classList.toggle('on', S.votes.has(net.me));
      hint.innerHTML = `${L('Tvoje zrcadla mají tvoji barvu', 'Your mirrors are in your colour')} <i style="--pc:${KitLive.colorOf(net, net.me)}"></i>`;
    }
    const game = KitLive.run({
      net, init: () => init(P, net.players), apply,
      render(S, t, dirty) {
        if (dirty && S.n !== drawnN) { drawnN = S.n; draw(S); if (S.b !== drawnB) { if (drawnB >= 0 && S.last && S.last.solved) { api.sound('win'); const r = bd.getBoundingClientRect(); api.burst(r.left + r.width / 2, r.top + r.height / 2, 50); } drawnB = S.b; } }
        if (dirty && drawnN < 0) { drawnN = S.n; draw(S); }
        const left = Math.max(0, Math.ceil((TIME - t) / 1000));
        timeEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        timeEl.parentElement.classList.toggle('hot', left <= 15 && left > 0);
        bd.classList.toggle('done', t >= TIME);
      },
      onAct(S, a) { if (S.last && S.last.turn != null && a.id !== net.me) api.sound('tap'); },
      endAt: () => TIME,
      onEnd(S) {
        api.solved({ score: S.solved, title: S.solved ? L(`Tým vyřešil ${S.solved} ${S.solved === 1 ? 'desku' : S.solved < 5 ? 'desky' : 'desek'}`, `The team solved ${S.solved} board${S.solved === 1 ? '' : 's'}`) : L('Konec hry', 'Game over') });
      },
    });
    bd.addEventListener('pointerdown', e => {
      const g = e.target.closest && e.target.closest('.pp-m'); if (!g) return;
      const S = game.state, k = +g.dataset.k, who = owner(S, k);
      if (net.now() >= TIME || net.now() < 0) return;
      if (who !== net.me) { api.sound('error'); api.toast(L(`Tohle zrcadlo otáčí ${KitLive.esc(KitLive.nickOf(net, who))}`, `${KitLive.esc(KitLive.nickOf(net, who))} turns this mirror`)); return; }
      g.classList.add('press'); api.sound('place');
      net.send(`t.${S.b}.${k}`);
    });
    skip.onclick = () => { if (net.now() < TIME) { api.sound('ui'); net.send(`s.${game.state.b}`); } };
    return {
      getState: () => null,
      destroy() { game.stop(); },
      _state: () => game.state,
      // e2e: tahy, které má tento hráč udělat, aby byla deska vyřešená (podle uloženého řešení)
      _todo: () => { const S = game.state, B = S.P.board(S.b); return B.sol.map((o, k) => (o !== S.o[k] && owner(S, k) === net.me ? `t.${S.b}.${k}` : null)).filter(Boolean); },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="pp-art" viewBox="0 0 60 60"><rect x="5" y="5" width="50" height="50" rx="4" class="pp-bg"/><polyline class="pp-beam" points="0,15 40,15 40,45 15,45 15,60"/><g class="pp-m" style="--pc:#55f6ff"><circle cx="40" cy="15" r="4.4"/><path d="M36.6 11.6L43.4 18.4"/></g><g class="pp-m" style="--pc:#ff4fd8"><circle cx="40" cy="45" r="4.4"/><path d="M36.6 48.4L43.4 41.6"/></g><path class="pp-gem lit" d="M25 11.4l3 3.6-3 3.6-3-3.6z"/><path class="pp-gem lit" d="M28 41.4l3 3.6-3 3.6-3-3.6z"/></svg>`;
  }

  return { DIFFS, TIME, generate, board, trace, init, apply, owner, create, art };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'paprsky', title: 'PAPRSKY', wording: 'play', onlineOnly: true,
  tagline: Kit.L('Kooperativní hlavolam pro 2–8 hráčů. Každý otáčí jen svými zrcadly a laser musí zasáhnout všechny krystaly. Domluvte se!', 'A co-op puzzle for 2–8 players. Each player turns only their own mirrors, and the laser must hit every crystal. Talk it through!'),
  diffs: Paprsky.DIFFS, generate: Paprsky.generate, create: Paprsky.create, art: Paprsky.art,
  online: { kind: 'live', min: 2, coop: true, unit: Kit.L('desek', 'boards') },
  rules: Kit.L(`<p>Paprsky se hrají jen online a <b>společně</b>, ve 2 až 8 hráčích. Vyhrává nebo prohrává celý tým.</p>
    <ul><li>Laser svítí z kraje desky. Paprsek se odráží od zrcadel a musí zasáhnout <b>všechny krystaly</b> naráz. Zeď ho zastaví.</li>
    <li>Každé zrcadlo má barvu hráče, který ho smí otočit. Klepnutím otočíš své zrcadlo o 90°.</li>
    <li>Na cizí zrcadla nesáhneš: řekni v chatu (nebo nahlas), kdo má co otočit.</li>
    <li>Každá deska jde vyřešit. Když se zaseknete, můžete ji přeskočit, ale jen když pro to hlasují všichni.</li>
    <li>Na hru je 150 sekund. Kolik desek stihnete?</li></ul>`,
    `<p>Paprsky is online only and <b>cooperative</b>, for 2 to 8 players. The whole team wins or loses together.</p>
    <ul><li>A laser shines in from the edge. The beam bounces off mirrors and must hit <b>every crystal</b> at once. Walls stop it.</li>
    <li>Each mirror has the colour of the player who may turn it. Tap your mirror to turn it by 90°.</li>
    <li>You can't touch other players' mirrors: tell them in the chat (or out loud) what to turn.</li>
    <li>Every board can be solved. If you get stuck you may skip it, but only if everybody votes for it.</li>
    <li>A game lasts 150 seconds. How many boards can you solve?</li></ul>`),
});
