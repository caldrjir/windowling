'use strict';
// ── DVA NA LANĚ · Windowling, jen online, co-op přesně pro 2 ─────────────────
// Dva lezci svázaní lanem šplhají vzhůru po chytech, zespodu stoupá láva. Skáče se prakem:
// táhni prstem a pusť, lezec skočí opačným směrem a chytí se nejbližšího chytu. Lano měří
// 7 metrů: když skočíš moc daleko, zhoupneš se pod parťákem. Visíš-li na laně, můžeš se
// odrazit jen slaběji. Láva bere společná srdce. Doleťte spolu na vrchol (90 m).
// Simulace KitAction: celá čísla, stěna široká 200 bodů, výška nahoru, poloha v 1/256 bodu.
const Lano = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256, WALL = 200 * U, ROPE = 70 * U, R = 6 * U, GRAB = 9 * U, G = 40, POWER = 190;
  const SUMMIT = 900 * U, COUNT = 75, CROUCH = 3, AIR_MIN = 8, CRUMBLE = 45, MAXH = 128, HEARTS = 3, SAFE = 45;
  const DIFFS = [{ id: 'normal', name: L('Na vrchol', 'To the top') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { a: 0, p: 0, k: 0 };

  // chyty: řady po 28–40 bodech, v každé 2–3
  function holds(S) {
    let n = 0;
    const add = (x, y, cr) => { S.hx[n] = x; S.hy[n] = y; S.hc[n] = cr; S.ha[n] = 1; n++; };
    add(70 * U, 20 * U, 0); add(130 * U, 20 * U, 0);
    let y = 20, prev = [70, 130];
    while (n < MAXH - 8) {
      let r; [S.rs, r] = F.rnd(S.rs); y += 28 + (r % 13);
      if (y >= 900) break;
      const cnt = 2 + ((r >>> 8) % 2), row = [];
      // "páteř": první chyt řady je do 42 bodů vodorovně od páteře minulé řady, takže dva lezci
      // na sousedních chytech páteře jsou vždy na dosah lana (cesta nahoru existuje vždy)
      [S.rs, r] = F.rnd(S.rs);
      row.push(F.clamp(prev[0] - 42 + (r % 85), 16, 184));
      for (let k = 1; k < cnt; k++) {
        for (let tries = 0; tries < 12; tries++) {
          [S.rs, r] = F.rnd(S.rs); const x = 16 + (r % 169);
          if (row.every(v => Math.abs(v - x) >= 26)) { row.push(x); break; }
        }
      }
      for (let k = 0; k < row.length; k++) { [S.rs, r] = F.rnd(S.rs); add(row[k] * U, y * U, k > 0 && y >= 400 && r % 100 < 30 ? 1 : 0); }
      prev = row;
    }
    // vrcholová římsa
    for (let x = 22; x <= 178 && n < MAXH; x += 26) add(x * U, 900 * U, 0);
    S.nh = n;
  }
  function init(ctx) {
    const S = { n: 2, hx: new Int32Array(MAXH), hy: new Int32Array(MAXH), hc: new Uint8Array(MAXH), ha: new Uint8Array(MAXH), hg: new Int32Array(MAXH).fill(-1), nh: 0,
      x: new Int32Array(2), y: new Int32Array(2), vx: new Int32Array(2), vy: new Int32Array(2), grip: new Int16Array([0, 1]), crouch: new Int8Array(2), pa: new Int32Array(2), pp: new Int32Array(2),
      air: new Int32Array(2), lastK: new Int32Array(2), safe: new Int32Array(2), in: new Uint8Array([1, 1]),
      lava: -60 * U, lv: 35, hearts: HEARTS, best: 20 * U, t: 0, phase: 0, over: -1, won: 0, rs: ctx.seed | 0, burnAt: -1, burnP: -1, jumps: 0 };
    holds(S);
    for (let p = 0; p < 2; p++) { S.x[p] = S.hx[p]; S.y[p] = S.hy[p]; }
    return S;
  }
  const dist = (dx, dy) => F.isqrt(Math.floor(dx / 16) ** 2 + Math.floor(dy / 16) ** 2) * 16;
  function step(S, inp, t) {
    if (S.over >= 0) return;
    S.t++;
    for (let p = 0; p < 2; p++) if (inp[p] === null && S.in[p]) { S.in[p] = 0; S.over = t; return; }
    if (S.phase === 0) { for (let p = 0; p < 2; p++) if (inp[p]) S.lastK[p] = inp[p].k; if (S.t >= COUNT) S.phase = 1; return; }
    // láva
    if (S.t % 150 === 0) S.lv = Math.min(70, S.lv + 1);
    S.lava += S.lv;
    const ropeD = dist(S.x[1] - S.x[0], S.y[1] - S.y[0]);
    // odraz: nový tah prakem
    for (let p = 0; p < 2; p++) {
      const v = inp[p] || NEUTRAL, q = 1 - p;
      if (v.k !== S.lastK[p]) {
        S.lastK[p] = v.k;
        const hanging = S.grip[p] < 0 && S.grip[q] >= 0 && ropeD >= ROPE - 2 * U;
        if (v.p > 0 && !S.crouch[p] && (S.grip[p] >= 0 || hanging)) { S.crouch[p] = CROUCH; S.pa[p] = v.a * 4; S.pp[p] = S.grip[p] >= 0 ? v.p : Math.min(4, v.p); }
      }
      if (S.crouch[p] && --S.crouch[p] === 0) {
        const sp = S.pp[p] * POWER;
        S.vx[p] = Math.trunc((F.icos(S.pa[p]) * sp) / 4096); S.vy[p] = -Math.trunc((F.isin(S.pa[p]) * sp) / 4096);
        S.grip[p] = -1; S.air[p] = 0; S.jumps++;
      }
    }
    // chyty, které se drolí
    for (let h = 0; h < S.nh; h++) if (S.hc[h] && S.ha[h] && S.hg[h] >= 0 && t - S.hg[h] >= CRUMBLE) S.ha[h] = 0;
    // pohyb
    for (let p = 0; p < 2; p++) {
      if (S.grip[p] >= 0 && !S.ha[S.grip[p]]) { S.grip[p] = -1; S.air[p] = AIR_MIN; S.vx[p] = 0; S.vy[p] = 0; }
      if (S.grip[p] >= 0) { S.x[p] = S.hx[S.grip[p]]; S.y[p] = S.hy[S.grip[p]]; S.vx[p] = S.vy[p] = 0; continue; }
      S.air[p]++; S.vy[p] = Math.max(-1600, S.vy[p] - G);
      S.x[p] += S.vx[p]; S.y[p] += S.vy[p];
      if (S.x[p] < R) { S.x[p] = R; S.vx[p] = -S.vx[p] >> 1; }
      if (S.x[p] > WALL - R) { S.x[p] = WALL - R; S.vx[p] = -S.vx[p] >> 1; }
    }
    // lano
    const dx = S.x[1] - S.x[0], dy = S.y[1] - S.y[0], d = dist(dx, dy);
    if (d > ROPE && d > 0) {
      const nx = Math.trunc((dx * 4096) / d), ny = Math.trunc((dy * 4096) / d), over = d - ROPE;
      const g0 = S.grip[0] >= 0, g1 = S.grip[1] >= 0;
      if (!(g0 && g1)) {
        // kdo se drží, nehne se; jinak se oba přitáhnou napůl
        const w0 = g0 ? 0 : g1 ? 2 : 1, w1 = g1 ? 0 : g0 ? 2 : 1;
        S.x[0] += Math.trunc((nx * over * w0) / 8192); S.y[0] += Math.trunc((ny * over * w0) / 8192);
        S.x[1] -= Math.trunc((nx * over * w1) / 8192); S.y[1] -= Math.trunc((ny * over * w1) / 8192);
        // vzdalující se rychlost pryč (kyvadlo), trochu tlumení
        const rv = Math.trunc(((S.vx[1] - S.vx[0]) * nx + (S.vy[1] - S.vy[0]) * ny) / 4096);
        if (rv > 0) {
          S.vx[0] += Math.trunc((nx * rv * w0) / 8192); S.vy[0] += Math.trunc((ny * rv * w0) / 8192);
          S.vx[1] -= Math.trunc((nx * rv * w1) / 8192); S.vy[1] -= Math.trunc((ny * rv * w1) / 8192);
        }
        for (let p = 0; p < 2; p++) if (S.grip[p] < 0) { S.vx[p] = Math.trunc((S.vx[p] * 250) / 256); S.vy[p] = Math.trunc((S.vy[p] * 250) / 256); }
      }
    }
    // chycení: nejbližší chyt na dosah (a ne dál, než dovolí lano)
    for (let p = 0; p < 2; p++) {
      if (S.grip[p] >= 0 || S.air[p] < AIR_MIN) continue;
      const q = 1 - p; let best = -1, bd = GRAB;
      for (let h = 0; h < S.nh; h++) {
        if (!S.ha[h] || S.grip[q] === h) continue;
        const e = dist(S.hx[h] - S.x[p], S.hy[h] - S.y[p]);
        if (e > bd) continue;
        if (S.grip[q] >= 0 && dist(S.hx[h] - S.x[q], S.hy[h] - S.y[q]) > ROPE + 4 * U) continue;
        best = h; bd = e;
      }
      if (best >= 0) { S.grip[p] = best; S.x[p] = S.hx[best]; S.y[p] = S.hy[best]; S.vx[p] = S.vy[p] = 0; if (S.hc[best] && S.hg[best] < 0) S.hg[best] = t; }
    }
    // láva
    for (let p = 0; p < 2; p++) {
      if (S.safe[p] > 0) S.safe[p]--;
      if (S.y[p] - R > S.lava || S.safe[p] > 0) continue;
      S.hearts--; S.burnAt = t; S.burnP = p; S.safe[p] = SAFE;
      if (S.hearts <= 0) { S.hearts = 0; S.over = t; return; }
      S.grip[p] = -1; S.air[p] = 0; S.vx[p] = 0; S.vy[p] = 1500; S.y[p] = S.lava + R;
      S.lava -= 25 * U; // láva po zásahu chvilku ustoupí, ať je šance se chytit
    }
    const low = Math.min(S.y[0], S.y[1]);
    if (low > S.best && S.grip[0] >= 0 && S.grip[1] >= 0) S.best = low;
    if (S.grip[0] >= 0 && S.grip[1] >= 0 && S.y[0] >= SUMMIT && S.y[1] >= SUMMIT) { S.won = 1; S.over = t; }
  }
  const scoreOf = S => Math.floor(S.best / U / 10) + (S.won ? 100 + 50 * S.hearts : 0);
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
    const VW = 200, VH = 300;
    const st = KitAction.stage(el, VW, VH, { reserve: 175 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.cv.classList.add('ln-wall');
    st.foot.innerHTML = `<p class="ln-tip">${L('Táhni a pusť: lezec skočí opačným směrem.', 'Drag and let go: you jump the other way.')}</p>`;
    let cam = 0, aim = null, k = 0, hudKey = '', burnSeen = -1, jumpSeen = 0, ended = false, bg = null, bgKey = '';
    const disp = [null, null];
    const me = () => (game ? game.me : -1);
    function drawBg() {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height;
      const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, c.height);
      gr.addColorStop(0, '#120c2e'); gr.addColorStop(1, '#2a0f24'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
      bg = c;
    }
    function rockTexture(g, k2, off) {
      // skalní žíly, posouvají se s kamerou (pomalejší paralaxa)
      g.strokeStyle = 'rgba(255,255,255,0.035)'; g.lineWidth = 2 * st.dpr;
      const step = 60, start = Math.floor((off * 0.6) / step) * step;
      for (let y = start; y < off * 0.6 + VH + step; y += step) {
        const sy = (VH - (y - off * 0.6)) * k2, s = (y * 2654435761) >>> 0;
        g.beginPath(); g.moveTo(0, sy); g.bezierCurveTo(VW * 0.3 * k2, sy - (s % 40) * k2 * 0.5, VW * 0.6 * k2, sy + ((s >> 8) % 40) * k2 * 0.5, VW * k2, sy - 10 * k2); g.stroke();
      }
    }
    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, hx: S.hx, hy: S.hy, hc: S.hc, ha: S.ha.slice(), hg: S.hg.slice(), x: S.x.slice(), y: S.y.slice(), vx: S.vx.slice(), vy: S.vy.slice(), grip: S.grip.slice(), crouch: S.crouch.slice(), pa: S.pa.slice(), pp: S.pp.slice(), air: S.air.slice(), lastK: S.lastK.slice(), safe: S.safe.slice(), in: S.in.slice() }),
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, k2 = st.scale, m = me();
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        if (bgKey !== String(st.cv.width)) { bgKey = String(st.cv.width); drawBg(); }
        // polohy (parťák se k simulaci dotahuje plynule)
        const pos = [0, 1].map(p => [prev.x[p] + (S.x[p] - prev.x[p]) * alpha, prev.y[p] + (S.y[p] - prev.y[p]) * alpha]);
        for (let p = 0; p < 2; p++) {
          if (p === m || !disp[p]) { disp[p] = pos[p].slice(); continue; }
          disp[p][0] += (pos[p][0] - disp[p][0]) * 0.5; disp[p][1] += (pos[p][1] - disp[p][1]) * 0.5;
        }
        // kamera: střed mezi lezci, nikdy dolů
        const mid = (disp[0][1] + disp[1][1]) / 2 / U;
        cam = Math.max(cam, mid - 130);
        const Y = h => (VH - (h / U - cam)) * k2, X = x => (x / U) * k2;
        g.drawImage(bg, 0, 0);
        rockTexture(g, k2, cam);
        // výška po 10 m
        g.fillStyle = 'rgba(255,255,255,0.18)'; g.font = `${7 * k2}px Space Grotesk, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
        for (let h = Math.ceil(cam / 100) * 100; h < cam + VH; h += 100) { const y = Y(h * U); g.fillRect(0, y, 6 * k2, 1); g.fillText(`${h / 10} m`, 8 * k2, y); }
        // vrchol
        const sy = Y(SUMMIT);
        if (sy > -20) {
          g.fillStyle = 'rgba(125,255,155,0.12)'; g.fillRect(0, 0, VW * k2, sy);
          g.strokeStyle = '#7dff9b'; g.lineWidth = 2 * st.dpr; g.beginPath(); g.moveTo(0, sy - 8 * k2); g.lineTo(VW * k2, sy - 8 * k2); g.stroke();
          g.fillStyle = '#7dff9b'; g.textAlign = 'center'; g.font = `700 ${9 * k2}px Unbounded, sans-serif`; g.fillText(L('VRCHOL', 'SUMMIT'), VW * k2 / 2, sy - 18 * k2);
        }
        // chyty
        for (let h = 0; h < S.nh; h++) {
          const y = Y(S.hy[h]); if (y < -10 * k2 || y > (VH + 10) * k2) continue;
          const x = X(S.hx[h]);
          if (!S.ha[h]) { g.fillStyle = 'rgba(140,110,90,0.25)'; g.beginPath(); g.arc(x, y + 4 * k2, 2 * k2, 0, Math.PI * 2); g.fill(); continue; }
          const shaking = S.hc[h] && S.hg[h] >= 0 ? Math.sin(T * 2) * k2 * 0.8 : 0;
          g.fillStyle = S.hc[h] ? '#8a6a52' : '#6e64c8';
          g.beginPath(); g.ellipse(x + shaking, y, 6 * k2, 4 * k2, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = S.hc[h] ? '#b08a6a' : '#9a8ff0'; g.beginPath(); g.ellipse(x + shaking - k2, y - 1.2 * k2, 4 * k2, 2 * k2, 0, 0, Math.PI * 2); g.fill();
          if (S.hc[h]) { g.strokeStyle = '#3a2418'; g.lineWidth = k2 * 0.6; g.beginPath(); g.moveTo(x - 3 * k2, y - 2 * k2); g.lineTo(x, y); g.lineTo(x - k2, y + 3 * k2); g.stroke(); }
        }
        // lano (prověšené podle napětí)
        const [ax, ay] = [X(disp[0][0]), Y(disp[0][1])], [bx, by] = [X(disp[1][0]), Y(disp[1][1])];
        const dd = Math.hypot(disp[1][0] - disp[0][0], disp[1][1] - disp[0][1]) / ROPE, slack = Math.max(0, 1 - dd);
        g.strokeStyle = dd > 0.97 ? '#ffd166' : '#e8e2ff'; g.lineWidth = 1.6 * k2;
        g.beginPath(); g.moveTo(ax, ay); g.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + slack * 40 * k2, bx, by); g.stroke();
        // lezci
        for (let p = 0; p < 2; p++) {
          const x = X(disp[p][0]), y = Y(disp[p][1]), r = (R / U) * k2, squash = S.crouch[p] ? 0.75 : 1;
          if (S.safe[p] > 0 && T % 6 < 3) g.globalAlpha = 0.4;
          const sp = KitAction.glow(cols[p], 8); g.drawImage(sp, x - r * 2.5, y - r * 2.5, r * 5, r * 5);
          g.fillStyle = cols[p]; g.beginPath(); g.ellipse(x, y + r * (1 - squash), r, r * squash, 0, 0, Math.PI * 2); g.fill();
          // oči koukají nahoru
          g.fillStyle = '#fff'; g.beginPath(); g.arc(x - r * 0.35, y - r * 0.25, r * 0.28, 0, Math.PI * 2); g.arc(x + r * 0.35, y - r * 0.25, r * 0.28, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#120c2e'; g.beginPath(); g.arc(x - r * 0.33, y - r * 0.35, r * 0.13, 0, Math.PI * 2); g.arc(x + r * 0.37, y - r * 0.35, r * 0.13, 0, Math.PI * 2); g.fill();
          if (S.grip[p] >= 0) { g.strokeStyle = cols[p]; g.lineWidth = 1.4 * k2; g.beginPath(); g.moveTo(x - r * 0.8, y - r * 0.4); g.lineTo(x - r * 1.1, y - r * 1.3); g.moveTo(x + r * 0.8, y - r * 0.4); g.lineTo(x + r * 1.1, y - r * 1.3); g.stroke(); }
          g.globalAlpha = 1;
          if (p === m && S.phase === 1 && S.over < 0) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = st.dpr; g.beginPath(); g.arc(x, y, r * 1.9, 0, Math.PI * 2); g.stroke(); }
        }
        // náhled skoku (jen místně)
        if (aim && m >= 0 && aim.p) {
          const hanging = S.grip[m] < 0;
          let px = disp[m][0], py = disp[m][1]; const sp = (hanging ? Math.min(4, aim.p) : aim.p) * POWER, an = (aim.a * 4 / 1024) * Math.PI * 2;
          let vx = Math.cos(an) * sp, vy = -Math.sin(an) * sp;
          g.fillStyle = 'rgba(255,255,255,0.75)';
          for (let i = 1; i <= 34; i++) { vy -= G; px += vx; py += vy; if (i % 3 === 0) { g.beginPath(); g.arc(X(px), Y(py), k2 * (1.3 - i / 60), 0, Math.PI * 2); g.fill(); } }
        }
        // láva
        const ly = Y(S.lava);
        if (ly < (VH + 30) * k2) {
          const sp = KitAction.glow('#ff7a3d', 14);
          g.globalAlpha = 0.5; g.drawImage(sp, -VW * k2 * 0.25, ly - 50 * k2, VW * k2 * 1.5, 100 * k2); g.globalAlpha = 1;
          const lg = g.createLinearGradient(0, ly, 0, ly + 60 * k2); lg.addColorStop(0, '#ffb347'); lg.addColorStop(0.15, '#ff5a2a'); lg.addColorStop(1, '#7a1020');
          g.fillStyle = lg; g.beginPath(); g.moveTo(0, st.cv.height);
          for (let x = 0; x <= VW; x += 10) g.lineTo(x * k2, ly + Math.sin(x * 0.12 + T * 0.15) * 2.5 * k2);
          g.lineTo(VW * k2, st.cv.height); g.closePath(); g.fill();
        }
        // zvuky a vibrace (se zpožděním, ať se neozve vrácený zásah)
        if (S.burnAt !== burnSeen && S.burnAt >= 0 && T - S.burnAt >= 6) { burnSeen = S.burnAt; api.sound('error'); KitTouch.buzz([90, 40, 90]); }
        if (S.jumps > jumpSeen) { jumpSeen = S.jumps; } else if (S.jumps < jumpSeen) jumpSeen = S.jumps;
        // nápisy
        const low = Math.min(S.y[0], S.y[1]) / U, gap = (low - S.lava / U) / 10;
        if (S.over >= 0) st.say(S.won ? `<b>${L('Vrchol!', 'Summit!')}</b><span>${scoreOf(S)} ${L('bodů', 'points')}</span>` : `<b>${!S.in[0] || !S.in[1] ? L('Parťák odešel', 'Partner left') : L('Láva vás dostala', 'The lava got you')}</b><span>${Math.floor(S.best / U / 10)} m</span>`, S.won ? '#7dff9b' : '#ff7a3d');
        else if (S.phase === 0) st.say(`<b>${Math.ceil((COUNT - S.t) / 30)}</b><span>${L('Lezte střídavě: jeden drží, druhý skáče.', 'Take turns: one holds, the other jumps.')}</span>`);
        else if (gap < 4) st.say(`<span class="ln-hot">${L('Láva je blízko!', 'Lava is close!')}</span>`);
        else st.say('');
        const hk = `${S.hearts}|${Math.floor(low / 10)}`;
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = `<div class="ln-hud"><span class="ln-hearts">${'<i class="on"></i>'.repeat(S.hearts)}${'<i></i>'.repeat(HEARTS - S.hearts)}</span><span><b>${Math.max(0, Math.floor(low / 10))}</b> / 90 m</span></div>${KitLive.scoreboard(net, null)}`;
        }
      },
      onEnd(S) {
        if (ended) return; ended = true;
        const title = S.won ? L('Spolu na vrcholu!', 'Together at the top!') : L(`Došli jste do ${Math.floor(S.best / U / 10)} m`, `You reached ${Math.floor(S.best / U / 10)} m`);
        if (S.won) api.solved({ score: scoreOf(S), title }); else api.failed({ score: scoreOf(S), title });
      },
    });
    KitTouch.slingshot(st.wrap, {
      max: 110,
      canStart: () => { const S = game.state; return game.me >= 0 && S.phase === 1 && S.over < 0; },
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
    el.innerHTML = `<svg class="ln-art" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#140c2e"/><path d="M0 98q15-6 30 0t30 0 30 0 30 0V120H0z" fill="#ff5a2a"/><ellipse cx="34" cy="70" rx="7" ry="4" fill="#6e64c8"/><ellipse cx="80" cy="40" rx="7" ry="4" fill="#6e64c8"/><ellipse cx="58" cy="22" rx="7" ry="4" fill="#8a6a52"/><path d="M34 62Q50 70 80 33" stroke="#e8e2ff" stroke-width="2" fill="none"/><circle cx="34" cy="62" r="7" fill="#55f6ff"/><circle cx="80" cy="33" r="7" fill="#ff4fd8"/></svg>`;
  }
  const _hash = S => ({ x: Array.from(S.x), y: Array.from(S.y), grip: Array.from(S.grip), lava: S.lava, hearts: S.hearts, best: S.best, over: S.over });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _holds: holds, _inputs: r => `${Math.floor(r() * 256)}.${Math.floor(r() * 8)}.${Math.floor(r() * 10000)}` };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'lano', title: 'DVA NA LANĚ', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Dva lezci na jednom laně, zespodu stoupá láva. Skákejte prakem po chytech a jistěte se navzájem. Co-op pro dva, jen online.', 'Two climbers on one rope, lava rising below. Slingshot from hold to hold and catch each other. Co-op for two, online only.'),
  diffs: Lano.DIFFS, generate: Lano.generate, create: Lano.create, art: Lano.art,
  online: { kind: 'live', min: 2, max: 2, fast: true, coop: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Dva na laně je <b>kooperativní</b> hra jen online pro dva. Vyhráváte nebo prohráváte spolu.</p>
    <ul><li>Jste dva lezci svázaní 7m lanem. <b>Potáhni prstem</b> kamkoli a <b>pusť</b>: lezec skočí opačným směrem a chytí se chytu, který mine.</li>
    <li>Když skočíš dál, než lano dovolí, zhoupneš se pod parťákem. Visíš-li na laně, můžeš se odrazit jen slaběji.</li>
    <li>Hnědé chyty se chvíli po chycení rozpadnou.</li>
    <li>Zespodu stoupá <b>láva</b> a pořád zrychluje. Každý dotyk vezme jedno ze tří společných srdcí.</li>
    <li>Lezte střídavě a domlouvejte se. Vyhráváte, když jste oba na vrcholu v 90 metrech.</li></ul>`,
    `<p>Two on a rope is a <b>cooperative</b> online-only game for two. You win or lose together.</p>
    <ul><li>You are two climbers tied with a 7 m rope. <b>Drag</b> anywhere and <b>let go</b>: your climber jumps the other way and grabs any hold it passes.</li>
    <li>Jump further than the rope allows and you swing below your partner. Hanging on the rope, you can only push off weakly.</li>
    <li>Brown holds crumble shortly after you grab them.</li>
    <li><b>Lava</b> rises from below and keeps speeding up. Each touch costs one of your three shared hearts.</li>
    <li>Take turns and talk. You win when both of you reach the summit at 90 metres.</li></ul>`),
});
