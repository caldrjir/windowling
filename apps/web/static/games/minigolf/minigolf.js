'use strict';
// ── MINIGOLF · Windowling, jen online ───────────────────────────────────────
// 2–6 hráčů hraje stejnou jamku najednou. Potáhni prstem kamkoli a pusť: míček letí
// opačným směrem. Míčky do sebe narážejí, takže soupeře jde odstrčit do vody. Devět
// jamek s větrníky, kopci, vodou, pískem, teleportem a pohyblivou závorou.
// Simulace KitAction: jen celá čísla, jednotka = 1/256 bodu, hřiště 180 × 300 bodů.
const Minigolf = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256, WW = 180, WH = 300;
  const BALL = 4 * U, CUP = 6 * U, SUB = 4, MAXV = 3200, PW = 30, FR = 248, DEC = 7, FR_SAND = 214, DEC_SAND = 40;
  const STOP = 22, E_WALL = 184, E_SOFT = 130, MAXS = 7, INTRO = 60, SUMMARY = 165, HOLE_T = 60 * 30, LAST_T = 15 * 30;
  const GHOST = 30, SINK = 30, BUFFER = 15, FORCE_REST = 210;

  // ── Jamky (v bodech). green: mnohoúhelník hřiště; blocks: [x, y, w, h] překážky;
  // water / sand: [x, y, w, h]; slopes: [x, y, w, h, gx, gy] (zrychlení v jednotkách za tik);
  // bumpers: [x, y, r]; mills: [x, y, délka, rychlost]; gates: [y, x0, x1, perioda];
  // tp: [ax, ay, bx, by] jednosměrný teleport z A do B.
  const HOLES = [
    { name: L('Rozcvička', 'Warm-up'), par: 2, tee: [90, 255], cup: [90, 55],
      green: [[45, 20], [135, 20], [135, 285], [45, 285]], bumpers: [[66, 150, 7], [114, 150, 7], [90, 112, 7]] },
    { name: L('Zatáčka', 'Dogleg'), par: 3, tee: [55, 262], cup: [135, 52],
      green: [[20, 20], [160, 20], [160, 105], [90, 105], [90, 285], [20, 285]], sand: [[112, 74, 48, 31]], bumpers: [[38, 38, 6]] },
    { name: L('Větrník', 'Windmill'), par: 3, tee: [90, 258], cup: [90, 50],
      green: [[35, 20], [145, 20], [145, 285], [35, 285]], blocks: [[35, 144, 37, 12], [108, 144, 37, 12]],
      mills: [[90, 150, 25, 7]], bumpers: [[90, 150, 4]] },
    { name: L('Jezírko', 'Pond'), par: 3, tee: [90, 258], cup: [90, 52],
      green: [[20, 20], [160, 20], [160, 285], [20, 285]], water: [[44, 116, 92, 66]], sand: [[62, 76, 56, 14]] },
    { name: L('Kopec', 'The Hill'), par: 3, tee: [90, 258], cup: [90, 50],
      green: [[40, 20], [140, 20], [140, 285], [40, 285]], slopes: [[40, 112, 100, 70, 0, 26]], bumpers: [[68, 80, 6], [112, 80, 6]] },
    { name: L('Teleport', 'Teleport'), par: 2, tee: [90, 262], cup: [130, 50],
      green: [[25, 20], [155, 20], [155, 285], [25, 285]], blocks: [[25, 150, 130, 10]], tp: [[90, 205, 46, 112]], bumpers: [[62, 222, 6], [118, 222, 6]] },
    { name: L('Klikatice', 'Zigzag'), par: 4, tee: [90, 258], cup: [45, 45],
      green: [[20, 20], [160, 20], [160, 285], [20, 285]], blocks: [[20, 212, 105, 9], [55, 145, 105, 9], [20, 78, 105, 9]], bumpers: [[40, 180, 6], [140, 112, 6]] },
    { name: L('Pinball', 'Pinball'), par: 3, tee: [90, 262], cup: [90, 44],
      green: [[45, 20], [135, 20], [160, 45], [160, 285], [20, 285], [20, 45]],
      bumpers: [[55, 205, 8], [125, 205, 8], [90, 172, 8], [55, 138, 8], [125, 138, 8], [90, 108, 8]],
      blocks: [[20, 76, 45, 8], [115, 76, 45, 8]], gates: [[80, 77, 103, 70]] },
    { name: L('Velké finále', 'Grand Finale'), par: 4, tee: [90, 262], cup: [90, 48],
      green: [[20, 20], [160, 20], [160, 285], [20, 285]], water: [[20, 165, 55, 24], [105, 165, 55, 24]], sand: [[62, 208, 56, 16]],
      blocks: [[20, 125, 52, 10], [108, 125, 52, 10], [58, 34, 6, 42], [116, 34, 6, 42], [58, 34, 64, 6]],
      mills: [[90, 130, 24, -8]], bumpers: [[90, 130, 4]], slopes: [[64, 40, 52, 36, 0, -12]] },
  ];
  // Zkompilovat do jednotek: stěny jako úsečky (hrany hřiště i překážek).
  const rectPoly = ([x, y, w, h]) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  for (const H of HOLES) {
    H.blocks = H.blocks || []; H.water = H.water || []; H.sand = H.sand || []; H.slopes = H.slopes || [];
    H.bumpers = H.bumpers || []; H.mills = H.mills || []; H.gates = H.gates || []; H.tp = H.tp || [];
    const segs = [];
    const addPoly = p => p.forEach((a, i) => { const b = p[(i + 1) % p.length]; segs.push([a[0] * U, a[1] * U, b[0] * U, b[1] * U]); });
    addPoly(H.green); H.blocks.forEach(b => addPoly(rectPoly(b)));
    H.segs = segs.map(([ax, ay, bx, by]) => {
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, l = F.isqrt(l2);
      return { ax, ay, bx, by, dx, dy, l2, nx: Math.trunc((-dy * 4096) / l), ny: Math.trunc((dx * 4096) / l),
        x0: Math.min(ax, bx), x1: Math.max(ax, bx), y0: Math.min(ay, by), y1: Math.max(ay, by) };
    });
  }
  const inRect = (r, x, y) => x >= r[0] * U && x < (r[0] + r[2]) * U && y >= r[1] * U && y < (r[1] + r[3]) * U;
  // Body za jamku (Stableford): par = 2, birdie = 3, eagle = 4; jamka na jednu ránu = 5.
  const holePoints = (st, par) => (st === 1 ? 5 : Math.max(0, 2 + par - st));

  const DIFFS = [
    { id: 'nine', name: L('9 jamek', '9 holes'), note: L('celé hřiště', 'the full course') },
    { id: 'quick', name: L('Rychlovka', 'Quick round'), note: L('4 jamky', '4 holes') },
  ];
  const generate = (seed, diff) => ({ seed, diff });
  const NEUTRAL = { a: 0, p: 0, k: 0 };

  function course(seed, diff) {
    if (diff !== 'quick') return HOLES.map((_, i) => i);
    let s = seed | 0, r; const pool = HOLES.map((_, i) => i), out = [];
    for (let i = 0; i < 4; i++) { [s, r] = F.rnd(s); out.push(pool.splice(r % pool.length, 1)[0]); }
    return out.sort((a, b) => a - b);
  }

  // ── Simulace ──
  function makeSpec(diff) {
    function init(ctx) {
      const n = ctx.players.length, list = course(ctx.seed, diff), NH = list.length, I = () => new Int32Array(n);
      const S = { n, list, NH, hi: 0, phase: 0, t0: 0, deadline: 0, over: -1, first: -1,
        x: I(), y: I(), vx: I(), vy: I(), act: new Uint8Array(n).fill(1), st: I(), done: I(), holed: I(), rest: I(), still: I(), mv: I(),
        ghost: I(), sx: I(), sy: I(), rx: I(), ry: I(), shots: I(), bump: I(), sunk: I(), sinkX: I(), sinkY: I(), lastK: I(),
        wA: I(), wP: I(), wT: I(), doneT: I(), shotT: I(), card: new Int32Array(n * NH), hp: new Int32Array(n * NH), pts: I(), flash: new Int32Array(8) };
      loadHole(S, 0);
      return S;
    }
    function loadHole(S, t) {
      const H = HOLES[S.list[S.hi]];
      S.phase = 0; S.t0 = 0; S.first = -1; S.deadline = 0; S.flash.fill(-99);
      for (let i = 0; i < S.n; i++) {
        const x = (H.tee[0] + (i - (S.n - 1) / 2) * 12) * U, y = H.tee[1] * U;
        S.x[i] = S.sx[i] = S.rx[i] = Math.trunc(x); S.y[i] = S.sy[i] = S.ry[i] = y; S.vx[i] = S.vy[i] = 0;
        S.st[i] = 0; S.done[i] = S.act[i] ? 0 : 1; S.holed[i] = 0; S.rest[i] = 1; S.still[i] = 0; S.mv[i] = 0; S.ghost[i] = 0;
        S.shots[i] = 0; S.bump[i] = 0; S.sunk[i] = -1; S.wT[i] = 0; S.doneT[i] = t; S.shotT[i] = -99;
        if (!S.act[i]) S.card[i * S.NH + S.hi] = MAXS + 1;
      }
    }
    const onTable = (S, i) => S.act[i] && !S.done[i] && S.sunk[i] < 0;
    const solid = (S, i) => onTable(S, i) && S.shots[i] > 0 && S.ghost[i] === 0;
    function finish(S, i, t, holed) {
      const H = HOLES[S.list[S.hi]], k = i * S.NH + S.hi;
      S.done[i] = 1; S.doneT[i] = t; S.vx[i] = S.vy[i] = 0; S.wT[i] = 0;
      if (holed) {
        S.holed[i] = 1; S.card[k] = S.st[i];
        let p = holePoints(S.st[i], H.par);
        let playing = 0; for (let j = 0; j < S.n; j++) playing += S.act[j];
        if (S.first < 0) { S.first = i; if (playing > 1) p++; }
        S.hp[k] = p; S.pts[i] += p;
      } else { S.card[k] = Math.min(MAXS + 1, S.st[i] + (S.st[i] >= MAXS ? 1 : 2)); S.hp[k] = 0; }
    }
    function step(S, inp, t) {
      if (S.over >= 0) return;
      const H = HOLES[S.list[S.hi]];
      // vstupy: změna počítadla k = jeden úder (jinak se jen spotřebuje)
      for (let i = 0; i < S.n; i++) {
        const v = inp[i];
        if (v === null) { if (S.act[i]) { S.act[i] = 0; if (!S.done[i]) { S.st[i] = MAXS; finish(S, i, t, false); } } continue; }
        if (v.k !== S.lastK[i]) {
          S.lastK[i] = v.k;
          if (S.phase === 1 && !S.done[i] && v.p > 0) { S.wA[i] = v.a; S.wP[i] = v.p; S.wT[i] = BUFFER; }
        }
        if (S.wT[i] > 0) {
          if (S.rest[i] && S.sunk[i] < 0 && !S.done[i]) {
            const sp = S.wP[i] * PW;
            S.sx[i] = S.x[i]; S.sy[i] = S.y[i]; S.st[i]++; S.shots[i]++; S.bump[i] = 0; S.rest[i] = 0; S.still[i] = 0; S.mv[i] = 0; S.shotT[i] = t;
            S.vx[i] = Math.trunc((F.icos(S.wA[i]) * sp) / 4096); S.vy[i] = Math.trunc((F.isin(S.wA[i]) * sp) / 4096);
            S.wT[i] = 0;
          } else S.wT[i]--;
        }
      }
      if (S.phase === 0) { if (++S.t0 >= INTRO) { S.phase = 1; S.t0 = 0; S.deadline = t + HOLE_T; } return; }
      if (S.phase === 2) {
        if (++S.t0 < SUMMARY) return;
        S.hi++;
        if (S.hi >= S.NH) { S.over = t; return; }
        loadHole(S, t); return;
      }
      S.t0++;
      physics(S, H, t);
      // konec jamky
      let left = 0, playing = 0;
      for (let i = 0; i < S.n; i++) { if (S.act[i]) playing++; if (S.act[i] && !S.done[i]) left++; }
      if (playing > 1 && left === 1 && S.deadline > t + LAST_T) S.deadline = t + LAST_T;
      if (left && t >= S.deadline) { for (let i = 0; i < S.n; i++) if (S.act[i] && !S.done[i]) finish(S, i, t, false); left = 0; }
      if (!left) { S.phase = 2; S.t0 = 0; }
    }

    // Míček proti úsečce (kapsli o poloměru rad). vbx/vby = rychlost překážky. Vrací true při nárazu.
    function hitSeg(S, i, ax, ay, bx, by, dx, dy, l2, nx0, ny0, rad, vbx, vby, e) {
      const px = S.x[i], py = S.y[i];
      let num = (px - ax) * dx + (py - ay) * dy;
      num = num < 0 ? 0 : num > l2 ? l2 : num;
      const cx = ax + Math.trunc((dx * num) / l2), cy = ay + Math.trunc((dy * num) / l2);
      const ex = px - cx, ey = py - cy;
      if (Math.abs(ex) >= rad || Math.abs(ey) >= rad) return false;
      const d2 = ex * ex + ey * ey; if (d2 >= rad * rad) return false;
      const d = F.isqrt(d2);
      let nx, ny;
      if (d > 0) { nx = Math.trunc((ex * 4096) / d); ny = Math.trunc((ey * 4096) / d); } else { nx = nx0; ny = ny0; }
      const push = rad - d + 4;
      S.x[i] += Math.trunc((nx * push) / 4096); S.y[i] += Math.trunc((ny * push) / 4096);
      const vn = Math.trunc(((S.vx[i] - vbx) * nx + (S.vy[i] - vby) * ny) / 4096);
      if (vn >= 0) return false;
      const k = -vn < 120 ? 256 : 256 + e;
      S.vx[i] -= Math.trunc((nx * vn * k) / (4096 * 256)); S.vy[i] -= Math.trunc((ny * vn * k) / (4096 * 256));
      return -vn >= 120;
    }
    function hitCircle(S, i, cx, cy, rad, e) {
      const ex = S.x[i] - cx, ey = S.y[i] - cy;
      if (Math.abs(ex) >= rad || Math.abs(ey) >= rad) return false;
      const d2 = ex * ex + ey * ey; if (d2 >= rad * rad) return false;
      const d = F.isqrt(d2) || 1, nx = Math.trunc((ex * 4096) / d), ny = d2 ? Math.trunc((ey * 4096) / d) : 4096;
      S.x[i] += Math.trunc((nx * (rad - d + 4)) / 4096); S.y[i] += Math.trunc((ny * (rad - d + 4)) / 4096);
      const vn = Math.trunc((S.vx[i] * nx + S.vy[i] * ny) / 4096);
      if (vn >= 0) return false;
      const k = 256 + e;
      S.vx[i] -= Math.trunc((nx * vn * k) / (4096 * 256)); S.vy[i] -= Math.trunc((ny * vn * k) / (4096 * 256));
      return true;
    }
    function millBlade(m, j, t) { const a = (t * m[3] + j * 256) & 1023, l = m[2] * U; return [m[0] * U + Math.trunc((F.icos(a) * l) / 4096), m[1] * U + Math.trunc((F.isin(a) * l) / 4096)]; }
    function gateAt(g, t) { const P = g[3], ph = t % (2 * P), f = ph < P ? ph : 2 * P - ph, span = (g[2] - g[1]) * U; return [g[1] * U + Math.trunc((span * f) / P), ph < P ? Math.trunc(span / P) : -Math.trunc(span / P)]; }

    // Kolize jednoho míčku se vším pevným na hřišti; true = míček dostal ránu.
    function collide(S, H, i, t) {
      let hit = false;
      for (const s of H.segs) {
        if (S.x[i] < s.x0 - BALL || S.x[i] > s.x1 + BALL || S.y[i] < s.y0 - BALL || S.y[i] > s.y1 + BALL) continue;
        if (hitSeg(S, i, s.ax, s.ay, s.bx, s.by, s.dx, s.dy, s.l2, s.nx, s.ny, BALL, 0, 0, E_WALL)) hit = true;
      }
      for (let b = 0; b < H.bumpers.length; b++) {
        const q = H.bumpers[b], big = q[2] >= 6;
        if (hitCircle(S, i, q[0] * U, q[1] * U, BALL + q[2] * U, big ? 330 : E_SOFT)) { hit = true; if (big) S.flash[b] = t; }
      }
      for (const m of H.mills) {
        const cx = m[0] * U, cy = m[1] * U, wr = Math.trunc((m[3] * 6434) / 1024); // úhlová rychlost × 1024
        for (let j = 0; j < 4; j++) {
          const [bx, by] = millBlade(m, j, t), dx = bx - cx, dy = by - cy, l2 = dx * dx + dy * dy;
          // rychlost lopatky v místě míčku (kolmo na rameno)
          const rx = S.x[i] - cx, ry = S.y[i] - cy;
          if (hitSeg(S, i, cx, cy, bx, by, dx, dy, l2, 4096, 0, BALL + 2 * U, -Math.trunc((ry * wr) / 1024), Math.trunc((rx * wr) / 1024), E_SOFT)) hit = true;
        }
      }
      for (const g of H.gates) {
        const [c, v] = gateAt(g, t), hw = 12 * U, y = g[0] * U;
        if (hitSeg(S, i, c - hw, y, c + hw, y, 2 * hw, 0, 4 * hw * hw, 0, 4096, BALL + 3 * U, v, 0, E_WALL)) hit = true;
      }
      return hit;
    }
    function speed(S, i) { return F.isqrt(S.vx[i] * S.vx[i] + S.vy[i] * S.vy[i]); }

    function physics(S, H, t) {
      const n = S.n;
      // potopené míčky se vrací, duchové (po startu a návratu) pomalu tuhnou
      for (let i = 0; i < n; i++) {
        if (S.ghost[i] > 0) S.ghost[i]--;
        if (S.sunk[i] >= 0 && t - S.sunk[i] >= SINK && !S.done[i]) {
          S.sunk[i] = -1; S.ghost[i] = GHOST; S.rest[i] = 1; S.vx[i] = S.vy[i] = 0;
          if (S.st[i] >= MAXS) finish(S, i, t, false);
        }
      }
      // síly: svah, tření
      for (let i = 0; i < n; i++) {
        if (!onTable(S, i) || S.rest[i]) continue;
        for (const s of H.slopes) if (inRect(s, S.x[i], S.y[i])) { S.vx[i] += s[4]; S.vy[i] += s[5]; }
        let sand = false; for (const r of H.sand) if (inRect(r, S.x[i], S.y[i])) sand = true;
        const fr = sand ? FR_SAND : FR, dec = sand ? DEC_SAND : DEC;
        S.vx[i] = Math.trunc((S.vx[i] * fr) / 256); S.vy[i] = Math.trunc((S.vy[i] * fr) / 256);
        const sp = speed(S, i);
        if (sp > dec) { S.vx[i] -= Math.trunc((S.vx[i] * dec) / sp); S.vy[i] -= Math.trunc((S.vy[i] * dec) / sp); } else S.vx[i] = S.vy[i] = 0;
        if (sp > MAXV) { S.vx[i] = Math.trunc((S.vx[i] * MAXV) / sp); S.vy[i] = Math.trunc((S.vy[i] * MAXV) / sp); }
      }
      // pohyb po malých krocích (bez tunelování), srážky se stěnami a mezi míčky
      for (let sub = 0; sub < SUB; sub++) {
        for (let i = 0; i < n; i++) {
          if (!onTable(S, i)) continue;
          if (!S.rest[i]) { S.x[i] += Math.trunc(S.vx[i] / SUB); S.y[i] += Math.trunc(S.vy[i] / SUB); }
          if (collide(S, H, i, t) && S.rest[i]) { S.rest[i] = 0; S.still[i] = 0; S.mv[i] = 0; S.bump[i] = 1; }
        }
        for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
          if (!solid(S, i) || !solid(S, j)) continue;
          const dx = S.x[j] - S.x[i], dy = S.y[j] - S.y[i], min = 2 * BALL;
          if (Math.abs(dx) >= min || Math.abs(dy) >= min) continue;
          const d2 = dx * dx + dy * dy; if (d2 >= min * min) continue;
          const d = F.isqrt(d2) || 1, nx = d2 ? Math.trunc((dx * 4096) / d) : 4096, ny = d2 ? Math.trunc((dy * 4096) / d) : 0;
          const push = Math.trunc((min - d) / 2) + 2;
          S.x[i] -= Math.trunc((nx * push) / 4096); S.y[i] -= Math.trunc((ny * push) / 4096);
          S.x[j] += Math.trunc((nx * push) / 4096); S.y[j] += Math.trunc((ny * push) / 4096);
          const rv = Math.trunc(((S.vx[i] - S.vx[j]) * nx + (S.vy[i] - S.vy[j]) * ny) / 4096);
          if (rv <= 0) continue;
          // kdo do koho narazil: pomalejší (nebo stojící) míček dostal ránu od soupeře
          const si = Math.abs(S.vx[i]) + Math.abs(S.vy[i]), sj = Math.abs(S.vx[j]) + Math.abs(S.vy[j]);
          S.bump[si < sj ? i : j] = 1;
          const imp = Math.trunc((rv * 236) / 256); // skoro pružná srážka stejných koulí
          S.vx[i] -= Math.trunc((nx * imp) / 4096); S.vy[i] -= Math.trunc((ny * imp) / 4096);
          S.vx[j] += Math.trunc((nx * imp) / 4096); S.vy[j] += Math.trunc((ny * imp) / 4096);
          for (const k of [i, j]) if (S.rest[k]) { S.rest[k] = 0; S.still[k] = 0; S.mv[k] = 0; }
        }
      }
      // voda, teleport, jamka, klid
      const cx = H.cup[0] * U, cy = H.cup[1] * U;
      for (let i = 0; i < n; i++) {
        if (!onTable(S, i)) continue;
        let wet = false; for (const r of H.water) if (inRect(r, S.x[i], S.y[i])) wet = true;
        if (wet) {
          // vlastní chyba = +1 rána a zpět na místo úderu; strčil-li tě soupeř, bez trestu na poslední klidné místo
          S.sunk[i] = t; S.sinkX[i] = S.x[i]; S.sinkY[i] = S.y[i];
          if (S.bump[i]) { S.x[i] = S.rx[i]; S.y[i] = S.ry[i]; } else { S.x[i] = S.sx[i]; S.y[i] = S.sy[i]; S.st[i]++; }
          S.vx[i] = S.vy[i] = 0; S.bump[i] = 0; S.wT[i] = 0;
          continue;
        }
        for (const p of H.tp) {
          const ex = S.x[i] - p[0] * U, ey = S.y[i] - p[1] * U;
          if (ex * ex + ey * ey < 6 * U * 6 * U) { S.x[i] = p[2] * U + ex; S.y[i] = p[3] * U + ey; S.ghost[i] = Math.max(S.ghost[i], 8); }
        }
        const sp = speed(S, i), ex = cx - S.x[i], ey = cy - S.y[i], d2 = ex * ex + ey * ey;
        if (d2 < CUP * CUP) {
          const d = F.isqrt(d2);
          if ((d < CUP - 2 * U && sp < 900) || sp < STOP * 3) { finish(S, i, t, true); continue; }
          if (!S.rest[i]) { S.vx[i] += Math.trunc(ex / 7); S.vy[i] += Math.trunc(ey / 7); }
        }
        if (S.rest[i]) continue;
        S.mv[i]++;
        if (sp < STOP) S.still[i]++; else S.still[i] = 0;
        if (S.still[i] >= 5 || S.mv[i] > FORCE_REST) {
          S.rest[i] = 1; S.vx[i] = S.vy[i] = 0; S.still[i] = 0; S.rx[i] = S.x[i]; S.ry[i] = S.y[i];
          if (S.st[i] >= MAXS) finish(S, i, t, false);
        }
      }
    }
    const endTick = S => (S.over >= 0 ? S.over : null);
    return {
      init, step, endTick, neutral: NEUTRAL, hitSeg, hitCircle, millBlade, gateAt,
      encode: v => `${v.a}.${v.p}.${v.k}`,
      decode: s => { const m = /^(\d{1,4})\.(\d{1,3})\.(\d{1,4})$/.exec(s); if (!m || +m[1] > 1023 || +m[2] > 100) return undefined; return { a: +m[1], p: +m[2], k: +m[3] }; },
    };
  }

  // ── Kreslení ──
  const TAU = Math.PI * 2;
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function polyPath(g, p, s) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x * s, y * s) : g.moveTo(x * s, y * s))); g.closePath(); }
  // Statická vrstva jamky: kreslí se jednou na velikost plátna.
  function paintHole(c, H, s) {
    const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
    // noční zahrada
    const bg = g.createRadialGradient(c.width / 2, c.height * 0.45, 10, c.width / 2, c.height / 2, c.height * 0.75);
    bg.addColorStop(0, '#0f2a1d'); bg.addColorStop(1, '#050d09'); g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height);
    let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = 'rgba(120,255,170,0.05)'; for (let k = 0; k < 90; k++) { g.beginPath(); g.arc(r() * c.width, r() * c.height, (1 + r() * 2) * s * 0.5, 0, TAU); g.fill(); }
    // stín hřiště
    g.save(); g.translate(0, 5 * s); polyPath(g, H.green, s); g.fillStyle = 'rgba(0,0,0,.45)'; g.fill(); g.restore();
    // trávník s pruhy po sekačce
    polyPath(g, H.green, s); g.save(); g.clip();
    const fg = g.createLinearGradient(0, 0, 0, WH * s); fg.addColorStop(0, '#2fae5f'); fg.addColorStop(1, '#1f8a49'); g.fillStyle = fg; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = 'rgba(255,255,255,.045)'; for (let y = 0; y < WH; y += 24) g.fillRect(0, y * s, c.width, 12 * s);
    g.fillStyle = 'rgba(0,40,10,.10)'; for (let k = 0; k < 260; k++) g.fillRect(r() * c.width, r() * c.height, 1.2 * s * 0.5, 2.4 * s * 0.5);
    // písek
    for (const q of H.sand) {
      rr(g, q[0] * s, q[1] * s, q[2] * s, q[3] * s, 6 * s); const sg = g.createLinearGradient(0, q[1] * s, 0, (q[1] + q[3]) * s);
      sg.addColorStop(0, '#f2dca0'); sg.addColorStop(1, '#d9bd78'); g.fillStyle = sg; g.fill();
      g.fillStyle = 'rgba(120,85,30,.25)'; for (let k = 0; k < q[2] * q[3] / 18; k++) g.fillRect((q[0] + 2 + r() * (q[2] - 4)) * s, (q[1] + 2 + r() * (q[3] - 4)) * s, s * 0.7, s * 0.7);
    }
    // svahy: tmavší pás a šipky z kopce
    for (const q of H.slopes) {
      const down = q[5] > 0 || q[4] > 0;
      const lg = g.createLinearGradient(0, q[1] * s, 0, (q[1] + q[3]) * s);
      lg.addColorStop(0, down ? 'rgba(255,255,255,.12)' : 'rgba(0,0,0,.16)'); lg.addColorStop(1, down ? 'rgba(0,0,0,.16)' : 'rgba(255,255,255,.12)');
      g.fillStyle = lg; g.fillRect(q[0] * s, q[1] * s, q[2] * s, q[3] * s);
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = 2 * s; g.lineCap = 'round'; g.lineJoin = 'round';
      const dir = Math.sign(q[5] || q[4]);
      for (let yy = q[1] + 12; yy < q[1] + q[3] - 4; yy += 16) for (let xx = q[0] + 16; xx < q[0] + q[2] - 6; xx += 22) {
        g.beginPath(); g.moveTo((xx - 5) * s, (yy - 3 * dir) * s); g.lineTo(xx * s, (yy + 2 * dir) * s); g.lineTo((xx + 5) * s, (yy - 3 * dir) * s); g.stroke();
      }
    }
    // voda
    for (const q of H.water) {
      rr(g, q[0] * s, q[1] * s, q[2] * s, q[3] * s, 5 * s); const wg = g.createLinearGradient(0, q[1] * s, 0, (q[1] + q[3]) * s);
      wg.addColorStop(0, '#2a8cf0'); wg.addColorStop(1, '#0d4fa8'); g.fillStyle = wg; g.fill();
      g.strokeStyle = 'rgba(160,220,255,.9)'; g.lineWidth = 1.5 * s; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1.2 * s;
      for (let yy = q[1] + 8; yy < q[1] + q[3] - 4; yy += 10) { g.beginPath(); for (let xx = q[0] + 6; xx < q[0] + q[2] - 6; xx += 2) { const wy = yy + Math.sin(xx * 0.35 + yy) * 1.4; xx === q[0] + 6 ? g.moveTo(xx * s, wy * s) : g.lineTo(xx * s, wy * s); } g.stroke(); }
    }
    // odpaliště
    const [tx, ty] = H.tee; rr(g, (tx - 42) * s, (ty - 9) * s, 84 * s, 18 * s, 6 * s); g.fillStyle = 'rgba(0,60,25,.35)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 1 * s; g.setLineDash([3 * s, 3 * s]); g.stroke(); g.setLineDash([]);
    // teleporty (statický podklad)
    for (const p of H.tp) {
      for (const [x, y, col] of [[p[0], p[1], '#b48cff'], [p[2], p[3], '#55f6ff']]) {
        const tg = g.createRadialGradient(x * s, y * s, 0, x * s, y * s, 11 * s); tg.addColorStop(0, col + 'aa'); tg.addColorStop(1, col + '00');
        g.fillStyle = tg; g.beginPath(); g.arc(x * s, y * s, 11 * s, 0, TAU); g.fill();
        g.fillStyle = '#120a2a'; g.beginPath(); g.arc(x * s, y * s, 6.5 * s, 0, TAU); g.fill();
        g.strokeStyle = col; g.lineWidth = 1.5 * s; g.stroke();
      }
    }
    // jamka
    const [cx, cy] = H.cup;
    const cg = g.createRadialGradient(cx * s, cy * s, 0, cx * s, cy * s, 9 * s); cg.addColorStop(0, 'rgba(0,0,0,.25)'); cg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = cg; g.beginPath(); g.arc(cx * s, cy * s, 9 * s, 0, TAU); g.fill();
    g.fillStyle = '#f4f6ff'; g.beginPath(); g.arc(cx * s, cy * s, 6 * s, 0, TAU); g.fill();
    g.fillStyle = '#06110b'; g.beginPath(); g.arc(cx * s, (cy + 0.6) * s, 5.2 * s, 0, TAU); g.fill();
    g.restore();
    // mantinely hřiště
    g.lineJoin = 'round'; g.lineCap = 'round';
    polyPath(g, H.green, s); g.strokeStyle = '#3b2412'; g.lineWidth = 7 * s; g.stroke();
    polyPath(g, H.green, s); g.strokeStyle = '#c98a4b'; g.lineWidth = 4.5 * s; g.stroke();
    polyPath(g, H.green, s); g.strokeStyle = 'rgba(255,225,170,.55)'; g.lineWidth = 1.3 * s; g.stroke();
    // překážky
    for (const b of H.blocks) {
      g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, b[0] * s, (b[1] + 2.5) * s, b[2] * s, b[3] * s, 2.5 * s); g.fill();
      const bg2 = g.createLinearGradient(0, b[1] * s, 0, (b[1] + b[3]) * s); bg2.addColorStop(0, '#d89a5a'); bg2.addColorStop(1, '#9a6230');
      rr(g, b[0] * s, b[1] * s, b[2] * s, b[3] * s, 2.5 * s); g.fillStyle = bg2; g.fill(); g.strokeStyle = '#3b2412'; g.lineWidth = 1.2 * s; g.stroke();
      g.strokeStyle = 'rgba(255,230,180,.45)'; g.lineWidth = 1 * s; g.beginPath(); g.moveTo((b[0] + 2) * s, (b[1] + 1.3) * s); g.lineTo((b[0] + b[2] - 2) * s, (b[1] + 1.3) * s); g.stroke();
    }
    // koleje závor
    for (const q of H.gates) { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo((q[1] - 12) * s, q[0] * s); g.lineTo((q[2] + 12) * s, q[0] * s); g.stroke(); }
    // stín větrníku
    for (const m of H.mills) { g.fillStyle = 'rgba(0,0,0,.12)'; g.beginPath(); g.arc(m[0] * s, (m[1] + 3) * s, (m[2] + 3) * s, 0, TAU); g.fill(); }
  }
  // Míček jako hotový obrázek (barva + lesk), bez přechodů v každém snímku.
  const ballSprites = new Map();
  function ballSprite(col, px) {
    const k = col + px; if (ballSprites.has(k)) return ballSprites.get(k);
    const c = document.createElement('canvas'), sz = Math.ceil(px * 2 + 4); c.width = c.height = sz;
    const g = c.getContext('2d'), m = sz / 2, gr = g.createRadialGradient(m - px * 0.35, m - px * 0.4, px * 0.1, m, m, px);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.3, '#ffffff'); gr.addColorStop(0.55, col); gr.addColorStop(1, shade(col));
    g.fillStyle = gr; g.beginPath(); g.arc(m, m, px, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, px * 0.12); g.stroke();
    ballSprites.set(k, c); return c;
  }
  function shade(hex) { const v = parseInt(hex.slice(1), 16); const f = x => Math.round(x * 0.45).toString(16).padStart(2, '0'); return `#${f(v >> 16)}${f((v >> 8) & 255)}${f(v & 255)}`; }

  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const spec = makeSpec(P.diff);
    const st = KitAction.stage(el, WW, WH, { reserve: 205 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.hud.innerHTML = '<div class="mg-bar"></div><div class="mg-score"></div>';
    const bar = st.hud.querySelector('.mg-bar'), scoreEl = st.hud.querySelector('.mg-score');
    st.foot.innerHTML = `<p class="mg-tip">${L('Potáhni prstem kamkoli a pusť: míček letí opačným směrem. Čím delší tah, tím silnější rána.', 'Drag anywhere and let go: the ball goes the opposite way. A longer pull is a harder shot.')}</p>`;
    const layer = document.createElement('canvas'); let layerKey = '';
    const trails = net.players.map(() => []);
    let aim = null, k = 0, hudKey = '', scoreKey = '', lastMsgKey = '', fx = { sunk: [], sunkT: [], done: [], shot: [] };
    fx.sunk = new Array(net.players.length).fill(-1); fx.done = new Array(net.players.length).fill(0); fx.shot = new Array(net.players.length).fill(0);

    const game = KitAction.run({
      net, ...spec,
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, s = st.scale, su = s / U, me = game ? game.me : -1, H = HOLES[S.list[S.hi]];
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        const lk = `${S.list[S.hi]}|${st.cv.width}`;
        if (lk !== layerKey) { layerKey = lk; layer.width = st.cv.width; layer.height = st.cv.height; paintHole(layer, H, s); trails.forEach(a => (a.length = 0)); }
        g.drawImage(layer, 0, 0);
        // nárazníky (záblesk po zásahu)
        H.bumpers.forEach((q, b) => {
          const big = q[2] >= 6, f = big ? Math.max(0, 1 - (T - S.flash[b]) / 10) : 0, R = q[2] * s * (1 + f * 0.12);
          if (big) { const gl = KitAction.glow('#ffffff', q[2] * s * 0.6); const gs = R * (2.2 + f); g.globalAlpha = 0.15 + f * 0.75; g.drawImage(gl, q[0] * s - gs, q[1] * s - gs, gs * 2, gs * 2); g.globalAlpha = 1; }
          g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(q[0] * s, (q[1] + 2) * s, R, 0, TAU); g.fill();
          g.fillStyle = big ? (f > 0.3 ? '#ffffff' : '#e8ecff') : '#f0c58a'; g.beginPath(); g.arc(q[0] * s, q[1] * s, R, 0, TAU); g.fill();
          g.fillStyle = big ? (f > 0.3 ? '#ffd166' : '#ff4f6d') : '#3b2412'; g.beginPath(); g.arc(q[0] * s, q[1] * s, R * (big ? 0.55 : 0.45), 0, TAU); g.fill();
        });
        // teleport: točící se oblouky
        for (const p of H.tp) for (const [x, y, col, dir] of [[p[0], p[1], '#d3bcff', 1], [p[2], p[3], '#b6fbff', -1]]) {
          g.strokeStyle = col; g.lineWidth = 1.6 * st.dpr; g.lineCap = 'round';
          for (let j = 0; j < 3; j++) { const a = dir * T * 0.12 + (j * TAU) / 3; g.beginPath(); g.arc(x * s, y * s, 4.2 * s, a, a + 1.2); g.stroke(); }
        }
        // větrníky
        for (const m of H.mills) {
          g.lineCap = 'round';
          for (let j = 0; j < 4; j++) {
            const [bx, by] = spec.millBlade(m, j, T);
            g.strokeStyle = '#3b2412'; g.lineWidth = 5.5 * s; g.beginPath(); g.moveTo(m[0] * s, m[1] * s); g.lineTo(bx * su, by * su); g.stroke();
            g.strokeStyle = j % 2 ? '#f4f6ff' : '#ff5f7e'; g.lineWidth = 3.6 * s; g.beginPath(); g.moveTo(m[0] * s, m[1] * s); g.lineTo(bx * su, by * su); g.stroke();
          }
          g.fillStyle = '#ffd166'; g.beginPath(); g.arc(m[0] * s, m[1] * s, 4.4 * s, 0, TAU); g.fill(); g.strokeStyle = '#3b2412'; g.lineWidth = 1.2 * s; g.stroke();
        }
        // závory
        for (const q of H.gates) {
          const [c] = spec.gateAt(q, T), x = c * su, y = q[0] * s;
          g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, x - 15 * s, y - 3 * s + 2 * s, 30 * s, 6 * s, 3 * s); g.fill();
          const gg = g.createLinearGradient(x - 15 * s, 0, x + 15 * s, 0); gg.addColorStop(0, '#ffd166'); gg.addColorStop(1, '#ff7a3d');
          rr(g, x - 15 * s, y - 3 * s, 30 * s, 6 * s, 3 * s); g.fillStyle = gg; g.fill(); g.strokeStyle = '#3b2412'; g.lineWidth = 1 * s; g.stroke();
          g.fillStyle = '#3b2412'; for (let j = -2; j <= 2; j++) g.fillRect(x + j * 5 * s - 1 * s, y - 2.5 * s, 2 * s, 5 * s);
        }
        // vlajka (vlaje, dokud jamka není prázdná)
        {
          const [cx, cy] = H.cup, wv = Math.sin(T * 0.18) * 1.6;
          g.strokeStyle = '#e8ecff'; g.lineWidth = 1.3 * s; g.beginPath(); g.moveTo(cx * s, cy * s); g.lineTo(cx * s, (cy - 26) * s); g.stroke();
          g.fillStyle = '#ff4f6d'; g.beginPath(); g.moveTo(cx * s, (cy - 26) * s); g.quadraticCurveTo((cx + 7) * s, (cy - 24 + wv) * s, (cx + 14) * s, (cy - 21 + wv) * s); g.lineTo(cx * s, (cy - 16) * s); g.closePath(); g.fill();
        }
        // míčky
        const R = (BALL / U) * s;
        for (let i = 0; i < S.n; i++) {
          if (!S.act[i] && !S.holed[i]) continue;
          let x = prev.x[i] + (S.x[i] - prev.x[i]) * alpha, y = prev.y[i] + (S.y[i] - prev.y[i]) * alpha;
          if (Math.abs(S.x[i] - prev.x[i]) > 20 * U || Math.abs(S.y[i] - prev.y[i]) > 20 * U) { x = S.x[i]; y = S.y[i]; }
          x *= su; y *= su;
          // stopa
          const tr = trails[i];
          if (S.done[i] || S.sunk[i] >= 0 || S.rest[i]) { if (tr.length) tr.shift(); } else { tr.push(x, y); if (tr.length > 24) tr.splice(0, 2); }
          if (tr.length >= 4) {
            g.strokeStyle = cols[i]; g.lineCap = 'round';
            for (let j = 2; j < tr.length; j += 2) { g.globalAlpha = (j / tr.length) * 0.45; g.lineWidth = R * 1.3 * (j / tr.length); g.beginPath(); g.moveTo(tr[j - 2], tr[j - 1]); g.lineTo(tr[j], tr[j + 1]); g.stroke(); }
            g.globalAlpha = 1;
          }
          // šplouch
          if (S.sunk[i] >= 0) {
            const f = (T - S.sunk[i]) / 30, sx = S.sinkX[i] * su, sy = S.sinkY[i] * su;
            g.strokeStyle = `rgba(220,245,255,${(1 - f).toFixed(2)})`; g.lineWidth = 1.5 * st.dpr;
            for (const m of [1, 0.6]) { g.beginPath(); g.arc(sx, sy, R * (1 + f * 3 * m), 0, TAU); g.stroke(); }
            if (fx.sunk[i] !== S.sunk[i]) { fx.sunk[i] = S.sunk[i]; if (i === me) { api.sound('error'); KitTouch.buzz(60); } }
            continue;
          }
          // v jamce: míček se zmenší a zmizí
          if (S.done[i]) {
            if (!S.holed[i]) continue;
            const f = Math.min(1, (T - S.doneT[i]) / 10); if (f >= 1) continue;
            const [cx, cy] = H.cup; x += (cx * s - x) * f; y += (cy * s - y) * f;
            g.globalAlpha = 1 - f; const sp = ballSprite(cols[i], Math.max(2, Math.round(R * (1 - f * 0.6)))); g.drawImage(sp, x - sp.width / 2, y - sp.height / 2); g.globalAlpha = 1;
            continue;
          }
          const ghost = S.shots[i] === 0 || S.ghost[i] > 0;
          g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + R * 0.25, y + R * 0.55, R * 0.95, R * 0.6, 0, 0, TAU); g.fill();
          if (ghost && i !== me) g.globalAlpha = 0.55;
          const sp = ballSprite(cols[i], Math.round(R)); g.drawImage(sp, x - sp.width / 2, y - sp.height / 2);
          g.globalAlpha = 1;
          if (i === me) {
            const ready = S.rest[i] && S.phase === 1;
            g.strokeStyle = ready ? '#ffffff' : 'rgba(255,255,255,.35)'; g.lineWidth = 1.6 * st.dpr;
            g.beginPath(); g.arc(x, y, R + 3.5 * st.dpr + (ready ? Math.sin(T * 0.2) * 1.2 * st.dpr : 0), 0, TAU); g.stroke();
          }
          if (S.rest[i] && (S.phase !== 1 || i === me || S.t0 < 90)) {
            g.fillStyle = 'rgba(255,255,255,.85)'; g.font = `600 ${10 * st.dpr}px Space Grotesk, sans-serif`; g.textAlign = 'center';
            g.fillText(i === me ? L('ty', 'you') : net.players[i].nick, x, y - R - 6 * st.dpr);
          }
        }
        // míření: tečky po první odraz, síla jako barva
        if (aim && me >= 0 && !S.done[me] && S.rest[me] && S.phase === 1 && S.sunk[me] < 0) drawAim(g, S, H, me, su);
        // nápisy
        msg(S, H, T, me);
        // lišta
        const secs = S.phase === 1 ? Math.max(0, Math.ceil((S.deadline - T) / 30)) : -1;
        const hk = `${S.hi}|${S.phase}|${me >= 0 ? S.st[me] : ''}|${secs}`;
        if (hk !== hudKey) {
          hudKey = hk;
          const low = secs >= 0 && secs <= 10;
          bar.innerHTML = `<span>${L('Jamka', 'Hole')} <b>${S.hi + 1}</b>/${S.NH}</span><span>Par <b>${H.par}</b></span>${me >= 0 ? `<span>${L('Rány', 'Strokes')} <b>${S.st[me]}</b></span>` : ''}${secs >= 0 ? `<span class="${low ? 'mg-hot' : ''}">⏱ <b>${secs}</b> s</span>` : ''}`;
        }
        const sk = S.pts.join() + S.done.join() + S.act.join();
        if (sk !== scoreKey) {
          scoreKey = sk;
          scoreEl.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, S.pts[i]])), { off: id => { const i = net.players.findIndex(p => p.id === id); return !S.act[i] || (S.done[i] && S.phase === 1); } });
        }
        // zvuky vlastních událostí
        if (me >= 0) {
          if (S.shotT[me] !== fx.shot[me] && S.shotT[me] > 0) { fx.shot[me] = S.shotT[me]; }
          if (S.done[me] && S.holed[me] && fx.done[me] !== S.doneT[me] + 1) { fx.done[me] = S.doneT[me] + 1; S.card[me * S.NH + S.hi] === 1 ? api.sound('win') : api.sound('line'); KitTouch.buzz([30, 40, 30]); }
        }
      },
      onEnd(S) {
        const me = game.me, mine = me >= 0 ? S.pts[me] : 0, best = Math.max(...S.pts);
        let total = 0; if (me >= 0) for (let h = 0; h < S.NH; h++) total += S.card[me * S.NH + h];
        api.solved({ score: mine, title: mine && mine === best ? L('Mistr hřiště!', 'Course champion!') : L(`Dohráno za ${total} ran`, `Finished in ${total} strokes`) });
      },
    });

    function drawAim(g, S, H, me, su) {
      const x = S.x[me], y = S.y[me], ang = aim.a, sp = aim.p * PW;
      // náhled: jen můj míček, jen stěny; do prvního odrazu a kousek za ním
      const ghost = { x: Int32Array.of(x), y: Int32Array.of(y), vx: Int32Array.of(Math.trunc((F.icos(ang) * sp) / 4096)), vy: Int32Array.of(Math.trunc((F.isin(ang) * sp) / 4096)), flash: new Int32Array(8) };
      const pts = []; let bounced = -1;
      for (let t = 0; t < 34; t++) {
        const v = F.isqrt(ghost.vx[0] ** 2 + ghost.vy[0] ** 2); if (v < 120) break;
        for (let sub = 0; sub < SUB; sub++) {
          ghost.x[0] += Math.trunc(ghost.vx[0] / SUB); ghost.y[0] += Math.trunc(ghost.vy[0] / SUB);
          let hit = false;
          for (const s2 of H.segs) if (spec.hitSeg(ghost, 0, s2.ax, s2.ay, s2.bx, s2.by, s2.dx, s2.dy, s2.l2, s2.nx, s2.ny, BALL, 0, 0, E_WALL)) hit = true;
          for (const q of H.bumpers) if (spec.hitCircle(ghost, 0, q[0] * U, q[1] * U, BALL + q[2] * U, q[2] >= 6 ? 330 : E_SOFT)) hit = true;
          if (hit && bounced < 0) bounced = pts.length;
        }
        ghost.vx[0] = Math.trunc((ghost.vx[0] * FR) / 256); ghost.vy[0] = Math.trunc((ghost.vy[0] * FR) / 256);
        pts.push(ghost.x[0] * su, ghost.y[0] * su);
        if (bounced >= 0 && pts.length - bounced > 10) break;
      }
      const hue = aim.p < 40 ? '#7dff9b' : aim.p < 75 ? '#ffd166' : '#ff5f7e';
      g.fillStyle = hue;
      for (let j = 0; j < pts.length; j += 4) { const f = 1 - j / pts.length; g.globalAlpha = 0.25 + 0.75 * f; g.beginPath(); g.arc(pts[j], pts[j + 1], (1.2 + f * 1.4) * st.dpr, 0, TAU); g.fill(); }
      g.globalAlpha = 1;
      // síla: oblouk kolem míčku
      const bx = x * su, by = y * su, R = (BALL / U) * st.scale + 7 * st.dpr;
      g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 3 * st.dpr; g.beginPath(); g.arc(bx, by, R, 0, TAU); g.stroke();
      g.strokeStyle = hue; g.beginPath(); g.arc(bx, by, R, -Math.PI / 2, -Math.PI / 2 + (aim.p / 100) * TAU); g.stroke();
    }

    function msg(S, H, T, me) {
      let html = '', color = '', key;
      if (S.over >= 0) { key = 'over'; html = `<b>${L('Konec', 'Game over')}</b>`; }
      else if (S.phase === 0) { key = `in${S.hi}`; html = `<b>${L('Jamka', 'Hole')} ${S.hi + 1}</b><span>${H.name} · Par ${H.par}</span>`; }
      else if (S.phase === 2) { key = `sum${S.hi}`; html = summary(S); }
      else if (me >= 0 && S.done[me] && T - S.doneT[me] < 60) {
        const c = S.card[me * S.NH + S.hi]; key = `done${S.hi}`;
        html = S.holed[me] ? `<b>${term(c, H.par)}</b><span>${L(`${c} ${c === 1 ? 'rána' : c < 5 ? 'rány' : 'ran'}`, `${c} stroke${c === 1 ? '' : 's'}`)}${S.first === me && S.n > 1 ? L(' · první v jamce +1', ' · first in +1') : ''}</span>` : `<span>${L('Došly rány', 'Out of strokes')}</span>`;
        color = S.holed[me] ? '#ffd166' : '';
      } else if (me >= 0 && S.sunk[me] >= 0) { key = `wet${S.sunk[me]}`; html = `<span>${L('Šplouch!', 'Splash!')}</span>`; }
      else if (me >= 0 && S.done[me]) { key = 'wait'; html = `<span>${L('Čeká se na ostatní…', 'Waiting for the others…')}</span>`; }
      else key = '';
      if (key !== lastMsgKey) { lastMsgKey = key; st.say(html, color); }
    }
    function term(c, par) {
      if (c === 1) return L('Jamka na ránu!', 'Hole in one!');
      const d = c - par;
      return d <= -2 ? 'Eagle!' : d === -1 ? 'Birdie!' : d === 0 ? 'Par' : d === 1 ? 'Bogey' : L(`+${d}`, `+${d}`);
    }
    function summary(S) {
      const rows = net.players.map((p, i) => [i, S.card[i * S.NH + S.hi], S.hp[i * S.NH + S.hi], S.pts[i]]).sort((a, b) => b[3] - a[3] || a[1] - b[1]);
      return `<div class="mg-card"><h3>${L('Jamka', 'Hole')} ${S.hi + 1} · Par ${HOLES[S.list[S.hi]].par}</h3><table><thead><tr><th></th><th>${L('Rány', 'Strokes')}</th><th>${L('Body', 'Pts')}</th><th>${L('Celkem', 'Total')}</th></tr></thead><tbody>${rows.map(([i, c, h, t]) => `<tr style="--pc:${cols[i]}"><td><i></i>${KitLive.esc(net.players[i].nick)}</td><td>${c}</td><td>+${h}</td><td><b>${t}</b></td></tr>`).join('')}</tbody></table>${S.hi + 1 < S.NH ? `<p>${L('Další jamka za chvíli…', 'Next hole coming up…')}</p>` : ''}</div>`;
    }

    // Ovládání: potáhni kamkoli a pusť (míří se od prstu k míčku, opačně než tah).
    const MAXD = 150;
    let pid = null, sx0 = 0, sy0 = 0;
    const canAim = () => { const S = game.state, me = game.me; return me >= 0 && S.phase === 1 && !S.done[me] && S.sunk[me] < 0; };
    st.wrap.style.touchAction = 'none';
    st.wrap.addEventListener('pointerdown', e => {
      if (pid !== null || !canAim()) return;
      pid = e.pointerId; sx0 = e.clientX; sy0 = e.clientY; aim = null;
      try { st.wrap.setPointerCapture(pid); } catch (err) { /* */ }
      e.preventDefault();
    });
    st.wrap.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      const dx = sx0 - e.clientX, dy = sy0 - e.clientY, d = Math.hypot(dx, dy);
      if (d < 12) { aim = null; return; }
      aim = { a: KitTouch.angle(dx, dy), p: Math.max(4, Math.min(100, Math.round((Math.min(d, MAXD) / MAXD) * 100))) };
    });
    const up = e => {
      if (e.pointerId !== pid) return; pid = null;
      if (aim && e.type === 'pointerup' && canAim() && game.state.rest[game.me]) {
        k = (Math.max(k, game.state.lastK[game.me]) + 1) % 10000;
        game.setInput({ a: aim.a, p: aim.p, k }); api.sound('place'); KitTouch.buzz(12);
      }
      aim = null;
    };
    st.wrap.addEventListener('pointerup', up); st.wrap.addEventListener('pointercancel', up);

    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); },
      _game: game,
      _state: () => game.state,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="mg-art" viewBox="0 0 120 120"><defs><linearGradient id="mgg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fae5f"/><stop offset="1" stop-color="#1f8a49"/></linearGradient></defs>
      <path d="M22 14h76v92H22z" fill="url(#mgg)" stroke="#c98a4b" stroke-width="5" stroke-linejoin="round"/>
      <rect x="40" y="58" width="40" height="14" rx="5" fill="#2a8cf0" stroke="#a0dcff" stroke-width="1.5"/>
      <circle cx="60" cy="32" r="5" fill="#06110b" stroke="#f4f6ff" stroke-width="1.5"/><path d="M60 32V12" stroke="#e8ecff" stroke-width="1.6"/><path d="M60 12q6 2 11 5l-11 4z" fill="#ff4f6d"/>
      <circle cx="44" cy="92" r="4.5" fill="#55f6ff"/><circle cx="76" cy="88" r="4.5" fill="#ff4fd8"/>
      <path d="M46 88 Q52 70 60 64" stroke="#fff" stroke-width="1.6" stroke-dasharray="2 3" fill="none"/></svg>`;
  }

  const _hash = S => ({ pts: Array.from(S.pts), hi: S.hi, phase: S.phase, over: S.over, st: Array.from(S.st), x: Array.from(S.x), y: Array.from(S.y), card: Array.from(S.card) });
  return { DIFFS, HOLES, generate, create, art, makeSpec, course, holePoints, _hash };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'minigolf', title: 'MINIGOLF', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Všichni hrají stejnou jamku najednou. Potáhni, pusť a strč soupeře do vody. 2–6 hráčů, jen online.', 'Everyone plays the same hole at once. Pull, let go and knock the others into the water. 2–6 players, online only.'),
  diffs: Minigolf.DIFFS, generate: Minigolf.generate, create: Minigolf.create, art: Minigolf.art,
  online: { kind: 'live', min: 2, max: 6, fast: true, unit: Kit.L('b.', 'pts') },
  rules: Kit.L(`<p>Minigolf se hraje jen online, ve 2 až 6 hráčích. Všichni hrají stejnou jamku najednou.</p>
    <ul><li><b>Potáhni prstem</b> kamkoli po hřišti a <b>pusť</b>: míček letí opačným směrem. Čím delší tah, tím silnější rána. Tečky ukazují dráhu do prvního odrazu. Když prst vrátíš zpátky, rána se zruší.</li>
    <li>Odpalovat můžeš, jen když tvůj míček stojí. Míčky do sebe narážejí: soupeře můžeš odstrčit od jamky nebo do vody. První ránu se ale míčky jen míjejí.</li>
    <li>Voda = trestná rána a návrat na místo úderu. Když tě do vody strčí soupeř, trest nedostaneš.</li>
    <li>Body za jamku: par 2, birdie 3, eagle 4, jamka na jednu ránu 5, bogey 1. Kdo je v jamce první, má +1.</li>
    <li>Na jamku je 7 ran a minuta. Když zbývá poslední hráč, má 15 sekund. Vyhrává nejvíc bodů.</li>
    <li>Na hřišti čekají větrníky, kopce, písek, nárazníky, teleport i pohyblivá závora.</li></ul>`,
    `<p>Minigolf is online only, for 2 to 6 players. Everyone plays the same hole at once.</p>
    <ul><li><b>Drag</b> anywhere on the course and <b>let go</b>: the ball goes the opposite way. A longer pull is a harder shot. Dots show the path up to the first bounce. Move your finger back to cancel.</li>
    <li>You can only shoot when your ball has stopped. Balls collide: knock the others away from the hole or into the water. On the first shot balls still pass through each other.</li>
    <li>Water costs a penalty stroke and puts you back where you shot from. If someone else knocks you in, there is no penalty.</li>
    <li>Points per hole: par 2, birdie 3, eagle 4, hole in one 5, bogey 1. First in the hole gets +1.</li>
    <li>Each hole allows 7 strokes and a minute. When only one player is left, they have 15 seconds. Most points wins.</li>
    <li>Watch out for windmills, hills, sand, bumpers, a teleport and a moving gate.</li></ul>`),
});
