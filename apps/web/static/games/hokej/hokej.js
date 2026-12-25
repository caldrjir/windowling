'use strict';
// ── VZDUŠNÝ HOKEJ · Windowling, jen online, 2 hráči ─────────────────────────
// Každý vidí svou branku dole a prstem táhne pálku po své polovině stolu. Puk se odráží
// od mantinelů a postupně zrychluje, občas se na středu objeví hvězda: kdo ji pukem
// trefí, dostane na chvíli větší pálku. Hraje se do 7 gólů.
// Simulace KitAction: jen celá čísla, 1/256 bodu, stůl 180 × 300 bodů. Pálka nejede
// přímo na prst, ale za ním s omezenou rychlostí (cizí pálka se tak předpovídá líp).
const Hokej = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256;
  const W = 180 * U, H = 300 * U, GOAL = 36 * U, PR = 17 * U, PB = 23 * U, KR = 10 * U;
  const WIN = 7, FACE = 60, PAUSE = 70, MAX_T = 30 * 60 * 5, PSPEED = 13 * U, KMAX0 = 11 * U, KMAX1 = 17 * U, BIG = 240, STAR_EVERY = 450;
  const DIFFS = [{ id: 'normal', name: L('Do 7 gólů', 'First to 7') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { x: -1, y: -1 };

  function init(ctx) {
    const S = { n: 2, px: new Int32Array([W / 2, W / 2]), py: new Int32Array([H - 50 * U, 50 * U]), pvx: new Int32Array(2), pvy: new Int32Array(2),
      kx: W / 2, ky: H / 2, kvx: 0, kvy: 0, pts: new Int32Array(2), phase: 0, t0: 0, t: 0, over: -1, last: -1, scorer: -1, big: new Int32Array([-1, -1]),
      star: 0, sx: 0, sy: 0, rs: ctx.seed | 0, kmax: KMAX0, gone: new Uint8Array(2), hits: 0 };
    return S;
  }
  // cíl prstu (0..255 v pohledu hráče) → svět; hráč 1 má stůl otočený o 180°
  function target(p, v, S) {
    if (!v || v.x < 0) return null;
    let x = Math.floor((v.x * W) / 255), y = Math.floor((v.y * H) / 255);
    if (p === 1) { x = W - x; y = H - y; }
    const r = S.big[p] > S.t ? PB : PR;
    x = F.clamp(x, r, W - r);
    y = p === 0 ? F.clamp(y, H / 2 + r, H - r) : F.clamp(y, r, H / 2 - r);
    return [x, y];
  }
  function reset(S, toward) {
    S.kx = W / 2; S.ky = toward === 0 ? H / 2 + 60 * U : toward === 1 ? H / 2 - 60 * U : H / 2; S.kvx = S.kvy = 0;
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    S.t++;
    for (let p = 0; p < 2; p++) if (inp[p] === null && !S.gone[p]) { S.gone[p] = 1; S.over = t; S.pts[1 - p] = Math.max(S.pts[1 - p], S.pts[p] + 1); return; }
    // pálky jedou za prstem
    for (let p = 0; p < 2; p++) {
      const g = target(p, inp[p], S);
      let vx = 0, vy = 0;
      if (g) {
        const dx = g[0] - S.px[p], dy = g[1] - S.py[p], d = F.isqrt(Math.floor(dx / 16) ** 2 + Math.floor(dy / 16) ** 2) * 16;
        if (d <= PSPEED) { vx = dx; vy = dy; } else { vx = Math.trunc((dx * PSPEED) / d); vy = Math.trunc((dy * PSPEED) / d); }
      }
      S.px[p] += vx; S.py[p] += vy; S.pvx[p] = vx; S.pvy[p] = vy;
    }
    if (S.phase === 0) { if (++S.t0 >= FACE) { S.phase = 1; S.t0 = 0; } return; }
    if (S.phase === 2) {
      if (++S.t0 < PAUSE) return;
      if (S.pts[0] >= WIN || S.pts[1] >= WIN) { S.over = t; return; }
      reset(S, S.scorer === 0 ? 1 : 0); S.phase = 1; S.t0 = 0; return;
    }
    if (S.t >= MAX_T && S.pts[0] !== S.pts[1]) { S.over = t; return; }
    S.kmax = Math.min(KMAX1, KMAX0 + Math.floor(S.hits / 3) * 64);
    // hvězda
    if (!S.star && S.t % STAR_EVERY === 0) { let r; [S.rs, r] = F.rnd(S.rs ^ t); S.star = 1; S.sx = 40 * U + (r % (100 * U)); S.sy = H / 2; }
    // dva podkroky proti tunelování
    for (let sub = 0; sub < 2; sub++) {
      S.kx += S.kvx >> 1; S.ky += S.kvy >> 1;
      // mantinely
      if (S.kx < KR) { S.kx = KR; S.kvx = -S.kvx; }
      if (S.kx > W - KR) { S.kx = W - KR; S.kvx = -S.kvx; }
      const inMouth = S.kx > W / 2 - GOAL && S.kx < W / 2 + GOAL;
      if (S.ky < KR && !inMouth) { S.ky = KR; S.kvy = -S.kvy; }
      if (S.ky > H - KR && !inMouth) { S.ky = H - KR; S.kvy = -S.kvy; }
      if (S.ky < -KR) { goal(S, 0); return; }
      if (S.ky > H + KR) { goal(S, 1); return; }
      // pálky
      for (let p = 0; p < 2; p++) {
        const r = (S.big[p] > S.t ? PB : PR) + KR;
        const dx = S.kx - S.px[p], dy = S.ky - S.py[p], ex = Math.trunc(dx / 16), ey = Math.trunc(dy / 16), d16 = F.isqrt(ex * ex + ey * ey);
        if (d16 * 16 >= r) continue;
        const nx = d16 ? Math.trunc((ex * 4096) / d16) : 0, ny = d16 ? Math.trunc((ey * 4096) / d16) : (p === 0 ? -4096 : 4096);
        S.kx = S.px[p] + Math.trunc((nx * (r + U)) / 4096); S.ky = S.py[p] + Math.trunc((ny * (r + U)) / 4096);
        const rvx = S.kvx - S.pvx[p], rvy = S.kvy - S.pvy[p], dot = Math.trunc((rvx * nx + rvy * ny) / 4096);
        if (dot < 0) { S.kvx -= Math.trunc((2 * dot * nx) / 4096); S.kvy -= Math.trunc((2 * dot * ny) / 4096); }
        S.kvx += Math.trunc((S.pvx[p] * 3) / 5); S.kvy += Math.trunc((S.pvy[p] * 3) / 5);
        if (S.last !== p || dot < 0) S.hits++;
        S.last = p;
      }
    }
    // tření a strop rychlosti
    S.kvx = Math.trunc((S.kvx * 254) / 256); S.kvy = Math.trunc((S.kvy * 254) / 256);
    const sp = F.isqrt(Math.floor(S.kvx / 16) ** 2 + Math.floor(S.kvy / 16) ** 2) * 16;
    if (sp > S.kmax) { S.kvx = Math.trunc((S.kvx * S.kmax) / sp); S.kvy = Math.trunc((S.kvy * S.kmax) / sp); }
    // hvězda: kdo ji trefí pukem, má větší pálku
    if (S.star) {
      const dx = Math.trunc((S.kx - S.sx) / 16), dy = Math.trunc((S.ky - S.sy) / 16);
      if (dx * dx + dy * dy < ((KR + 9 * U) / 16) ** 2 && S.last >= 0) { S.star = 0; S.big[S.last] = S.t + BIG; }
    }
  }
  function goal(S, p) {
    S.pts[p]++; S.scorer = p; S.phase = 2; S.t0 = 0; S.kvx = S.kvy = 0; S.hits = Math.floor(S.hits / 2);
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => (v ? `${v.x}.${v.y}` : 'n'),
    decode: s => { if (s === 'n') return NEUTRAL; const m = /^(\d{1,3})\.(\d{1,3})$/.exec(s); if (!m || +m[1] > 255 || +m[2] > 255) return undefined; return { x: +m[1], y: +m[2] }; },
  };

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const st = KitAction.stage(el, W / U, H / U, { reserve: 170 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.cv.classList.add('hk-table');
    st.foot.innerHTML = `<p class="hk-tip">${L('Táhni prstem po své polovině stolu.', 'Drag your finger on your half of the table.')}</p>`;
    let hudKey = '', lastPts = '0,0', table = null, tableW = 0;
    const me = () => (game ? game.me : -1);
    function drawTable() {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height; tableW = c.width;
      const g = c.getContext('2d'), k = st.scale / U, w = c.width, h = c.height;
      const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#0b1030'); bg.addColorStop(0.5, '#121a48'); bg.addColorStop(1, '#0b1030');
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,0.035)'; for (let y = 8; y < h; y += 14 * st.dpr) for (let x = 8 + ((y / 14) % 2) * 7; x < w; x += 14 * st.dpr) g.fillRect(x, y, 1.5 * st.dpr, 1.5 * st.dpr);
      g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2 * st.dpr;
      g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
      g.beginPath(); g.arc(w / 2, h / 2, 34 * st.scale, 0, Math.PI * 2); g.stroke();
      // branky: moje dole (barva moje), soupeřova nahoře
      const mine = me() >= 0 ? me() : 0;
      for (const [y, col] of [[h, cols[mine]], [0, cols[1 - mine]]]) {
        g.strokeStyle = col; g.lineWidth = 6 * st.dpr;
        g.beginPath(); g.moveTo(w / 2 - GOAL * k, y); g.lineTo(w / 2 + GOAL * k, y); g.stroke();
        g.lineWidth = 1.5 * st.dpr; g.globalAlpha = 0.45;
        g.beginPath(); g.arc(w / 2, y, (GOAL + 14 * U) * k, y ? Math.PI : 0, y ? Math.PI * 2 : Math.PI); g.stroke(); g.globalAlpha = 1;
      }
      table = c;
    }
    // svět → plátno (hráč 1 vidí stůl otočený)
    const view = (x, y) => (me() === 1 ? [W - x, H - y] : [x, y]);
    function disc(g, x, y, r, col, inner) {
      const sp = KitAction.glow(col, 12), s = r * 2.3; g.drawImage(sp, x - s, y - s, s * 2, s * 2);
      g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = inner; g.beginPath(); g.arc(x, y, r * 0.55, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x - r * 0.25, y - r * 0.3, r * 0.22, 0, Math.PI * 2); g.fill();
    }
    let trail = [];
    const game = KitAction.run({
      net, ...spec,
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, k = st.scale / U;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        if (!table || tableW !== st.cv.width) drawTable();
        g.drawImage(table, 0, 0);
        const lerp = (a, b) => a + (b - a) * alpha;
        if (S.star) { const [x, y] = view(S.sx, S.sy), sp = KitAction.glow('#fff27a', 10), s = 12 * st.scale * (1 + 0.15 * Math.sin(T * 0.3)); g.drawImage(sp, x * k - s, y * k - s, s * 2, s * 2); g.fillStyle = '#fff27a'; g.font = `${14 * st.scale}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('★', x * k, y * k + 1); }
        // puk se stopou
        const [kx, ky] = view(lerp(prev.kx, S.kx), lerp(prev.ky, S.ky));
        trail.push([kx, ky]); if (trail.length > 8) trail.shift();
        if (S.phase === 1) for (let i = 0; i < trail.length - 1; i++) { g.globalAlpha = (i / trail.length) * 0.35; g.fillStyle = '#fff'; g.beginPath(); g.arc(trail[i][0] * k, trail[i][1] * k, KR * k * (0.5 + i / trail.length / 2), 0, Math.PI * 2); g.fill(); }
        g.globalAlpha = 1;
        disc(g, kx * k, ky * k, KR * k, '#f4f6ff', '#c8cff0');
        for (let p = 0; p < 2; p++) {
          const [x, y] = view(lerp(prev.px[p], S.px[p]), lerp(prev.py[p], S.py[p]));
          disc(g, x * k, y * k, (S.big[p] > S.t ? PB : PR) * k, cols[p], 'rgba(0,0,0,0.35)');
        }
        const mine = me() >= 0 ? me() : 0;
        if (S.over >= 0) st.say(`<b>${S.pts[mine]} : ${S.pts[1 - mine]}</b>`);
        else if (S.phase === 0) st.say(`<b>${Math.ceil((FACE - S.t0) / 30)}</b><span>${L('Tvoje branka je dole', 'Your goal is at the bottom')}</span>`);
        else if (S.phase === 2) st.say(`<b>${L('GÓL!', 'GOAL!')}</b><span>${S.pts[mine]} : ${S.pts[1 - mine]}</span>`, cols[S.scorer]);
        else if (S.big[mine] > S.t && S.big[mine] - S.t > BIG - 45) st.say(`<span>${L('Větší pálka!', 'Bigger paddle!')}</span>`);
        else st.say('');
        const hk = S.pts.join();
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, S.pts[i]])));
          if (hk !== lastPts && S.phase === 2) { if (S.scorer === mine) { api.sound('win'); KitTouch.buzz(40); } else { api.sound('error'); KitTouch.buzz([60, 40, 60]); } }
          lastPts = hk;
        }
      },
      onEnd(S) {
        const m = game.me, mine = m >= 0 ? S.pts[m] : 0, won = m >= 0 && S.pts[m] > S.pts[1 - m];
        api.solved({ score: mine, title: won ? L('Vítězství na ledě!', 'You won!') : L('Konec zápasu', 'Match over') });
      },
    });
    KitTouch.drag(st.cv, v => game.setInput(v ? { x: v[0], y: v[1] } : null), { release: false });
    addEventListener('resize', drawTable);
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); KitTouch.destroy(); removeEventListener('resize', drawTable); },
      _game: game,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="hk-art" viewBox="0 0 100 150"><rect x="2" y="2" width="96" height="146" rx="14" fill="#121a48" stroke="#55f6ff55"/><path d="M2 75H98" stroke="#ffffff33"/><circle cx="50" cy="75" r="16" fill="none" stroke="#ffffff33"/><path d="M32 148H68" stroke="#55f6ff" stroke-width="4"/><path d="M32 2H68" stroke="#ff4fd8" stroke-width="4"/><circle cx="40" cy="120" r="10" fill="#55f6ff"/><circle cx="62" cy="34" r="10" fill="#ff4fd8"/><circle cx="55" cy="82" r="6" fill="#f4f6ff"/></svg>`;
  }
  const _hash = S => ({ pts: Array.from(S.pts), k: [S.kx, S.ky, S.kvx, S.kvy], p: Array.from(S.px).concat(Array.from(S.py)), over: S.over });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _inputs: r => (r() < 0.1 ? 'n' : `${Math.floor(r() * 256)}.${Math.floor(r() * 256)}`) };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'hokej', title: 'VZDUŠNÝ HOKEJ', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Souboj dvou mobilů: táhni pálku prstem, odrážej puk a dej 7 gólů dřív než soupeř.', 'A duel of two phones: drag your paddle, bounce the puck and score 7 before your opponent does.'),
  diffs: Hokej.DIFFS, generate: Hokej.generate, create: Hokej.create, art: Hokej.art,
  online: { kind: 'live', min: 2, max: 2, fast: true, unit: Kit.L('gólů', 'goals') },
  rules: Kit.L(`<p>Vzdušný hokej se hraje jen online, ve dvou.</p>
    <ul><li>Tvoje branka je <b>dole</b>. Pálka jede za tvým prstem, ale jen po tvé polovině stolu.</li>
    <li>Odpal puk do soupeřovy branky nahoře. Puk se odráží od mantinelů a s každým odpalem zrychluje.</li>
    <li>Na středu se občas objeví <b>hvězda</b>. Kdo ji trefí pukem, má chvíli větší pálku.</li>
    <li>Vyhrává, kdo první dá 7 gólů.</li></ul>`,
    `<p>Air hockey is online only, for two.</p>
    <ul><li>Your goal is at the <b>bottom</b>. Your paddle follows your finger, but only on your half of the table.</li>
    <li>Shoot the puck into the goal at the top. It bounces off the boards and speeds up with every hit.</li>
    <li>A <b>star</b> appears at the centre now and then. Hit it with the puck for a bigger paddle for a while.</li>
    <li>First to 7 goals wins.</li></ul>`),
});
