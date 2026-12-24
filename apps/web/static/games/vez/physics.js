'use strict';
// ── VĚŽ Z KOSTEK · deterministická fyzika ────────────────────────────────────
// Každý telefon přehrává stejný záznam tahů a musí spočítat bit po bitu stejnou věž.
// Proto tu jsou jen operace + - * / a Math.sqrt nad doubly (IEEE 754 je zaokrouhluje
// přesně a JS je neslučuje do FMA), žádné sin/cos/atan2/hypot/pow, žádný čas ani velikost
// okna, pole procházená v pevném pořadí a řazení jen podle celých čísel.
//
// Tuhá tělesa jsou sjednocení obdélníků (kostka, prkno, L, T…), kontakty box-box (SAT +
// ořez hrany jako Box2D-lite) s nejvýš 2 body na dvojici obdélníků, sekvenční impulzy
// s warm startem a tření, poloha se dorovnává zvlášť (NGS), aby se do věže nepumpovala
// energie. Natočení se drží jako (cos, sin) a otáčí se polynomem malého úhlu.
// Jednotka = jedna kostka, osa y míří nahoru, plošina má horní hranu v y = 0.
const VezPhys = (() => {
  const DT = 1 / 120, GRAV = -20, ITER = 10, PITER = 3;
  const FRICTION = 0.65, BETA = 0.2, SLOP = 0.008, MAXCORR = 0.2, DAMP = 0.998, MAXV = 20, MAXW = 18;
  const PLAT = 2.5; // poloviční šířka plošiny
  const KILL = -10; // pod touto výškou už těleso nepočítáme (spadlo do propasti)

  // Tvary v mřížce (x0, y0, x1, y1), hustota 1. Seřazené od nejčastějších.
  const SHAPES = [
    { id: 'kostka', w: 7, rects: [[0, 0, 1, 1]], cs: 'Kostka', en: 'Cube' },
    { id: 'tram', w: 6, rects: [[0, 0, 3, 1]], cs: 'Trám', en: 'Beam' },
    { id: 'prkno', w: 5, rects: [[0, 0, 4, 0.5]], cs: 'Prkno', en: 'Plank' },
    { id: 'L', w: 5, rects: [[0, 0, 2, 1], [0, 1, 1, 2]], cs: 'Elko', en: 'L block' },
    { id: 'T', w: 4, rects: [[0, 0, 3, 1], [1, 1, 2, 2]], cs: 'Téčko', en: 'T block' },
    { id: 'S', w: 4, rects: [[0, 0, 2, 1], [1, 1, 3, 2]], cs: 'Esko', en: 'S block' },
    { id: 'sloup', w: 4, rects: [[0, 0, 0.75, 2.5]], cs: 'Sloup', en: 'Pillar' },
    { id: 'most', w: 3, rects: [[0, 0, 0.75, 1], [2.25, 0, 3, 1], [0, 1, 3, 1.75]], cs: 'Most', en: 'Arch' },
    { id: 'balvan', w: 2, rects: [[0, 0, 2, 1.5]], cs: 'Balík', en: 'Crate' },
    { id: 'tyc', w: 3, rects: [[0, 0, 5, 0.4]], cs: 'Tyč', en: 'Rod' },
  ];
  // Natočení po 90°: přesné (cos, sin).
  const ROT = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  // ── Těleso ze tvaru: těžiště, hmotnost, moment setrvačnosti (Steiner) ──
  function makeBody(id, shapeIdx, x, rot, owner) {
    const sh = SHAPES[shapeIdx];
    let m = 0, cx = 0, cy = 0;
    for (const [x0, y0, x1, y1] of sh.rects) { const a = (x1 - x0) * (y1 - y0); m += a; cx += a * (x0 + x1) / 2; cy += a * (y0 + y1) / 2; }
    cx /= m; cy /= m;
    let I = 0;
    const kids = sh.rects.map(([x0, y0, x1, y1]) => {
      const w = x1 - x0, h = y1 - y0, a = w * h, ox = (x0 + x1) / 2 - cx, oy = (y0 + y1) / 2 - cy;
      I += a * (w * w + h * h) / 12 + a * (ox * ox + oy * oy);
      return { ox, oy, hx: w / 2, hy: h / 2 };
    });
    const [c, s] = ROT[rot & 3];
    return { id, shape: shapeIdx, owner, x, y: 0, c, s, vx: 0, vy: 0, w: 0, im: 1 / m, ii: 1 / I, kids, fell: false, gone: false };
  }
  function platform() {
    return { id: 0, shape: -1, owner: -1, x: 0, y: -0.5, c: 1, s: 0, vx: 0, vy: 0, w: 0, im: 0, ii: 0, kids: [{ ox: 0, oy: 0, hx: PLAT, hy: 0.5 }], fell: false, gone: false, stat: true };
  }

  function world() { return { bodies: [platform()], arb: new Map(), nextId: 1 }; }

  // Svislý rozsah tělesa (osa x/y zarovnaný obal) v aktuální poloze.
  function aabb(b) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const ac = b.c < 0 ? -b.c : b.c, as = b.s < 0 ? -b.s : b.s;
    for (const k of b.kids) {
      const px = b.x + b.c * k.ox - b.s * k.oy, py = b.y + b.s * k.ox + b.c * k.oy;
      const ex = ac * k.hx + as * k.hy, ey = as * k.hx + ac * k.hy;
      if (px - ex < x0) x0 = px - ex; if (px + ex > x1) x1 = px + ex;
      if (py - ey < y0) y0 = py - ey; if (py + ey > y1) y1 = py + ey;
    }
    return [x0, y0, x1, y1];
  }
  function top(W) {
    let t = 0;
    for (const b of W.bodies) if (!b.stat && !b.gone) { const y = aabb(b)[3]; if (y > t) t = y; }
    return t;
  }

  // Otočí (c, s) o malý úhel a (Taylorův polynom, |a| ≤ 0.15) a znormuje.
  function turn(b, a) {
    const a2 = a * a;
    const ca = 1 - a2 / 2 + a2 * a2 / 24, sa = a * (1 - a2 / 6 + a2 * a2 / 120);
    let c = b.c * ca - b.s * sa, s = b.s * ca + b.c * sa;
    const n = Math.sqrt(c * c + s * s);
    c /= n; s /= n; b.c = c; b.s = s;
  }

  // ── Kolize dvou obdélníků (Box2D-lite) ──
  // A, B: { px, py, c, s, hx, hy }. Vrací body { nx, ny (normála z A do B), sep, px, py
  // (bod na referenční ploše), vx, vy (vrchol dopadající hrany), ref (0 = A, 1 = B), fnx, fny,
  // front, key }.
  function incident(h, px, py, c, s, fnx, fny) {
    // normála plochy v lokálních souřadnicích, která míří proti referenční normále
    const nx = -(c * fnx + s * fny), ny = -(-s * fnx + c * fny);
    const ax = nx < 0 ? -nx : nx, ay = ny < 0 ? -ny : ny;
    let v0x, v0y, v1x, v1y, f;
    if (ax > ay) { const sx = nx > 0 ? 1 : -1; f = nx > 0 ? 0 : 1; v0x = sx * h.hx; v0y = -h.hy; v1x = sx * h.hx; v1y = h.hy; }
    else { const sy = ny > 0 ? 1 : -1; f = ny > 0 ? 2 : 3; v0x = -h.hx; v0y = sy * h.hy; v1x = h.hx; v1y = sy * h.hy; }
    return [
      { x: px + c * v0x - s * v0y, y: py + s * v0x + c * v0y, id: f * 2 },
      { x: px + c * v1x - s * v1y, y: py + s * v1x + c * v1y, id: f * 2 + 1 },
    ];
  }
  function clip(v, nx, ny, off, edge) {
    const d0 = nx * v[0].x + ny * v[0].y - off, d1 = nx * v[1].x + ny * v[1].y - off;
    const out = [];
    if (d0 <= 0) out.push(v[0]);
    if (d1 <= 0) out.push(v[1]);
    if (d0 * d1 < 0) {
      const t = d0 / (d0 - d1);
      out.push({ x: v[0].x + t * (v[1].x - v[0].x), y: v[0].y + t * (v[1].y - v[0].y), id: 8 + edge * 2 + (d0 > 0 ? 0 : 1) });
    }
    return out;
  }
  function collide(A, B) {
    const dpx = B.px - A.px, dpy = B.py - A.py;
    const dAx = A.c * dpx + A.s * dpy, dAy = -A.s * dpx + A.c * dpy;
    const dBx = B.c * dpx + B.s * dpy, dBy = -B.s * dpx + B.c * dpy;
    // C = RA^T RB
    const c11 = A.c * B.c + A.s * B.s, c12 = -A.c * B.s + A.s * B.c, c21 = -A.s * B.c + A.c * B.s, c22 = A.s * B.s + A.c * B.c;
    const a11 = c11 < 0 ? -c11 : c11, a12 = c12 < 0 ? -c12 : c12, a21 = c21 < 0 ? -c21 : c21, a22 = c22 < 0 ? -c22 : c22;
    const fAx = (dAx < 0 ? -dAx : dAx) - A.hx - (a11 * B.hx + a12 * B.hy);
    const fAy = (dAy < 0 ? -dAy : dAy) - A.hy - (a21 * B.hx + a22 * B.hy);
    if (fAx > 0 || fAy > 0) return null;
    const fBx = (dBx < 0 ? -dBx : dBx) - (a11 * A.hx + a21 * A.hy) - B.hx;
    const fBy = (dBy < 0 ? -dBy : dBy) - (a12 * A.hx + a22 * A.hy) - B.hy;
    if (fBx > 0 || fBy > 0) return null;
    const REL = 0.95, ABS = 0.01;
    let axis = 0, sep = fAx, nx = dAx > 0 ? A.c : -A.c, ny = dAx > 0 ? A.s : -A.s;
    if (fAy > REL * sep + ABS * A.hy) { axis = 1; sep = fAy; nx = dAy > 0 ? -A.s : A.s; ny = dAy > 0 ? A.c : -A.c; }
    if (fBx > REL * sep + ABS * B.hx) { axis = 2; sep = fBx; nx = dBx > 0 ? B.c : -B.c; ny = dBx > 0 ? B.s : -B.s; }
    if (fBy > REL * sep + ABS * B.hy) { axis = 3; sep = fBy; nx = dBy > 0 ? -B.s : B.s; ny = dBy > 0 ? B.c : -B.c; }
    let fnx, fny, front, snx, sny, side, neg, pos, inc;
    if (axis === 0) { fnx = nx; fny = ny; front = A.px * fnx + A.py * fny + A.hx; snx = -A.s; sny = A.c; side = A.px * snx + A.py * sny; neg = -side + A.hy; pos = side + A.hy; inc = incident(B, B.px, B.py, B.c, B.s, fnx, fny); }
    else if (axis === 1) { fnx = nx; fny = ny; front = A.px * fnx + A.py * fny + A.hy; snx = A.c; sny = A.s; side = A.px * snx + A.py * sny; neg = -side + A.hx; pos = side + A.hx; inc = incident(B, B.px, B.py, B.c, B.s, fnx, fny); }
    else if (axis === 2) { fnx = -nx; fny = -ny; front = B.px * fnx + B.py * fny + B.hx; snx = -B.s; sny = B.c; side = B.px * snx + B.py * sny; neg = -side + B.hy; pos = side + B.hy; inc = incident(A, A.px, A.py, A.c, A.s, fnx, fny); }
    else { fnx = -nx; fny = -ny; front = B.px * fnx + B.py * fny + B.hy; snx = B.c; sny = B.s; side = B.px * snx + B.py * sny; neg = -side + B.hx; pos = side + B.hx; inc = incident(A, A.px, A.py, A.c, A.s, fnx, fny); }
    const c1 = clip(inc, -snx, -sny, neg, 0);
    if (c1.length < 2) return null;
    const c2 = clip(c1, snx, sny, pos, 1);
    if (c2.length < 2) return null;
    const out = [];
    for (const v of c2) {
      const d = fnx * v.x + fny * v.y - front;
      if (d <= 0) out.push({ nx, ny, sep: d, px: v.x - d * fnx, py: v.y - d * fny, vx: v.x, vy: v.y, ref: axis < 2 ? 0 : 1, fnx, fny, key: axis * 32 + v.id });
    }
    return out;
  }

  // Obdélník dítěte k ve světě.
  function box(b, k) {
    return { px: b.x + b.c * k.ox - b.s * k.oy, py: b.y + b.s * k.ox + b.c * k.oy, c: b.c, s: b.s, hx: k.hx, hy: k.hy };
  }
  const toLocal = (b, x, y) => { const dx = x - b.x, dy = y - b.y; return [b.c * dx + b.s * dy, -b.s * dx + b.c * dy]; };

  // ── Kontakty: všechny dvojice obdélníků různých těles, warm start podle klíče ──
  function contacts(W, only) {
    const bs = W.bodies, next = new Map(), list = [];
    for (let i = 0; i < bs.length; i++) {
      const A = bs[i]; if (A.gone) continue;
      const ra = aabb(A);
      for (let j = i + 1; j < bs.length; j++) {
        const B = bs[j]; if (B.gone || (A.stat && B.stat)) continue;
        if (only && A !== only && B !== only) continue;
        const rb = aabb(B);
        if (ra[0] > rb[2] + 0.02 || rb[0] > ra[2] + 0.02 || ra[1] > rb[3] + 0.02 || rb[1] > ra[3] + 0.02) continue;
        for (let ka = 0; ka < A.kids.length; ka++) for (let kb = 0; kb < B.kids.length; kb++) {
          const pts = collide(box(A, A.kids[ka]), box(B, B.kids[kb]));
          if (!pts || !pts.length) continue;
          const key = `${A.id}.${ka}.${B.id}.${kb}`, old = W.arb.get(key);
          const arb = { A, B, key, pts: pts.map(p => {
            const prev = old && old.pts.find(q => q.key === p.key);
            const R = p.ref === 0 ? A : B, I = p.ref === 0 ? B : A;
            const ln = [R.c * p.fnx + R.s * p.fny, -R.s * p.fnx + R.c * p.fny];
            return Object.assign(p, { Pn: prev ? prev.Pn : 0, Pt: prev ? prev.Pt : 0, ln, lp: toLocal(R, p.px, p.py), li: toLocal(I, p.vx, p.vy) });
          }) };
          next.set(key, arb); list.push(arb);
        }
      }
    }
    if (only) { for (const [k, a] of W.arb) if (!next.has(k)) next.set(k, a); }
    W.arb = next;
    return list;
  }

  // ── Jeden krok simulace ──
  function step(W, only) {
    const list = contacts(W, only);
    const dyn = W.bodies.filter(b => !b.stat && !b.gone && (!only || b === only));
    for (const b of dyn) b.vy += GRAV * DT;
    // příprava: ramena, efektivní hmotnosti, warm start
    for (const a of list) {
      const A = a.A, B = a.B;
      for (const p of a.pts) {
        const rax = p.px - A.x, ray = p.py - A.y, rbx = p.px - B.x, rby = p.py - B.y;
        const rnA = rax * p.ny - ray * p.nx, rnB = rbx * p.ny - rby * p.nx;
        const tx = p.ny, ty = -p.nx;
        const rtA = rax * ty - ray * tx, rtB = rbx * ty - rby * tx;
        const kn = A.im + B.im + A.ii * rnA * rnA + B.ii * rnB * rnB;
        const kt = A.im + B.im + A.ii * rtA * rtA + B.ii * rtB * rtB;
        p.rax = rax; p.ray = ray; p.rbx = rbx; p.rby = rby; p.mn = kn > 0 ? 1 / kn : 0; p.mt = kt > 0 ? 1 / kt : 0;
        const Px = p.Pn * p.nx + p.Pt * tx, Py = p.Pn * p.ny + p.Pt * ty;
        A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.ii * (rax * Py - ray * Px);
        B.vx += B.im * Px; B.vy += B.im * Py; B.w += B.ii * (rbx * Py - rby * Px);
      }
    }
    for (let it = 0; it < ITER; it++) {
      for (const a of list) {
        const A = a.A, B = a.B;
        for (const p of a.pts) {
          let dvx = B.vx - B.w * p.rby - A.vx + A.w * p.ray, dvy = B.vy + B.w * p.rbx - A.vy - A.w * p.rax;
          const vn = dvx * p.nx + dvy * p.ny;
          let dPn = -vn * p.mn;
          const Pn0 = p.Pn; p.Pn = Pn0 + dPn > 0 ? Pn0 + dPn : 0; dPn = p.Pn - Pn0;
          let Px = dPn * p.nx, Py = dPn * p.ny;
          A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.ii * (p.rax * Py - p.ray * Px);
          B.vx += B.im * Px; B.vy += B.im * Py; B.w += B.ii * (p.rbx * Py - p.rby * Px);
          // tření
          const tx = p.ny, ty = -p.nx;
          dvx = B.vx - B.w * p.rby - A.vx + A.w * p.ray; dvy = B.vy + B.w * p.rbx - A.vy - A.w * p.rax;
          const vt = dvx * tx + dvy * ty;
          let dPt = -vt * p.mt;
          const max = FRICTION * p.Pn, Pt0 = p.Pt;
          let Pt = Pt0 + dPt; Pt = Pt < -max ? -max : Pt > max ? max : Pt;
          p.Pt = Pt; dPt = Pt - Pt0;
          Px = dPt * tx; Py = dPt * ty;
          A.vx -= A.im * Px; A.vy -= A.im * Py; A.w -= A.ii * (p.rax * Py - p.ray * Px);
          B.vx += B.im * Px; B.vy += B.im * Py; B.w += B.ii * (p.rbx * Py - p.rby * Px);
        }
      }
    }
    for (const b of dyn) {
      b.vx *= DAMP; b.vy *= DAMP; b.w *= DAMP;
      const v2 = b.vx * b.vx + b.vy * b.vy;
      if (v2 > MAXV * MAXV) { const k = MAXV / Math.sqrt(v2); b.vx *= k; b.vy *= k; }
      if (b.w > MAXW) b.w = MAXW; else if (b.w < -MAXW) b.w = -MAXW;
      b.x += b.vx * DT; b.y += b.vy * DT; turn(b, b.w * DT);
    }
    // dorovnání průniků (NGS) z uložených lokálních bodů
    for (let it = 0; it < PITER; it++) {
      for (const a of list) {
        const A = a.A, B = a.B;
        for (const p of a.pts) {
          const R = p.ref === 0 ? A : B, I = p.ref === 0 ? B : A;
          let nx = R.c * p.ln[0] - R.s * p.ln[1], ny = R.s * p.ln[0] + R.c * p.ln[1];
          const qx = R.x + R.c * p.lp[0] - R.s * p.lp[1], qy = R.y + R.s * p.lp[0] + R.c * p.lp[1];
          const cx = I.x + I.c * p.li[0] - I.s * p.li[1], cy = I.y + I.s * p.li[0] + I.c * p.li[1];
          const sep = (cx - qx) * nx + (cy - qy) * ny;
          if (p.ref === 1) { nx = -nx; ny = -ny; }
          let C = BETA * (sep + SLOP); if (C >= 0) continue; if (C < -MAXCORR) C = -MAXCORR;
          const rax = cx - A.x, ray = cy - A.y, rbx = cx - B.x, rby = cy - B.y;
          const rnA = rax * ny - ray * nx, rnB = rbx * ny - rby * nx;
          const K = A.im + B.im + A.ii * rnA * rnA + B.ii * rnB * rnB;
          if (!(K > 0)) continue;
          const imp = -C / K, Px = imp * nx, Py = imp * ny;
          if (!A.stat) { A.x -= A.im * Px; A.y -= A.im * Py; turn(A, -A.ii * (rax * Py - ray * Px)); }
          if (!B.stat) { B.x += B.im * Px; B.y += B.im * Py; turn(B, B.ii * (rbx * Py - rby * Px)); }
        }
      }
    }
    return list;
  }

  // Kam dopadne tvar puštěný rovně dolů (pro náhled): výška spodku tělesa nad nejvyšší
  // překážkou pod ním, nebo null, když mine plošinu i věž.
  function landing(W, shapeIdx, x, rot) {
    const b = makeBody(-1, shapeIdx, x, rot, -1), bot = aabb(b)[1];
    const ext = (o, k) => { const p = box(o, k), ac = o.c < 0 ? -o.c : o.c, as = o.s < 0 ? -o.s : o.s; return [p.px - ac * k.hx - as * k.hy, p.py - as * k.hx - ac * k.hy, p.px + ac * k.hx + as * k.hy, p.py + as * k.hx + ac * k.hy]; };
    let best = null;
    for (const k of b.kids) {
      const [kx0, ky0, kx1] = ext(b, k);
      let h = kx1 > -PLAT && kx0 < PLAT ? 0 : null;
      for (const o of W.bodies) {
        if (o.stat || o.gone) continue;
        for (const ok of o.kids) { const e = ext(o, ok); if (e[2] > kx0 && e[0] < kx1 && (h === null || e[3] > h)) h = e[3]; }
      }
      if (h !== null) { const y = h - (ky0 - bot); if (best === null || y > best) best = y; }
    }
    return best === null ? null : best - bot;
  }

  // ── Puštění kostky: simulace do uklidnění. Vrací záznam snímků (60 Hz) a co spadlo. ──
  const SETTLE_V = 0.03, SETTLE_N = 60, MIN_AFTER = 48, MAX_STEPS = 720;
  function drop(W, shapeIdx, x, rot, owner, rec = true) {
    const b = makeBody(W.nextId++, shapeIdx, x, rot, owner);
    const bb = aabb(b);
    b.y += top(W) + 2.5 - bb[1];
    W.bodies.push(b);
    const live = W.bodies.filter(o => !o.stat);
    const frames = [], fell = [];
    const snap = () => { const f = new Float32Array(live.length * 4); live.forEach((o, i) => { f[i * 4] = o.x; f[i * 4 + 1] = o.y; f[i * 4 + 2] = o.c; f[i * 4 + 3] = o.s; }); frames.push(f); };
    if (rec) snap();
    let awake = false, touch = -1, calm = 0, n = 0;
    for (; n < MAX_STEPS; n++) {
      const list = step(W, awake ? null : b);
      if (!awake && list.some(a => a.pts.length)) { awake = true; touch = n; }
      // zpomalení dlouhého dojezdu: po 3 s a 5 s víc tlumíme, v 6 s konec
      if (n >= 360) { const k = n >= 600 ? 0.95 : 0.99; for (const o of live) { o.vx *= k; o.vy *= k; o.w *= k; } }
      let still = awake && n - touch >= MIN_AFTER;
      for (const o of live) {
        if (o.gone) continue;
        if (!o.fell && o.y < 0) { o.fell = true; fell.push(o.id); }
        if (o.y < KILL) { o.gone = true; o.vx = o.vy = o.w = 0; continue; }
        if (o.fell) continue;
        if (o.vx * o.vx + o.vy * o.vy > SETTLE_V * SETTLE_V || o.w * o.w > SETTLE_V * SETTLE_V) still = false;
      }
      if (rec && n % 2 === 1) snap();
      calm = still ? calm + 1 : 0;
      if (calm >= SETTLE_N && fell.length === 0) break;
      // když něco padá, počkáme, až zmizí z obrazu (nebo se uklidní zbytek)
      if (calm >= SETTLE_N && live.every(o => o.gone || !o.fell || o.y < KILL + 2)) break;
    }
    // vše, co je pod plošinou, je pryč; zbytek ukotvíme na přesnou mřížku
    for (const o of live) if (o.y < 0 && !o.fell) { o.fell = true; fell.push(o.id); }
    W.bodies = W.bodies.filter(o => o.stat || !o.fell);
    for (const [k, a] of W.arb) if (a.A.fell || a.B.fell) W.arb.delete(k);
    for (const o of W.bodies) {
      if (o.stat) continue;
      o.vx = o.vy = o.w = 0;
      o.x = Math.round(o.x * 4096) / 4096; o.y = Math.round(o.y * 4096) / 4096;
      const nn = Math.sqrt(o.c * o.c + o.s * o.s); o.c /= nn; o.s /= nn;
    }
    return { id: b.id, ids: live.map(o => o.id), shapes: live.map(o => o.shape), owners: live.map(o => o.owner), frames, fell, steps: n };
  }

  // Otisk stavu (32 bitů): stejný na všech telefonech, jinak se hra rozešla.
  function hash(W) {
    let h = 2166136261 >>> 0;
    const mix = v => { h ^= v & 0xffff; h = Math.imul(h, 16777619); h ^= (v >>> 16) & 0xffff; h = Math.imul(h, 16777619); };
    for (const b of W.bodies) {
      if (b.stat) continue;
      mix(b.id); mix(Math.round(b.x * 4096)); mix(Math.round(b.y * 4096)); mix(Math.round(b.c * 65536)); mix(Math.round(b.s * 65536));
    }
    return (h >>> 0).toString(36);
  }

  return { SHAPES, ROT, PLAT, DT, world, makeBody, aabb, top, drop, landing, hash, step };
})();
if (typeof module !== 'undefined') module.exports = VezPhys;
