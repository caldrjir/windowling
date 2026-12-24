'use strict';
// ── TANKOVÝ SOUBOJ · Windowling, jen online, 2–4 hráči ──────────────────────
// Malé tanky v bludišti viděném shora. Levý palec řídí jízdu, pravý míří (ukazuje se dráha
// střely i s odrazy) a když ho pustíš, tank vystřelí. Střely se odrážejí od zdí (i zpátky na tebe). Koho střela trefí, v kole končí;
// poslední tank bere bod, každé kolo má nové bludiště. Vyhrává, kdo má první 5 bodů.
// Simulace KitAction: jen celá čísla. Bludiště je mřížka dlaždic 6 × 6 bodů (zeď / volno),
// buňka bludiště = 3 volné dlaždice + 1 dlaždice zdi. Poloha v 1/256 bodu.
const Souboj = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256, T = 6 * U;
  const CW = 7, CH = 10, TW = CW * 4 + 1, TH = CH * 4 + 1, WW = TW * T, WH = TH * T;
  const WIN = 5, COUNT = 75, PAUSE = 80, ROUND_MAX = 30 * 75, TR = 5 * U + 128, BR = 1 * U + 128;
  const SPEED = 150, BSPEED = 3 * U + 128, BLIFE = 170, COOL = 16, PER = 3, OWN_GRACE = 8;
  const DIFFS = [{ id: 'normal', name: L('Do 5 bodů', 'First to 5') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { ma: 0, mm: 0, aa: 0, k: 0 };

  // ── Bludiště: náhodné prohledávání do hloubky + pár proražených zdí navíc (smyčky) ──
  function maze(S) {
    const g = S.wall; g.fill(0);
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (x % 4 === 0 || y % 4 === 0) g[y * TW + x] = 1;
    const seen = new Uint8Array(CW * CH), stack = [0]; seen[0] = 1;
    const open = (cx, cy, d) => { // d: 0 vpravo, 1 dolů, 2 vlevo, 3 nahoru
      const bx = cx * 4, by = cy * 4;
      for (let k = 1; k <= 3; k++) {
        if (d === 0) g[(by + k) * TW + bx + 4] = 0; else if (d === 2) g[(by + k) * TW + bx] = 0;
        else if (d === 1) g[(by + 4) * TW + bx + k] = 0; else g[by * TW + bx + k] = 0;
      }
    };
    const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    while (stack.length) {
      const c = stack[stack.length - 1], cx = c % CW, cy = (c / CW) | 0, opts = [];
      for (let d = 0; d < 4; d++) { const nx = cx + DX[d], ny = cy + DY[d]; if (nx >= 0 && ny >= 0 && nx < CW && ny < CH && !seen[ny * CW + nx]) opts.push(d); }
      if (!opts.length) { stack.pop(); continue; }
      let r; [S.rs, r] = F.rnd(S.rs); const d = opts[r % opts.length];
      open(cx, cy, d); const n = (cy + DY[d]) * CW + cx + DX[d]; seen[n] = 1; stack.push(n);
    }
    // smyčky: zhruba třetina vnitřních zdí navíc pryč, ať se dá kličkovat
    for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) for (let d = 0; d < 2; d++) {
      if ((d === 0 && cx === CW - 1) || (d === 1 && cy === CH - 1)) continue;
      let r; [S.rs, r] = F.rnd(S.rs); if (r % 100 < 30) open(cx, cy, d);
    }
    // sloupky, které zůstaly osamocené, pryč (hezčí a průchodnější)
    for (let y = 4; y < TH - 1; y += 4) for (let x = 4; x < TW - 1; x += 4) if (!g[y * TW + x - 1] && !g[y * TW + x + 1] && !g[(y - 1) * TW + x] && !g[(y + 1) * TW + x]) g[y * TW + x] = 0;
  }
  const wallAt = (S, x, y) => { const tx = Math.floor(x / T), ty = Math.floor(y / T); return tx < 0 || ty < 0 || tx >= TW || ty >= TH || S.wall[ty * TW + tx] === 1; };
  // kruh (x, y, r) zasahuje do zdi?
  function hitsWall(S, x, y, r) {
    const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T), y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
    for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
      if (tx >= 0 && ty >= 0 && tx < TW && ty < TH && !S.wall[ty * TW + tx]) continue;
      const nx = F.clamp(x, tx * T, tx * T + T), ny = F.clamp(y, ty * T, ty * T + T), dx = x - nx, dy = y - ny;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  function init(ctx) {
    const n = ctx.players.length, B = n * PER;
    const S = { n, wall: new Uint8Array(TW * TH), x: new Int32Array(n), y: new Int32Array(n), a: new Int32Array(n), aim: new Int32Array(n), alive: new Uint8Array(n),
      in: new Uint8Array(n).fill(1), lastK: new Int32Array(n), want: new Uint8Array(n), cool: new Int32Array(n), pts: new Int32Array(n), dieAt: new Int32Array(n).fill(-1), killer: new Int8Array(n).fill(-1),
      bx: new Int32Array(B), by: new Int32Array(B), bvx: new Int32Array(B), bvy: new Int32Array(B), bl: new Int32Array(B), bo: new Int8Array(B).fill(-1),
      round: 0, phase: 0, t0: 0, rt: 0, winner: -1, over: -1, rs: ctx.seed | 0, shots: 0 };
    spawn(S);
    return S;
  }
  function spawn(S) {
    maze(S); S.phase = 0; S.t0 = 0; S.rt = 0; S.winner = -1; S.bl.fill(0); S.bo.fill(-1);
    const corners = [[0, 0], [CW - 1, CH - 1], [CW - 1, 0], [0, CH - 1]];
    let r; [S.rs, r] = F.rnd(S.rs); const rot = S.n === 2 ? (r % 2) * 2 : r % 4;
    for (let i = 0; i < S.n; i++) {
      const [cx, cy] = corners[(i + rot) % 4];
      S.x[i] = (cx * 4 + 2) * T + T / 2; S.y[i] = (cy * 4 + 2) * T + T / 2;
      S.a[i] = S.aim[i] = cy === 0 ? 256 : 768; S.alive[i] = S.in[i]; S.cool[i] = 0; S.dieAt[i] = -1; S.killer[i] = -1;
    }
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    for (let p = 0; p < S.n; p++) if (inp[p] === null && S.in[p]) { S.in[p] = 0; if (S.alive[p]) { S.alive[p] = 0; S.dieAt[p] = t; } }
    if (S.phase === 0) { for (let p = 0; p < S.n; p++) if (inp[p]) S.lastK[p] = inp[p].k; if (++S.t0 >= COUNT) { S.phase = 1; S.t0 = 0; } }
    else if (S.phase === 2) {
      if (++S.t0 < PAUSE) return;
      const best = Math.max(...S.pts), live = S.in.reduce((a, b) => a + b, 0);
      if (best >= WIN || live < 2) { S.over = t; return; }
      S.round++; spawn(S); return;
    }
    // tanky
    for (let p = 0; p < S.n; p++) {
      if (!S.alive[p]) continue;
      const v = inp[p] || NEUTRAL;
      S.aim[p] = (v.aa * 4) & 1023;
      // výstřel: nový stisk (čítač); když se věž ještě nabíjí, vystřelí hned po nabití
      if (v.k !== S.lastK[p]) { S.lastK[p] = v.k; S.want[p] = 1; }
      if (v.mm) {
        const want = (v.ma * 16) & 1023, sp = Math.trunc((SPEED * [0, 5, 8, 10][v.mm]) / 10);
        // tělo se k jízdě natáčí rychle, ale ne skokem
        const diff = ((want - S.a[p] + 1536) & 1023) - 512;
        S.a[p] = (S.a[p] + F.clamp(diff, -96, 96)) & 1023;
        const mx = Math.trunc((F.icos(want) * sp) / 4096), my = Math.trunc((F.isin(want) * sp) / 4096);
        if (!hitsWall(S, S.x[p] + mx, S.y[p], TR)) S.x[p] += mx;
        if (!hitsWall(S, S.x[p], S.y[p] + my, TR)) S.y[p] += my;
      }
      if (S.cool[p] > 0) S.cool[p]--;
      if (S.want[p] && S.phase === 1 && S.cool[p] === 0) {
        S.want[p] = 0;
        let slot = -1, mine = 0;
        for (let b = 0; b < S.bl.length; b++) { if (S.bl[b] > 0 && S.bo[b] === p) mine++; else if (S.bl[b] <= 0 && slot < 0 && b >= p * PER && b < p * PER + PER) slot = b; }
        if (mine < PER && slot >= 0) {
          const cx = F.icos(S.aim[p]), sy = F.isin(S.aim[p]), off = TR + BR + U;
          const bx = S.x[p] + Math.trunc((cx * off) / 4096), by = S.y[p] + Math.trunc((sy * off) / 4096);
          if (!wallAt(S, bx, by)) {
            S.bx[slot] = bx; S.by[slot] = by; S.bvx[slot] = Math.trunc((cx * BSPEED) / 4096); S.bvy[slot] = Math.trunc((sy * BSPEED) / 4096);
            S.bl[slot] = BLIFE; S.bo[slot] = p; S.cool[p] = COOL; S.shots++;
          }
        }
      }
    }
    // tanky se neprolínají
    for (let i = 0; i < S.n; i++) for (let j = i + 1; j < S.n; j++) {
      if (!S.alive[i] || !S.alive[j]) continue;
      const dx = S.x[j] - S.x[i], dy = S.y[j] - S.y[i], d2 = dx * dx + dy * dy, min = TR * 2;
      if (d2 >= min * min) continue;
      const d = F.isqrt(d2), push = (min - d + 1) >> 1, nx = d ? Math.trunc((dx * 4096) / d) : 4096, ny = d ? Math.trunc((dy * 4096) / d) : 0;
      const ix = S.x[i] - Math.trunc((nx * push) / 4096), iy = S.y[i] - Math.trunc((ny * push) / 4096), jx = S.x[j] + Math.trunc((nx * push) / 4096), jy = S.y[j] + Math.trunc((ny * push) / 4096);
      if (!hitsWall(S, ix, iy, TR)) { S.x[i] = ix; S.y[i] = iy; }
      if (!hitsWall(S, jx, jy, TR)) { S.x[j] = jx; S.y[j] = jy; }
    }
    // střely: osa po ose, odraz od zdi
    for (let b = 0; b < S.bl.length; b++) {
      if (S.bl[b] <= 0) continue;
      S.bl[b]--;
      const nx = S.bx[b] + S.bvx[b];
      if (wallAt(S, nx, S.by[b])) S.bvx[b] = -S.bvx[b]; else S.bx[b] = nx;
      const ny = S.by[b] + S.bvy[b];
      if (wallAt(S, S.bx[b], ny)) S.bvy[b] = -S.bvy[b]; else S.by[b] = ny;
      for (let p = 0; p < S.n; p++) {
        if (!S.alive[p] || (S.bo[b] === p && BLIFE - S.bl[b] < OWN_GRACE)) continue;
        const dx = S.bx[b] - S.x[p], dy = S.by[b] - S.y[p], r = TR + BR;
        if (dx * dx + dy * dy >= r * r) continue;
        S.alive[p] = 0; S.dieAt[p] = t; S.killer[p] = S.bo[b]; S.bl[b] = 0;
        break;
      }
    }
    if (S.phase !== 1) return;
    S.rt++;
    const alive = []; for (let p = 0; p < S.n; p++) if (S.alive[p]) alive.push(p);
    if (alive.length <= 1 || S.rt >= ROUND_MAX) {
      S.winner = alive.length === 1 ? alive[0] : -1;
      if (S.winner >= 0) S.pts[S.winner]++;
      S.phase = 2; S.t0 = 0;
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => `${v.ma}.${v.mm}.${v.aa}.${v.k}`,
    decode: s => { const m = /^(\d{1,2})\.([0-3])\.(\d{1,3})\.(\d{1,4})$/.exec(s); if (!m || +m[1] > 63 || +m[3] > 255) return undefined; return { ma: +m[1], mm: +m[2], aa: +m[3], k: +m[4] }; },
  };

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const st = KitAction.stage(el, WW / U, WH / U, { reserve: 300 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.cv.classList.add('tk-field');
    st.foot.innerHTML = `<div class="tk-pads"><div class="tk-pad l"><span>${L('jízda', 'drive')}</span></div><div class="tk-pad r"><span>${L('miř a pusť = výstřel', 'aim, let go = fire')}</span></div></div>`;
    let aimLocal = -1;
    let maze_ = null, mazeKey = '', hudKey = '', lastShots = 0, lastDead = '', buzzed = false;
    const me = () => (game ? game.me : -1);
    function drawMaze(S) {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height;
      const g = c.getContext('2d'), k = st.scale, t = (T / U) * k;
      const bg = g.createRadialGradient(c.width / 2, c.height / 2, 0, c.width / 2, c.height / 2, c.height * 0.7);
      bg.addColorStop(0, '#16123a'); bg.addColorStop(1, '#07051a'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = 'rgba(255,255,255,0.03)';
      for (let y = 0; y < TH; y++) for (let x = (y % 2); x < TW; x += 2) g.fillRect(x * t, y * t, t, t);
      // záře zdí, pak zdi
      // záře: maska zdí 1 pixel = 1 dlaždice, roztažená s vyhlazením
      const mask = document.createElement('canvas'); mask.width = TW; mask.height = TH;
      const mc = mask.getContext('2d'), mi = mc.createImageData(TW, TH);
      for (let i = 0; i < TW * TH; i++) if (S.wall[i]) { mi.data[i * 4] = 85; mi.data[i * 4 + 1] = 246; mi.data[i * 4 + 2] = 255; mi.data[i * 4 + 3] = 255; }
      mc.putImageData(mi, 0, 0); g.imageSmoothingEnabled = true;
      g.globalAlpha = 0.22; g.drawImage(mask, -t, -t, c.width + 2 * t, c.height + 2 * t);
      g.globalAlpha = 0.3; g.drawImage(mask, -t * 0.4, -t * 0.4, c.width + 0.8 * t, c.height + 0.8 * t); g.globalAlpha = 1;
      g.fillStyle = '#2b2a6e';
      for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (S.wall[y * TW + x]) g.fillRect(x * t, y * t, t + 0.5, t + 0.5);
      g.fillStyle = '#55f6ff';
      for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (S.wall[y * TW + x]) { if (y === 0 || !S.wall[(y - 1) * TW + x]) g.fillRect(x * t, y * t, t + 0.5, Math.max(1, t * 0.18)); }
      maze_ = c;
    }
    function tank(g, x, y, a, aim, r, col, ghost) {
      g.globalAlpha = ghost ? 0.25 : 1;
      const sp = KitAction.glow(col, 8), s = r * 2.6; g.drawImage(sp, x - s, y - s, s * 2, s * 2);
      g.save(); g.translate(x, y); g.rotate((a / 1024) * Math.PI * 2);
      g.fillStyle = '#0c0a24'; g.fillRect(-r * 1.05, -r * 1.05, r * 2.1, r * 0.55); g.fillRect(-r * 1.05, r * 0.5, r * 2.1, r * 0.55); // pásy
      g.fillStyle = col; g.fillRect(-r * 0.85, -r * 0.62, r * 1.7, r * 1.24);
      g.fillStyle = 'rgba(255,255,255,0.25)'; for (let i = -2; i <= 2; i++) { g.fillRect(i * r * 0.4 - r * 0.05, -r * 1.0, r * 0.1, r * 0.4); g.fillRect(i * r * 0.4 - r * 0.05, r * 0.6, r * 0.1, r * 0.4); }
      g.restore();
      g.save(); g.translate(x, y); g.rotate((aim / 1024) * Math.PI * 2);
      g.fillStyle = '#fff'; g.fillRect(0, -r * 0.16, r * 1.5, r * 0.32);
      g.beginPath(); g.arc(0, 0, r * 0.48, 0, Math.PI * 2); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(0, 0, r * 0.3, 0, Math.PI * 2); g.fill();
      g.restore(); g.globalAlpha = 1;
    }
    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, wall: S.wall.slice(), x: S.x.slice(), y: S.y.slice(), a: S.a.slice(), aim: S.aim.slice(), alive: S.alive.slice(), in: S.in.slice(), lastK: S.lastK.slice(), want: S.want.slice(), cool: S.cool.slice(), pts: S.pts.slice(), dieAt: S.dieAt.slice(), killer: S.killer.slice(), bx: S.bx.slice(), by: S.by.slice(), bvx: S.bvx.slice(), bvy: S.bvy.slice(), bl: S.bl.slice(), bo: S.bo.slice() }),
      render(prev, S, alpha, Tk, syncing) {
        const g = st.ctx, k = st.scale / U;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        const mk = `${S.round}|${st.cv.width}`;
        if (mk !== mazeKey) { mazeKey = mk; drawMaze(S); }
        g.drawImage(maze_, 0, 0);
        const lerp = (a, b) => a + (b - a) * alpha;
        // zaměřovač: dráha střely i s odrazy (jen můj tank, počítá se místně)
        const m0 = me();
        if (m0 >= 0 && S.alive[m0] && S.phase < 2) {
          const ang = aimLocal >= 0 ? aimLocal : S.aim[m0], cx = F.icos(ang), sy = F.isin(ang), off = TR + BR + U;
          let bx = S.x[m0] + Math.trunc((cx * off) / 4096), by = S.y[m0] + Math.trunc((sy * off) / 4096), vx = Math.trunc((cx * BSPEED) / 4096), vy = Math.trunc((sy * BSPEED) / 4096);
          g.fillStyle = cols[m0]; g.globalAlpha = aimLocal >= 0 ? 0.95 : 0.35;
          for (let i = 0; i < 70 && !wallAt(S, bx, by); i++) {
            const nx = bx + vx; if (wallAt(S, nx, by)) vx = -vx; else bx = nx;
            const ny = by + vy; if (wallAt(S, bx, ny)) vy = -vy; else by = ny;
            if (i % 2 === 0) { g.beginPath(); g.arc(bx * k, by * k, (1 - i / 90) * 1.3 * st.dpr * (aimLocal >= 0 ? 1.4 : 1), 0, Math.PI * 2); g.fill(); }
          }
          g.globalAlpha = 1;
        }
        // střely
        for (let b = 0; b < S.bl.length; b++) {
          if (S.bl[b] <= 0) continue;
          const same = prev.bl[b] > 0 && prev.bo[b] === S.bo[b] && Math.abs(prev.bx[b] - S.bx[b]) < BSPEED * 2;
          const x = (same ? lerp(prev.bx[b], S.bx[b]) : S.bx[b]) * k, y = (same ? lerp(prev.by[b], S.by[b]) : S.by[b]) * k, col = cols[S.bo[b]] || '#fff';
          const sp = KitAction.glow(col, 6), s = BR * k * 4; g.drawImage(sp, x - s, y - s, s * 2, s * 2);
          g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, BR * k, 0, Math.PI * 2); g.fill();
        }
        // tanky a výbuchy
        for (let p = 0; p < S.n; p++) {
          const x = lerp(prev.x[p], S.x[p]) * k, y = lerp(prev.y[p], S.y[p]) * k, r = TR * k;
          if (S.alive[p]) {
            tank(g, x, y, S.a[p], S.aim[p], r, cols[p], false);
            if (p === me() && S.phase < 2) { g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.5 * st.dpr; g.beginPath(); g.arc(x, y, r * 1.8, 0, Math.PI * 2); g.stroke(); }
          } else if (S.in[p] && S.dieAt[p] >= 0) {
            const f = Math.min(1, (Tk - S.dieAt[p]) / 18);
            if (f < 1) { const sp = KitAction.glow('#ffd166', 10), s = r * (1.5 + f * 3); g.globalAlpha = 1 - f; g.drawImage(sp, x - s, y - s, s * 2, s * 2); g.globalAlpha = 1; }
            tank(g, x, y, S.a[p], S.aim[p], r, '#555a7a', true);
          }
        }
        // zvuky a vibrace (jen pro efekt, nemění hru)
        if (S.shots > lastShots) { if (S.shots - lastShots < 4) api.sound('place'); lastShots = S.shots; } else if (S.shots < lastShots) lastShots = S.shots;
        const dk = S.alive.join();
        if (dk !== lastDead) { if (lastDead && dk.split(',').filter(v => v === '1').length < lastDead.split(',').filter(v => v === '1').length) api.sound('error'); lastDead = dk; }
        const m = me();
        if (m >= 0 && !S.alive[m] && S.in[m] && S.phase === 1 && !buzzed) { buzzed = true; KitTouch.buzz([60, 30, 90]); }
        if (m >= 0 && S.alive[m]) buzzed = false;
        // nápisy
        if (S.over >= 0) st.say(`<b>${L('Konec', 'Game over')}</b>`);
        else if (S.phase === 0) st.say(`<b>${Math.ceil((COUNT - S.t0) / 30)}</b><span>${L(`Kolo ${S.round + 1}`, `Round ${S.round + 1}`)}${m >= 0 ? ` · ${L('ty jsi', 'you are')} <i style="color:${cols[m]}">■</i>` : ''}</span>`);
        else if (S.phase === 2) st.say(S.winner >= 0 ? `<b>${KitLive.esc(net.players[S.winner].nick)}</b><span>${L('bere bod!', 'scores!')}</span>` : `<b>${L('Nikdo', 'Nobody')}</b><span>${L('kolo bez vítěze', 'no winner')}</span>`, S.winner >= 0 ? cols[S.winner] : '');
        else if (m >= 0 && !S.alive[m] && S.in[m]) st.say(`<span>${S.killer[m] === m ? L('Vlastní odraz! Fandi ostatním.', 'Your own bounce! Cheer the others.') : L('Zásah! Fandi ostatním.', 'Hit! Cheer the others.')}</span>`);
        else st.say('');
        const hk = S.pts.join() + S.alive.join();
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, S.pts[i]])), { off: id => !S.alive[net.players.findIndex(p => p.id === id)] });
          if (S.phase === 2 && S.winner === m && m >= 0) api.sound('win');
        }
      },
      onEnd(S) {
        const m = game.me, mine = m >= 0 ? S.pts[m] : 0, best = Math.max(...S.pts);
        api.solved({ score: mine, title: mine && mine === best ? L('Velitel bludiště!', 'Maze commander!') : L('Konec souboje', 'Battle over') });
      },
    });
    // ovládání: dvě plovoucí páčky (podložky pod bludištěm, nebo půlky bludiště).
    // Levá jízda; pravá míří (zaměřovač ukazuje dráhu i s odrazy) a po puštění vystřelí.
    const inp = { ...NEUTRAL };
    const push = () => game.setInput({ ...inp });
    const half = e => { const r = st.wrap.getBoundingClientRect(); return e.clientX - r.left < r.width / 2; };
    const drive = v => { inp.ma = v.a; inp.mm = v.m; push(); };
    const aimTo = v => { if (!v.m) return; inp.aa = v.a; aimLocal = (v.a * 4) & 1023; push(); };
    const fire = ok => { aimLocal = -1; if (!ok) return; const S = game.state; inp.k = (Math.max(inp.k, game.me >= 0 ? S.lastK[game.me] : 0) + 1) % 10000; push(); api.sound('place'); };
    const [padL, padR] = st.foot.querySelectorAll('.tk-pad');
    KitTouch.stick(padL, { radius: 46, onChange: drive });
    KitTouch.stick(padR, { radius: 46, fine: true, onChange: aimTo, onUp: fire });
    KitTouch.stick(st.wrap, { radius: 46, zone: e => half(e), onChange: drive });
    KitTouch.stick(st.wrap, { radius: 46, zone: e => !half(e), fine: true, onChange: aimTo, onUp: fire });
    for (const s of [...padR.querySelectorAll('.kt-stick'), ...[...st.wrap.querySelectorAll('.kt-stick')].slice(1)]) s.classList.add('tk-aim');
    // klávesnice: WASD jízda, šipky míření a palba
    const keys = new Set();
    const onKey = e => {
      if (e.key === ' ' || e.key === 'Enter') { if (e.type === 'keydown' && !e.repeat) fire(true); e.preventDefault(); return; }
      const k = { w: 'u', a: 'l', s: 'd', d: 'r', ArrowUp: 'U', ArrowLeft: 'L', ArrowDown: 'D', ArrowRight: 'R' }[e.key]; if (!k) return;
      if (e.type === 'keydown') keys.add(k); else keys.delete(k);
      const mx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), my = (keys.has('d') ? 1 : 0) - (keys.has('u') ? 1 : 0);
      const ax = (keys.has('R') ? 1 : 0) - (keys.has('L') ? 1 : 0), ay = (keys.has('D') ? 1 : 0) - (keys.has('U') ? 1 : 0);
      inp.mm = mx || my ? 3 : 0; if (mx || my) inp.ma = Math.round(KitTouch.angle(mx, my) / 16) & 63;
      if (ax || ay) inp.aa = Math.round(KitTouch.angle(ax, ay) / 4) & 255;
      push(); e.preventDefault();
    };
    addEventListener('keydown', onKey); addEventListener('keyup', onKey);
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); KitTouch.destroy(); removeEventListener('keydown', onKey); removeEventListener('keyup', onKey); },
      _game: game,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="tk-art" viewBox="0 0 120 120"><rect width="120" height="120" rx="14" fill="#0e0b2a"/><path d="M8 8H112V112H8ZM40 8V50M8 76H50V112M80 30V90H112M60 40H80" stroke="#55f6ff" stroke-width="5" fill="none" stroke-linecap="square"/><g transform="translate(26 30)"><rect x="-9" y="-8" width="18" height="16" fill="#ff4fd8"/><rect x="0" y="-2" width="14" height="4" fill="#fff"/></g><g transform="translate(95 102) rotate(200)"><rect x="-9" y="-8" width="18" height="16" fill="#ffd166"/><rect x="0" y="-2" width="14" height="4" fill="#fff"/></g><circle cx="58" cy="64" r="3" fill="#fff"/><path d="M38 32L58 64L68 52" stroke="#ff4fd8" stroke-dasharray="3 4" fill="none"/></svg>`;
  }
  const _hash = S => ({ pts: Array.from(S.pts), round: S.round, over: S.over, x: Array.from(S.x), y: Array.from(S.y), alive: Array.from(S.alive), b: Array.from(S.bx).concat(Array.from(S.by), Array.from(S.bl)) });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _maze: maze, _dims: { TW, TH }, _inputs: r => `${Math.floor(r() * 64)}.${Math.floor(r() * 4)}.${Math.floor(r() * 256)}.${Math.floor(r() * 10000)}` };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'souboj', title: 'TANKOVÝ SOUBOJ', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Tanky v bludišti, střely se odrážejí od zdí. Poslední tank bere bod, do 5 bodů. 2–4 hráči, jen online.', 'Tanks in a maze, shots bounce off the walls. Last tank standing scores, first to 5. 2–4 players, online only.'),
  diffs: Souboj.DIFFS, generate: Souboj.generate, create: Souboj.create, art: Souboj.art,
  online: { kind: 'live', min: 2, max: 4, fast: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Tankový souboj se hraje jen online, ve 2 až 4 hráčích. Mobil drž oběma rukama.</p>
    <ul><li><b>Levý palec</b> na levé podložce pod bludištěm (nebo v levé půlce bludiště): páčka na jízdu.</li>
    <li><b>Pravý palec</b> na pravé podložce: kam táhneš, tam míří věž a tečky ukazují dráhu střely i s odrazy. <b>Pustíš = výstřel.</b></li>
    <li>Střely se odrážejí od zdí, pozor, můžou se vrátit i na tebe. Naráz máš ve hře nejvýš 3.</li>
    <li>Koho střela trefí, v kole končí. Poslední tank bere bod, každé kolo je nové bludiště. Vyhrává, kdo má první 5 bodů.</li></ul>`,
    `<p>Tank battle is online only, for 2 to 4 players. Hold the phone with both hands.</p>
    <ul><li><b>Left thumb</b> on the left pad below the maze (or the maze's left half): a stick to drive.</li>
    <li><b>Right thumb</b> on the right pad: drag to aim the turret; dots show the shot's path with bounces. <b>Let go to fire.</b></li>
    <li>Shots bounce off walls, and they can come back at you. You have at most 3 in play.</li>
    <li>A hit tank is out for the round. The last tank scores a point, each round has a new maze. First to 5 wins.</li></ul>`),
});
