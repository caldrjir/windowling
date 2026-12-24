'use strict';
// ── SVĚTELNÉ STOPY · Windowling, jen online ─────────────────────────────────
// 2–6 hráčů jede neustále vpřed a táhne za sebou svítící stopu. Držením levé / pravé půlky
// displeje zatáčíš. Kdo narazí do stopy nebo do zdi, vypadává; poslední ve hře bere kolo.
// Zápas do 3 vyhraných kol. Deterministická simulace (KitAction): jen celá čísla,
// mřížka 96×144 políček, poloha v 1/256 políčka, úhel 0..1023.
const Stopy = (() => {
  const L = Kit.L, F = KitAction.fx;
  const W = 96, H = 144, WIN = 3, MAX_ROUNDS = 9, COUNT = 75, PAUSE = 75, TURN = 26, SPEED0 = 120, SPEED1 = 200;
  const DIFFS = [{ id: 'normal', name: L('Zápas do 3', 'First to 3') }];
  const generate = seed => ({ seed });

  // ── Simulace ──
  function init(ctx) {
    const n = ctx.players.length;
    const S = { n, grid: new Uint8Array(W * H), x: new Int32Array(n), y: new Int32Array(n), a: new Int32Array(n), alive: new Uint8Array(n),
      pts: new Int32Array(n), in: new Uint8Array(n), round: 0, phase: 0, t0: 0, rs: ctx.seed | 0, winner: -1, over: -1, speed: SPEED0, dieAt: new Int32Array(n).fill(-1) };
    spawn(S, ctx.seed | 0, new Array(n).fill('N'));
    return S;
  }
  // nové kolo: hráči v kruhu kolem středu, jedou po směru hodinových ručiček
  function spawn(S, seed, inp) {
    S.grid.fill(0); S.phase = 0; S.speed = SPEED0; S.winner = -1;
    let r; [S.rs, r] = F.rnd(S.rs ^ seed); const rot = r & 1023;
    const R = Math.min(W, H) * 0.34 * 256, cx = (W / 2) * 256, cy = (H / 2) * 256;
    for (let i = 0; i < S.n; i++) {
      S.in[i] = inp[i] === null ? 0 : 1;
      const ang = (rot + Math.floor((i * 1024) / S.n)) & 1023;
      S.x[i] = cx + Math.floor((F.icos(ang) * R) / 4096); S.y[i] = cy + Math.floor((F.isin(ang) * R * 1.3) / 4096);
      S.a[i] = (ang + 256) & 1023; S.alive[i] = S.in[i]; S.dieAt[i] = -1;
      if (S.alive[i]) S.grid[(S.y[i] >> 8) * W + (S.x[i] >> 8)] = i + 1;
    }
  }
  const tgt = new Int32Array(16);
  function step(S, inp, t) {
    if (S.over >= 0) return;
    if (S.phase === 0) { if (++S.t0 >= COUNT) { S.phase = 1; S.t0 = 0; } return; }
    if (S.phase === 2) {
      if (++S.t0 < PAUSE) return;
      S.round++; S.t0 = 0;
      for (let i = 0; i < S.n; i++) if (S.pts[i] >= WIN) S.over = t;
      if (S.round >= MAX_ROUNDS) S.over = t;
      if (S.over < 0) spawn(S, t, inp);
      return;
    }
    S.t0++;
    if (S.t0 % 30 === 0 && S.speed < SPEED1) S.speed += 4;
    // 1) pohyb a cíle; 2) srážky (i čelní do stejného políčka); 3) zápis stop
    for (let i = 0; i < S.n; i++) {
      tgt[i] = -1; tgt[i + 8] = -1;
      if (!S.alive[i]) continue;
      const v = inp[i];
      if (v === null) { S.alive[i] = 0; S.dieAt[i] = t; continue; }
      if (v === 'L') S.a[i] = (S.a[i] - TURN) & 1023; else if (v === 'R') S.a[i] = (S.a[i] + TURN) & 1023;
      const ox = S.x[i] >> 8, oy = S.y[i] >> 8;
      S.x[i] += Math.trunc((F.icos(S.a[i]) * S.speed) / 4096); S.y[i] += Math.trunc((F.isin(S.a[i]) * S.speed) / 4096);
      const nx = S.x[i] >> 8, ny = S.y[i] >> 8;
      if (S.x[i] < 0 || S.y[i] < 0 || nx >= W || ny >= H) { S.alive[i] = 0; S.dieAt[i] = t; continue; }
      if (nx === ox && ny === oy) continue;
      // šikmý krok: stopa zůstane souvislá přes roh, a roh se taky kontroluje
      const corner = nx !== ox && ny !== oy ? oy * W + nx : -1;
      const c = ny * W + nx;
      if (S.grid[c] || (corner >= 0 && S.grid[corner])) { S.alive[i] = 0; S.dieAt[i] = t; continue; }
      tgt[i] = c; tgt[i + 8] = corner;
    }
    for (let i = 0; i < S.n; i++) {
      if (tgt[i] < 0) continue;
      for (let j = 0; j < S.n; j++) if (j !== i && tgt[j] >= 0 && (tgt[j] === tgt[i] || tgt[j] === tgt[i + 8] || (tgt[j + 8] >= 0 && tgt[j + 8] === tgt[i]))) { S.alive[i] = 0; S.dieAt[i] = t; }
    }
    for (let i = 0; i < S.n; i++) {
      if (tgt[i] < 0 || !S.alive[i]) continue;
      S.grid[tgt[i]] = i + 1; if (tgt[i + 8] >= 0) S.grid[tgt[i + 8]] = i + 1;
    }
    let alive = 0, last = -1;
    for (let i = 0; i < S.n; i++) if (S.alive[i]) { alive++; last = i; }
    let playing = 0; for (let i = 0; i < S.n; i++) if (S.in[i]) playing++;
    if (alive <= (playing > 1 ? 1 : 0)) {
      S.phase = 2; S.t0 = 0; S.winner = alive === 1 ? last : -1;
      if (S.winner >= 0) S.pts[S.winner]++;
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);

  // ── Kreslení a ovládání ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const st = KitAction.stage(el, W, H, { reserve: 200 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    const rgb = cols.map(c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]);
    // stopy: malé plátno W×H, každé políčko jeden pixel, zvětšené přes celé hřiště
    const small = document.createElement('canvas'); small.width = W; small.height = H;
    const sctx = small.getContext('2d'), img = sctx.createImageData(W, H);
    const trails = document.createElement('canvas'), tctx = trails.getContext('2d');
    st.foot.innerHTML = `<div class="st-pads"><span data-s="L">${api.icon('back')}</span><em></em><span data-s="R" class="flip">${api.icon('back')}</span></div>`;
    const pads = st.foot.querySelectorAll('[data-s]');
    let hudKey = '', lastGrid = -1, buzzed = false;
    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, grid: S.grid.slice(), x: S.x.slice(), y: S.y.slice(), a: S.a.slice(), alive: S.alive.slice(), pts: S.pts.slice(), in: S.in.slice(), dieAt: S.dieAt.slice() }),
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, k = st.scale;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        // podklad s mřížkou
        g.fillStyle = '#05040f'; g.fillRect(0, 0, st.cv.width, st.cv.height);
        g.strokeStyle = 'rgba(120,140,255,0.07)'; g.lineWidth = 1;
        g.beginPath(); for (let x = 0; x <= W; x += 8) { g.moveTo(x * k, 0); g.lineTo(x * k, H * k); } for (let y = 0; y <= H; y += 8) { g.moveTo(0, y * k); g.lineTo(W * k, y * k); } g.stroke();
        if (T !== lastGrid || trails.width !== st.cv.width) {
          lastGrid = T; const d = img.data;
          for (let i = 0; i < W * H; i++) { const o = S.grid[i], j = i * 4; if (o) { const c = rgb[o - 1]; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; } else d[j + 3] = 0; }
          sctx.putImageData(img, 0, 0);
          // ostré stopy: každé políčko jako o něco větší čtverec, takže čára je souvislá a silná
          if (trails.width !== st.cv.width || trails.height !== st.cv.height) { trails.width = st.cv.width; trails.height = st.cv.height; }
          tctx.clearRect(0, 0, trails.width, trails.height);
          const pad = k * 0.6, sz = k * 2.2;
          for (let p = 0; p < S.n; p++) {
            tctx.fillStyle = cols[p];
            for (let i = 0; i < W * H; i++) if (S.grid[i] === p + 1) tctx.fillRect((i % W) * k - pad, ((i / W) | 0) * k - pad, sz, sz);
          }
          tctx.globalCompositeOperation = 'source-atop'; tctx.fillStyle = 'rgba(255,255,255,0.28)';
          for (let i = 0; i < W * H; i++) if (S.grid[i]) tctx.fillRect((i % W) * k + k * 0.2, ((i / W) | 0) * k + k * 0.2, k * 0.6, k * 0.6);
          tctx.globalCompositeOperation = 'source-over';
        }
        g.imageSmoothingEnabled = true; g.globalAlpha = 0.5; g.drawImage(small, -k * 1.5, -k * 1.5, W * k + k * 3, H * k + k * 3);
        g.globalAlpha = 1; g.drawImage(trails, 0, 0);
        g.strokeStyle = 'rgba(85,246,255,0.35)'; g.lineWidth = 2; g.strokeRect(1, 1, W * k - 2, H * k - 2);
        // hlavy (mezi tiky plynule)
        for (let i = 0; i < S.n; i++) {
          if (!S.in[i]) continue;
          const px = (prev.x[i] + (S.x[i] - prev.x[i]) * alpha) / 256, py = (prev.y[i] + (S.y[i] - prev.y[i]) * alpha) / 256;
          const sp = KitAction.glow(cols[i], 6);
          g.globalAlpha = S.alive[i] ? 1 : 0.25;
          g.drawImage(sp, px * k - sp.width / 2 * (k / 3), py * k - sp.height / 2 * (k / 3), sp.width * (k / 3), sp.height * (k / 3));
          if (i === game_me() && S.alive[i] && S.phase < 2) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px * k, py * k, k * 2.6, 0, Math.PI * 2); g.stroke(); }
          if (S.phase === 0 && S.alive[i]) { g.strokeStyle = cols[i]; g.lineWidth = 2; g.beginPath(); g.moveTo(px * k, py * k); g.lineTo((px + F.icos(S.a[i]) / 4096 * 7) * k, (py + F.isin(S.a[i]) / 4096 * 7) * k); g.stroke(); }
        }
        g.globalAlpha = 1;
        // nápisy
        const me = game_me();
        if (S.over >= 0) st.say(`<b>${L('Konec', 'Game over')}</b>`);
        else if (S.phase === 0) st.say(`<b>${Math.ceil((COUNT - S.t0) / 30)}</b><span>${L(`Kolo ${S.round + 1}`, `Round ${S.round + 1}`)}${me >= 0 ? ` · ${L('ty jsi', 'you are')} <i style="color:${cols[me]}">●</i>` : ''}</span>`);
        else if (S.phase === 2) st.say(S.winner >= 0 ? `<b>${KitLive.esc(net.players[S.winner].nick)}</b><span>${L('bere kolo!', 'takes the round!')}</span>` : `<b>${L('Remíza', 'Draw')}</b>`, S.winner >= 0 ? cols[S.winner] : '');
        else if (me >= 0 && !S.alive[me] && S.in[me]) st.say(`<span>${L('Narazil(a) jsi. Fandi ostatním!', 'You crashed. Cheer the others!')}</span>`);
        else st.say('');
        const hk = S.pts.join() + S.alive.join();
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, S.pts[i]])), { off: id => !S.alive[net.players.findIndex(p => p.id === id)] });
          if (me >= 0 && S.in[me] && !S.alive[me] && S.phase === 1 && !buzzed) { buzzed = true; KitTouch.buzz(80); }
          if (me >= 0 && S.alive[me]) buzzed = false;
        }
      },
      onEnd(S) {
        const me = game_me(), mine = me >= 0 ? S.pts[me] : 0, best = Math.max(...S.pts);
        api.solved({ score: mine, title: mine && mine === best ? L('Pán světelných stop!', 'Master of light!') : L('Konec zápasu', 'Match over') });
      },
    });
    function game_me() { return game ? game.me : -1; }
    const ctl = KitTouch.halves(st.wrap, v => { game.setInput(v); for (const p of pads) p.classList.toggle('on', p.dataset.s === v); });
    const key = new Set();
    const onKey = e => {
      const d = e.type === 'keydown', k = e.key === 'ArrowLeft' || e.key === 'a' ? 'L' : e.key === 'ArrowRight' || e.key === 'd' ? 'R' : null; if (!k) return;
      if (d) key.add(k); else key.delete(k);
      const v = key.has('L') && !key.has('R') ? 'L' : key.has('R') && !key.has('L') ? 'R' : 'N';
      game.setInput(v); for (const p of pads) p.classList.toggle('on', p.dataset.s === v);
    };
    addEventListener('keydown', onKey); addEventListener('keyup', onKey);
    void ctl;
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); KitTouch.destroy(); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); },
      _game: game,
      // e2e: stav hry = čisté přehrání záznamu tahů do stejného tiku
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="st-art" viewBox="0 0 120 120"><rect width="120" height="120" rx="12" fill="#05040f"/><path d="M10 100 H50 V40 H90 V20" stroke="#55f6ff" stroke-width="4" fill="none"/><path d="M110 70 H70 V100 H30 V60" stroke="#ff4fd8" stroke-width="4" fill="none"/><circle cx="90" cy="20" r="5" fill="#fff"/><circle cx="30" cy="60" r="5" fill="#fff"/></svg>`;
  }

  // testy v Node: stejné funkce jako ve hře
  const spec = { init, step, endTick, neutral: 'N', encode: v => v, decode: s => (s === 'L' || s === 'R' || s === 'N' ? s : undefined) };
  const _hash = S => ({ pts: Array.from(S.pts), round: S.round, over: S.over, x: Array.from(S.x), g: S.grid.reduce((h, v, i) => (h * 31 + v * (i + 1)) | 0, 7) });
  return { DIFFS, W, H, generate, init, step, endTick, create, art, _spec: spec, _hash, _inputs: r => 'LRN'[Math.floor(r() * 3)] };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'stopy', title: 'SVĚTELNÉ STOPY', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Jeď, zatáčej a uzavři soupeřům cestu. Kdo narazí do stopy nebo do zdi, končí. 2–6 hráčů, jen online.', 'Ride, turn and cut the others off. Hit a trail or a wall and you are out. 2–6 players, online only.'),
  diffs: Stopy.DIFFS, generate: Stopy.generate, create: Stopy.create, art: Stopy.art,
  online: { kind: 'live', min: 2, max: 6, fast: true, unit: Kit.L('kol', 'rounds') },
  rules: Kit.L(`<p>Světelné stopy se hrají jen online, ve 2 až 6 hráčích.</p>
    <ul><li>Tvoje světlo jede samo pořád dopředu a nechává za sebou stopu.</li>
    <li><b>Drž levou půlku</b> displeje a zatáčíš doleva, <b>pravou</b> doprava. Na počítači šipky nebo A / D.</li>
    <li>Kdo narazí do jakékoli stopy (i své) nebo do zdi, v kole končí. Poslední ve hře kolo vyhrává.</li>
    <li>Světla postupně zrychlují. Zápas vyhrává, kdo první získá 3 kola.</li></ul>`,
    `<p>Light trails is online only, for 2 to 6 players.</p>
    <ul><li>Your light keeps moving forward and leaves a trail behind.</li>
    <li><b>Hold the left half</b> of the screen to turn left, the <b>right half</b> to turn right. On a computer: arrows or A / D.</li>
    <li>Hit any trail (your own too) or a wall and your round is over. The last one riding wins the round.</li>
    <li>Lights speed up over time. First to win 3 rounds takes the match.</li></ul>`),
});
