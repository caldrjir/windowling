'use strict';
// ── SUMO ARÉNA · Windowling, jen online ─────────────────────────────────────
// 2–6 kuliček na kruhové plošině. Potáhni prstem jako prak a pusť: vystřelíš se opačným
// směrem a vrazíš do soupeřů. Kdo spadne z plošiny, končí; plošina se zmenšuje. Poslední
// na ní bere kolo, zápas do 3 kol. Simulace jen v celých číslech (KitAction), jednotky
// 1/256 bodu, plošina má na začátku poloměr 100 bodů.
const Sumo = (() => {
  const L = Kit.L, F = KitAction.fx;
  const WIN = 3, MAX_ROUNDS = 9, COUNT = 75, PAUSE = 80, BALL = 10 * 256, R0 = 100 * 256, R1 = 46 * 256;
  const SHRINK_AFTER = 300, SHRINK = 12, COOL = 22, POWER = 230, FRICTION = 247, MAXV = 9 * 256;
  const DIFFS = [{ id: 'normal', name: L('Zápas do 3', 'First to 3') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { a: 0, p: 0, k: 0 };

  function init(ctx) {
    const n = ctx.players.length;
    const S = { n, x: new Int32Array(n), y: new Int32Array(n), vx: new Int32Array(n), vy: new Int32Array(n), alive: new Uint8Array(n), in: new Uint8Array(n),
      fall: new Int32Array(n), lastK: new Int32Array(n), fired: new Int32Array(n), hit: new Int32Array(n), pts: new Int32Array(n),
      R: R0, round: 0, phase: 0, t0: 0, winner: -1, over: -1, rs: ctx.seed | 0, play: 0 };
    spawn(S, 0, new Array(n).fill(NEUTRAL));
    return S;
  }
  function spawn(S, seed, inp) {
    let r; [S.rs, r] = F.rnd(S.rs ^ seed); const rot = r & 1023;
    S.R = R0; S.phase = 0; S.t0 = 0; S.winner = -1; S.play = 0;
    for (let i = 0; i < S.n; i++) {
      S.in[i] = inp[i] === null ? 0 : 1; S.alive[i] = S.in[i]; S.fall[i] = -1; S.vx[i] = S.vy[i] = 0; S.fired[i] = -999; S.hit[i] = -999;
      const a = (rot + Math.floor((i * 1024) / S.n)) & 1023, d = 58 * 256;
      S.x[i] = Math.trunc((F.icos(a) * d) / 4096); S.y[i] = Math.trunc((F.isin(a) * d) / 4096);
      if (inp[i]) S.lastK[i] = inp[i].k; // výstřel z minulého kola se nepočítá
    }
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    if (S.phase === 0) { for (let i = 0; i < S.n; i++) if (inp[i]) S.lastK[i] = inp[i].k; if (++S.t0 >= COUNT) { S.phase = 1; S.t0 = 0; } return; }
    if (S.phase === 2) {
      // dokutálení a pauza
      move(S);
      if (++S.t0 < PAUSE) return;
      S.round++;
      for (let i = 0; i < S.n; i++) if (S.pts[i] >= WIN) S.over = t;
      if (S.round >= MAX_ROUNDS) S.over = t;
      if (S.over < 0) spawn(S, t, inp);
      return;
    }
    S.t0++; S.play++;
    if (S.play > SHRINK_AFTER && S.R > R1) S.R -= SHRINK;
    for (let i = 0; i < S.n; i++) {
      const v = inp[i];
      if (!S.alive[i]) continue;
      if (v === null) { S.alive[i] = 0; S.fall[i] = t; continue; }
      if (v.k !== S.lastK[i] && t - S.fired[i] >= COOL && v.p > 0) {
        S.lastK[i] = v.k; S.fired[i] = t;
        const a = v.a * 4, sp = v.p * POWER;
        S.vx[i] = F.clamp(S.vx[i] + Math.trunc((F.icos(a) * sp) / 4096), -MAXV, MAXV);
        S.vy[i] = F.clamp(S.vy[i] + Math.trunc((F.isin(a) * sp) / 4096), -MAXV, MAXV);
      } else if (v.k !== S.lastK[i] && v.p === 0) S.lastK[i] = v.k;
    }
    move(S);
    // pád z plošiny
    for (let i = 0; i < S.n; i++) {
      if (!S.alive[i]) continue;
      const d = F.isqrt(Math.floor(S.x[i] / 16) ** 2 + Math.floor(S.y[i] / 16) ** 2) * 16;
      if (d > S.R) { S.alive[i] = 0; S.fall[i] = t; }
    }
    let alive = 0, last = -1, playing = 0;
    for (let i = 0; i < S.n; i++) { if (S.alive[i]) { alive++; last = i; } if (S.in[i]) playing++; }
    if (alive <= (playing > 1 ? 1 : 0)) { S.phase = 2; S.t0 = 0; S.winner = alive === 1 ? last : -1; if (S.winner >= 0) S.pts[S.winner]++; }
  }
  // pohyb, tření, srážky (pružné, stejné hmotnosti)
  function move(S) {
    for (let i = 0; i < S.n; i++) {
      if (!S.in[i]) continue;
      S.x[i] += S.vx[i]; S.y[i] += S.vy[i];
      S.vx[i] = Math.trunc((S.vx[i] * FRICTION) / 256); S.vy[i] = Math.trunc((S.vy[i] * FRICTION) / 256);
    }
    for (let i = 0; i < S.n; i++) for (let j = i + 1; j < S.n; j++) {
      if (!S.alive[i] || !S.alive[j]) continue;
      const dx = S.x[j] - S.x[i], dy = S.y[j] - S.y[i];
      const ex = Math.trunc(dx / 16), ey = Math.trunc(dy / 16), d16 = F.isqrt(ex * ex + ey * ey), min16 = (2 * BALL) / 16;
      if (d16 >= min16) continue;
      const d = d16 || 1, nx = d16 ? Math.trunc((ex * 4096) / d) : 4096, ny = d16 ? Math.trunc((ey * 4096) / d) : 0;
      // rozstrčit
      const push = Math.trunc(((min16 - d16) * 16) / 2) + 1;
      S.x[i] -= Math.trunc((nx * push) / 4096); S.y[i] -= Math.trunc((ny * push) / 4096);
      S.x[j] += Math.trunc((nx * push) / 4096); S.y[j] += Math.trunc((ny * push) / 4096);
      // výměna rychlostí podél normály (trochu víc, ať to pěkně odhodí)
      const rv = Math.trunc(((S.vx[i] - S.vx[j]) * nx + (S.vy[i] - S.vy[j]) * ny) / 4096);
      if (rv <= 0) continue;
      const imp = Math.trunc((rv * 300) / 256);
      S.vx[i] -= Math.trunc((nx * imp) / 4096); S.vy[i] -= Math.trunc((ny * imp) / 4096);
      S.vx[j] += Math.trunc((nx * imp) / 4096); S.vy[j] += Math.trunc((ny * imp) / 4096);
      S.hit[i] = S.hit[j] = S.t0;
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => `${v.a}.${v.p}.${v.k}`,
    decode: s => { const m = /^(\d{1,3})\.(\d)\.(\d{1,4})$/.exec(s); if (!m || +m[1] > 255 || +m[2] > 7) return undefined; return { a: +m[1], p: +m[2], k: +m[3] }; },
  };

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const VW = 240, VH = 240; // viditelný svět v bodech (plošina + okraj)
    const st = KitAction.stage(el, VW, VH, { reserve: 210 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.foot.innerHTML = `<p class="sm-tip">${L('Potáhni prstem kamkoli a pusť: vystřelíš se opačným směrem.', 'Drag anywhere and let go: you shoot the opposite way.')}</p>`;
    let aim = null, k = 0, hudKey = '', buzzed = false;
    const platform = document.createElement('canvas');
    let platR = 0;
    function drawPlatform(rpx) {
      const s = Math.ceil(rpx * 2 + 8); platform.width = platform.height = s; platR = rpx;
      const g = platform.getContext('2d'), c = s / 2;
      const gr = g.createRadialGradient(c, c * 0.8, rpx * 0.1, c, c, rpx);
      gr.addColorStop(0, '#2b2160'); gr.addColorStop(0.7, '#1a1440'); gr.addColorStop(1, '#0e0b26');
      g.fillStyle = gr; g.beginPath(); g.arc(c, c, rpx, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.06)'; g.lineWidth = 1;
      for (let r = rpx * 0.25; r < rpx; r += rpx * 0.25) { g.beginPath(); g.arc(c, c, r, 0, Math.PI * 2); g.stroke(); }
      g.beginPath(); g.moveTo(c - rpx, c); g.lineTo(c + rpx, c); g.moveTo(c, c - rpx); g.lineTo(c, c + rpx); g.stroke();
    }
    const game = KitAction.run({
      net, ...spec,
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, sc = st.scale / 256, cx = st.cv.width / 2, cy = st.cv.height / 2, me = game ? game.me : -1;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        g.fillStyle = '#05040f'; g.fillRect(0, 0, st.cv.width, st.cv.height);
        // plošina (obrázek jen při změně velikosti)
        const rpx = Math.round(S.R * sc);
        if (Math.abs(rpx - platR) >= 1) drawPlatform(rpx);
        g.drawImage(platform, cx - platform.width / 2, cy - platform.height / 2);
        const pulse = S.play > SHRINK_AFTER && S.R > R1 && S.phase === 1 ? 0.6 + 0.4 * Math.sin(T * 0.4) : 0.45;
        g.strokeStyle = `rgba(255,79,109,${pulse.toFixed(2)})`; g.lineWidth = 3 * st.dpr;
        g.beginPath(); g.arc(cx, cy, rpx, 0, Math.PI * 2); g.stroke();
        // kuličky
        for (let i = 0; i < S.n; i++) {
          if (!S.in[i]) continue;
          const x = cx + (prev.x[i] + (S.x[i] - prev.x[i]) * alpha) * sc, y = cy + (prev.y[i] + (S.y[i] - prev.y[i]) * alpha) * sc;
          let r = BALL * sc;
          if (!S.alive[i]) { const f = Math.min(1, (T - S.fall[i]) / 20); if (f >= 1) continue; r *= 1 - f * 0.8; g.globalAlpha = 1 - f; }
          const sp = KitAction.glow(cols[i], 10);
          const gs = r * 2.6; g.drawImage(sp, x - gs, y - gs, gs * 2, gs * 2);
          const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
          gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, cols[i]); gr.addColorStop(1, '#0b0820');
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
          if (i === me && S.alive[i]) {
            const cd = Math.min(1, (T - S.fired[i]) / COOL);
            g.strokeStyle = cd < 1 ? 'rgba(255,255,255,0.35)' : '#fff'; g.lineWidth = 2 * st.dpr;
            g.beginPath(); g.arc(x, y, r + 4 * st.dpr, -Math.PI / 2, -Math.PI / 2 + cd * Math.PI * 2); g.stroke();
            if (aim && aim.p && S.phase === 1) {
              const len = (18 + aim.p * 9) * st.scale;
              g.strokeStyle = cols[i]; g.lineWidth = 3 * st.dpr; g.setLineDash([6 * st.dpr, 5 * st.dpr]);
              g.beginPath(); g.moveTo(x, y); g.lineTo(x + aim.dx * len, y + aim.dy * len); g.stroke(); g.setLineDash([]);
              g.fillStyle = cols[i]; g.beginPath(); g.arc(x + aim.dx * len, y + aim.dy * len, 4 * st.dpr, 0, Math.PI * 2); g.fill();
            }
          }
          g.globalAlpha = 1;
          if (S.phase !== 1 || i === me) { g.fillStyle = 'rgba(255,255,255,.8)'; g.font = `600 ${11 * st.dpr}px Space Grotesk, sans-serif`; g.textAlign = 'center'; g.fillText(net.players[i].nick, x, y - r - 6 * st.dpr); }
        }
        if (S.over >= 0) st.say(`<b>${L('Konec', 'Game over')}</b>`);
        else if (S.phase === 0) st.say(`<b>${Math.ceil((COUNT - S.t0) / 30)}</b><span>${L(`Kolo ${S.round + 1}`, `Round ${S.round + 1}`)}</span>`);
        else if (S.phase === 2) st.say(S.winner >= 0 ? `<b>${KitLive.esc(net.players[S.winner].nick)}</b><span>${L('vydržel(a) na plošině!', 'stayed on!')}</span>` : `<b>${L('Remíza', 'Draw')}</b>`, S.winner >= 0 ? cols[S.winner] : '');
        else if (me >= 0 && S.in[me] && !S.alive[me]) st.say(`<span>${L('Spadl(a) jsi. Příští kolo!', 'You fell off. Next round!')}</span>`);
        else if (S.play > SHRINK_AFTER && S.play < SHRINK_AFTER + 60) st.say(`<span>${L('Plošina se zmenšuje!', 'The platform is shrinking!')}</span>`);
        else st.say('');
        const hk = S.pts.join() + S.alive.join();
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, S.pts[i]])), { off: id => !S.alive[net.players.findIndex(p => p.id === id)] });
          if (me >= 0 && S.in[me] && !S.alive[me] && S.phase === 1 && !buzzed) { buzzed = true; KitTouch.buzz(90); api.sound('error'); }
          if (me >= 0 && S.alive[me]) buzzed = false;
        }
      },
      onEnd(S) {
        const me = game.me, mine = me >= 0 ? S.pts[me] : 0, best = Math.max(...S.pts);
        api.solved({ score: mine, title: mine && mine === best ? L('Král arény!', 'Arena champion!') : L('Konec zápasu', 'Match over') });
      },
    });
    KitTouch.slingshot(st.wrap, {
      max: 110,
      canStart: () => { const S = game.state; return game.me >= 0 && S.alive[game.me] && S.phase === 1; },
      onAim: a => { aim = a; },
      onFire: a => { const S = game.state; k = (Math.max(k, S.lastK[game.me]) + 1) % 10000; game.setInput({ a: a.a, p: a.p, k }); api.sound('place'); },
    });
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); KitTouch.destroy(); },
      _game: game,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="sm-art" viewBox="0 0 120 120"><defs><radialGradient id="smp" cx=".5" cy=".4"><stop offset="0" stop-color="#2b2160"/><stop offset="1" stop-color="#0e0b26"/></radialGradient></defs><circle cx="60" cy="60" r="52" fill="url(#smp)" stroke="#ff4f6d" stroke-width="2.5"/><circle cx="44" cy="62" r="11" fill="#55f6ff"/><circle cx="74" cy="48" r="11" fill="#ff4fd8"/><circle cx="96" cy="86" r="9" fill="#ffd166" opacity=".55"/><path d="M30 76 L22 86" stroke="#55f6ff" stroke-width="3" stroke-dasharray="4 3"/></svg>`;
  }

  const _hash = S => ({ pts: Array.from(S.pts), round: S.round, over: S.over, x: Array.from(S.x), y: Array.from(S.y), R: S.R });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _inputs: r => `${Math.floor(r() * 256)}.${Math.floor(r() * 8)}.${Math.floor(r() * 9999)}` };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'sumo', title: 'SUMO ARÉNA', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Natáhni prak, vystřel se a vystrč soupeře z plošiny. Plošina se zmenšuje, poslední na ní vyhrává. 2–6 hráčů, jen online.', 'Pull back, launch yourself and knock the others off. The platform shrinks; last one standing wins. 2–6 players, online only.'),
  diffs: Sumo.DIFFS, generate: Sumo.generate, create: Sumo.create, art: Sumo.art,
  online: { kind: 'live', min: 2, max: 6, fast: true, unit: Kit.L('kol', 'rounds') },
  rules: Kit.L(`<p>Sumo aréna se hraje jen online, ve 2 až 6 hráčích.</p>
    <ul><li>Jsi kulička na kruhové plošině. <b>Potáhni prstem</b> kamkoli po hřišti jako prak a <b>pusť</b>: vystřelíš se opačným směrem. Čím delší tah, tím silnější výstřel.</li>
    <li>Po výstřelu se prak chvilku nabíjí (kroužek kolem tebe).</li>
    <li>Vraž do soupeřů a vystrč je přes okraj. Kdo spadne, v kole končí.</li>
    <li>Po deseti sekundách se plošina začne zmenšovat. Poslední na plošině bere kolo, zápas vyhrává, kdo první získá 3 kola.</li></ul>`,
    `<p>Sumo arena is online only, for 2 to 6 players.</p>
    <ul><li>You are a ball on a round platform. <b>Drag</b> anywhere like a slingshot and <b>let go</b>: you shoot the opposite way. A longer pull is a stronger shot.</li>
    <li>After a shot the slingshot recharges for a moment (the ring around you).</li>
    <li>Ram the others and push them over the edge. Fall off and your round is over.</li>
    <li>After ten seconds the platform starts to shrink. The last one on it takes the round; first to 3 rounds wins.</li></ul>`),
});
