'use strict';
// ── BLÁZNIVÁ KUCHYNĚ · Windowling, jen online, co-op pro 2–4 hráče ──────────
// Každý mobil ukazuje jinou část jedné kuchyně (bedny se surovinami, prkénka, pánve,
// hrnec, talíře, výdejní okénko). Suroviny se krájí, smaží a vaří a švihnutím prstem
// letí na mobil spoluhráče. Objednávky vidí všichni; tři směny, každá s novými jídly,
// ve třetí se části kuchyně mezi hráči točí.
// Běží na KitAction (pánve a objednávky tikají i bez tahů); vstup = { c: čítač, op: příkaz }.
const Kuchyne = (() => {
  const L = Kit.L, F = KitAction.fx;
  // plátno: 3 × 4 políčka, dole lišta s okénky ke spoluhráčům a košem
  const COLS = 3, CELLS = 12, W = 360, GX = 8, GY = 8, PX = 117, PY = 104, CW = 110, CH = 97, STRIP_Y = 426, STRIP_H = 70, H = 504;
  const INTRO = 180, SHIFT = 3600, FLY = 15, CHOP = 3, COOK = 120, FIRE_AFTER = 150, FIRE_TAPS = 4, POT_T = 150, POT_BURN = 360, ROT = 1200, ROT_WARN = 90, RUSH = 900, MAXF = 12, MAXO = 6;

  // suroviny: položka = surovina * 4 + stav (0 syrové, 1 nakrájené, 2 hotové, 3 spálené); talíř = 1024 + maska složek
  const ING = [
    { e: '🍅', n: ['rajče', 'tomato'] }, { e: '🥬', n: ['salát', 'lettuce'] }, { e: '🧅', n: ['cibule', 'onion'] }, { e: '🥔', n: ['brambory', 'potatoes'] },
    { e: '🥩', n: ['maso', 'meat'] }, { e: '🧀', n: ['sýr', 'cheese'] }, { e: '', n: ['bulka', 'bun'] }, { e: '', n: ['párek', 'sausage'] }, { e: '🍲', n: ['polévka', 'soup'] },
  ];
  const PLATE = 1024;
  const isPlate = v => v >= PLATE, ingOf = v => v >> 2, stOf = v => v & 3;
  // složky jídel (bit → položka): nakrájené rajče, nakrájený salát, hranolky, karbanátek, plátek sýra, smažák, bulka, vařený párek, polévka
  const COMP = [1, 5, 14, 18, 20, 22, 24, 30, 34];
  const COMP_N = [['nakrájené rajče', 'chopped tomato'], ['nakrájený salát', 'chopped lettuce'], ['hranolky', 'fries'], ['karbanátek', 'patty'], ['plátek sýra', 'cheese slice'], ['smažák', 'fried cheese'], ['bulka', 'bun'], ['vařený párek', 'boiled sausage'], ['polévka', 'soup']];
  const COMP_ING = [[0], [1], [3], [4], [5], [5], [6], [7], [0, 2]]; // co pingnout, když chybí
  const compBit = v => COMP.indexOf(v);
  const FRY = { 16: 18, 20: 22, 13: 14 }; // maso, sýr, nakrájené brambory → hotové
  const POT_IN = { 1: 1, 9: 2, 28: 4 }; // nakrájené rajče, nakrájená cibule, syrový párek
  const REC = [
    { m: 3, v: 20, life: 45, e: '🥗', n: ['Salát', 'Salad'] },
    { m: 72, v: 20, life: 45, e: '🍔', n: ['Burger', 'Burger'] },
    { m: 88, v: 30, life: 55, e: '🍔', n: ['Cheeseburger', 'Cheeseburger'] },
    { m: 36, v: 30, life: 55, e: '🍟', n: ['Smažák s hranolky', 'Fried cheese & fries'] },
    { m: 192, v: 20, life: 50, e: '🌭', n: ['Párek v rohlíku', 'Hot dog'] },
    { m: 256, v: 25, life: 55, e: '🍲', n: ['Rajská polévka', 'Tomato soup'] },
    { m: 74, v: 30, life: 55, e: '🍔', n: ['Burger se salátem', 'Burger with lettuce'] },
  ];
  const SHIFTS = [
    { rec: [0, 1, 2], n: ['Bistro U Vařečky', 'The Wooden Spoon bistro'], tip: ['Krájej, smaž a posílej dál. Talíř dej do okénka VÝDEJ.', 'Chop, fry and pass it on. Put the plate in the PASS window.'] },
    { rec: [0, 1, 3, 4, 5], n: ['Hospoda Na Rohu', 'The Corner pub'], tip: ['Nový hrnec, hranolky a smažák. Pozor, spálená pánev chytne!', 'A pot, fries and fried cheese. Careful, a burnt pan catches fire!'] },
    { rec: [0, 1, 2, 3, 4, 5, 6], n: ['Bláznivá kuchyně', 'Crazy kitchen'], tip: ['Každých 40 s si vyměníte místa. Na konci nával a zlaté objednávky!', 'Every 40 s you swap places. A rush at the end and golden orders!'] },
  ];
  // rozložení: pro každou směnu a počet hráčů části kuchyně, 12 políček po řádcích
  // 0–7 bedna se surovinou, b prkénko, f pánev, o hrnec, p talíře, h výdej, . linka
  const Z = (cs, en, g) => ({ n: [cs, en], g });
  const LAYOUT = [
    [
      [Z('Zelenina', 'Veg corner', '01.bb.5.....'), Z('Gril a výdej', 'Grill & pass', '46pff......h')],
      [Z('Spíž', 'Pantry', '014b........'), Z('Prkénka', 'Boards', '56pb........'), Z('Gril a výdej', 'Grill & pass', 'ffp........h')],
      [Z('Zelenina', 'Veg corner', '01.b........'), Z('Gril', 'Grill', '4..ff.......'), Z('Pečivo a sýr', 'Bakery & cheese', '56.b........'), Z('Výdej', 'Pass', 'p..........h')],
    ],
    [
      [Z('Zelenina', 'Veg corner', '01352.bb....'), Z('Sporák a výdej', 'Stove & pass', '467ffop....h')],
      [Z('Zelenina', 'Veg corner', '0132b.b.....'), Z('Sporák', 'Stove', '457ff.......'), Z('Výdej', 'Pass', '6p.o.......h')],
      [Z('Zelenina', 'Veg corner', '013b........'), Z('Prkénko', 'Board', '25.b........'), Z('Sporák', 'Stove', '47.ff.o.....'), Z('Výdej', 'Pass', '6p.........h')],
    ],
    [
      [Z('Levá linka', 'Left line', '013bb.6p...h'), Z('Pravá linka', 'Right line', '245ff.7o....')],
      [Z('Prkénka', 'Boards', '01.bb.......'), Z('Pánve', 'Pans', '345ff.......'), Z('Výdej', 'Pass', '67po..2....h')],
      [Z('Prkénko', 'Board', '01.b........'), Z('Pánve', 'Pans', '34.ff.......'), Z('Hrnec', 'Pot', '25.b..o.....'), Z('Výdej', 'Pass', '67p........h')],
    ],
  ];
  const DIFFS = [{ id: 'normal', name: L('3 směny', '3 shifts') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { c: 0, op: '' };
  const live = S => { let k = 0; for (let p = 0; p < S.n; p++) k += S.in[p]; return k; };
  const burnT = S => (S.n === 2 ? 300 : 240);
  const interval = S => { const b = [0, 0, 480, 360, 270][F.clamp(live(S), 2, 4)]; return S.shift === 0 ? (b * 6) / 5 | 0 : S.shift === 2 && S.st >= SHIFT - RUSH ? (b * 3) / 5 | 0 : b; };
  const rush = S => S.shift === 2 && S.ph === 1 && S.st >= SHIFT - RUSH;

  function init(ctx) {
    const n = ctx.players.length, N = n * CELLS;
    const S = { n, in: new Uint8Array(n).fill(1), lc: new Int16Array(n), own: new Int8Array(n), ct: new Uint8Array(N), cv: new Int16Array(N).fill(-1), cp: new Int16Array(N), cf: new Int8Array(N), cl: new Int32Array(N).fill(-99),
      flV: new Int16Array(MAXF), flZ: new Int8Array(MAXF), flS: new Int8Array(MAXF), flC: new Int8Array(MAXF), flT: new Int32Array(MAXF).fill(-1), flP: new Int8Array(MAXF), flB: new Uint8Array(MAXF),
      oR: new Int8Array(MAXO).fill(-1), oT0: new Int32Array(MAXO), oDl: new Int32Array(MAXO), oV: new Uint8Array(MAXO), oId: new Int32Array(MAXO), oSeq: 0, nextO: 0, spawned: 0,
      pingI: new Int8Array(n).fill(-1), pingT: new Int32Array(n).fill(-999), rejT: new Int32Array(n).fill(-99),
      stars: new Int8Array(3), thr: new Int16Array(3), shift: 0, ph: 0, t0: 0, st: 0, sc: 0, score: 0, served: 0, missed: 0, over: -1, won: 0, closed: 0, rs: ctx.seed | 0,
      srvT: -99, srvPts: 0, srvR: -1, srvZ: -1, missT: -99, lostT: -99, fireT: -99, rotT: -99, nextRot: 0, lastVip: 0 };
    layout(S);
    return S;
  }
  function layout(S) {
    const Lz = LAYOUT[S.shift][S.n - 2];
    for (let z = 0; z < S.n; z++) { S.own[z] = z; for (let c = 0; c < CELLS; c++) S.ct[z * CELLS + c] = Lz[z].g.charCodeAt(c); }
    S.cv.fill(-1); S.cp.fill(0); S.cf.fill(0); S.flT.fill(-1); S.oR.fill(-1);
    rebalance(S);
  }
  // části odešlých hráčů dostane ten, kdo má nejmíň; kdo se vrátí bez části, nějakou dostane
  function rebalance(S) {
    const cnt = new Int8Array(S.n);
    for (let z = 0; z < S.n; z++) if (S.in[S.own[z]]) cnt[S.own[z]]++;
    for (let z = 0; z < S.n; z++) {
      if (S.in[S.own[z]]) continue;
      let best = -1; for (let p = 0; p < S.n; p++) if (S.in[p] && (best < 0 || cnt[p] < cnt[best])) best = p;
      if (best < 0) return;
      S.own[z] = best; cnt[best]++;
    }
    for (let p = 0; p < S.n; p++) {
      if (!S.in[p] || cnt[p]) continue;
      let rich = -1; for (let q = 0; q < S.n; q++) if (cnt[q] >= 2 && (rich < 0 || cnt[q] > cnt[rich])) rich = q;
      if (rich < 0) continue;
      for (let z = S.n - 1; z >= 0; z--) if (S.own[z] === rich) { S.own[z] = p; cnt[rich]--; cnt[p]++; break; }
    }
  }
  function startShift(S, t) {
    S.st = 0; S.sc = 0; S.spawned = 0; S.nextO = 30; S.nextRot = ROT; S.lastVip = 0;
    // hvězdy podle toho, kolik objednávek za směnu přijde a co v průměru vynesou
    const rec = SHIFTS[S.shift].rec; let avg = 0; for (const r of rec) avg += REC[r].v; avg = (avg / rec.length | 0) + 6;
    const exp = 2 + ((SHIFT - 150) / interval(S) | 0), k = [25, 50, 75];
    for (let i = 0; i < 3; i++) S.thr[i] = Math.max(10, Math.round((exp * avg * k[i]) / 500) * 5);
    void t;
  }

  // ── pravidla políček ──
  const T = (S, i) => String.fromCharCode(S.ct[i]);
  function peek(S, i) {
    const ty = T(S, i);
    if (ty >= '0' && ty <= '7') return (+ty) * 4;
    if (ty === 'p') return PLATE;
    if (ty === 'o') return potResult(S, i);
    if (ty === 'h') return -1;
    return S.cv[i];
  }
  function potResult(S, i) {
    const m = S.cv[i]; if (m <= 0 || S.cp[i] < POT_T) return -1;
    const burnt = S.cp[i] >= POT_T + POT_BURN ? 1 : 0;
    return (m === 4 ? 30 : 34) + burnt;
  }
  function take(S, i) {
    const ty = T(S, i);
    if ((ty >= '0' && ty <= '7') || ty === 'p' || ty === 'h') return;
    S.cv[i] = ty === 'o' ? 0 : -1; S.cp[i] = 0;
  }
  // položí v na políčko i; false = nejde
  function put(S, i, v, t, p) {
    const ty = T(S, i), cur = S.cv[i];
    if (ty >= '0' && ty <= '7') return v === (+ty) * 4; // syrovou surovinu vrátit do bedny
    if (ty === 'p') return v === PLATE;
    if (ty === 'h') return isPlate(v) && serve(S, v, t, i, p);
    if (ty === 'b') { if (cur >= 0 || isPlate(v) || stOf(v) || ingOf(v) > 3) return false; S.cv[i] = v; S.cp[i] = 0; return true; }
    if (ty === 'f') { if (cur >= 0 || S.cf[i] || FRY[v] === undefined) return false; S.cv[i] = v; S.cp[i] = 0; return true; }
    if (ty === 'o') {
      const b = POT_IN[v], m = cur < 0 ? 0 : cur; if (!b || m === 3 || m === 4) return false;
      if (b === 4 ? m !== 0 : (m & 4) || (m & b)) return false;
      S.cv[i] = m | b; S.cp[i] = 0; return true;
    }
    // linka
    if (cur < 0) { S.cv[i] = v; S.cp[i] = 0; S.cl[i] = t; return true; }
    if (isPlate(cur) && !isPlate(v)) { const b = compBit(v); if (b < 0 || (cur & (1 << b))) return false; S.cv[i] = cur | (1 << b); S.cl[i] = t; return true; }
    if (isPlate(v) && !isPlate(cur)) { const b = compBit(cur); if (b < 0 || (v & (1 << b))) return false; S.cv[i] = v | (1 << b); S.cl[i] = t; return true; }
    return false;
  }
  function serve(S, v, t, i, p) {
    const m = v - PLATE; let best = -1;
    for (let k = 0; k < MAXO; k++) if (S.oR[k] >= 0 && REC[S.oR[k]].m === m && (best < 0 || S.oT0[k] < S.oT0[best])) best = k;
    if (best < 0) { S.rejT[p] = t; return false; }
    const r = REC[S.oR[best]], life = S.oDl[best] - S.oT0[best], left = Math.max(0, S.oDl[best] - t);
    let pts = r.v + Math.round((10 * left) / life) * (rush(S) ? 2 : 1);
    if (S.oV[best]) pts *= 3;
    S.sc += pts; S.score += pts; S.served++; S.oR[best] = -1;
    S.srvT = t; S.srvPts = pts; S.srvR = REC.indexOf(r); S.srvZ = (i / CELLS) | 0;
    return true;
  }
  function freeCounter(S, z, near) {
    let best = -1, bd = 99;
    for (let c = CELLS - 1; c >= 0; c--) {
      const i = z * CELLS + c; if (T(S, i) !== '.' || S.cv[i] >= 0) continue;
      const d = near < 0 ? 0 : Math.abs((c % COLS) - (near % COLS)) + Math.abs(((c / COLS) | 0) - ((near / COLS) | 0));
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  function fly(S, v, from, c, to, t, p, b) {
    for (let k = 0; k < MAXF; k++) if (S.flT[k] < 0) { S.flV[k] = v; S.flS[k] = from; S.flC[k] = c; S.flZ[k] = to; S.flT[k] = t + FLY; S.flP[k] = p; S.flB[k] = b; return true; }
    return false;
  }

  function command(S, p, op, t) {
    const k = op[0];
    if (k === 'n') { S.pingI[p] = +op[1]; S.pingT[p] = t; return; }
    if (S.ph !== 1) return;
    const z = +op[1], c = parseInt(op[2], 36);
    if (z >= S.n || c >= CELLS || S.own[z] !== p) return;
    const i = z * CELLS + c, ty = T(S, i);
    if (k === 'k') { // ťuknutí
      if (ty === 'b' && S.cv[i] >= 0 && !stOf(S.cv[i])) { if (++S.cp[i] >= CHOP) { S.cv[i] |= 1; S.cp[i] = 0; } }
      else if (ty === 'f' && S.cf[i]) S.cf[i]--;
      else if ((ty >= '0' && ty <= '7') || ty === 'p') { const j = freeCounter(S, z, c); if (j >= 0) { S.cv[j] = peek(S, i); S.cl[j] = t; } }
      return;
    }
    if (k === 'x') { if (peek(S, i) >= 0 || (ty === 'o' && S.cv[i] > 0)) take(S, i); return; }
    const v = peek(S, i); if (v < 0) return;
    if (k === 's') { const z2 = +op[3]; if (z2 >= S.n || z2 === z) return; if (fly(S, v, z, c, z2, t, p, 0)) take(S, i); return; }
    if (k === 'm') {
      const z2 = +op[3], c2 = parseInt(op[4], 36); if (z2 >= S.n || c2 >= CELLS || S.own[z2] !== p) return;
      const j = z2 * CELLS + c2; if (j === i) return;
      if (put(S, j, v, t, p)) take(S, i);
    }
  }

  function spawnOrder(S, t) {
    let open = 0, vip = 0; for (let k = 0; k < MAXO; k++) if (S.oR[k] >= 0) { open++; vip += S.oV[k]; }
    if (open >= Math.min(MAXO, live(S) + 1)) return;
    const rec = SHIFTS[S.shift].rec; let r;
    [S.rs, r] = F.rnd(S.rs);
    let ri = rec[r % rec.length];
    // jídlo z nové směny se ukáže hned na začátku
    if (S.shift && S.spawned === 1) ri = S.shift === 1 ? 4 : 6;
    const slot = S.oR.indexOf(-1); if (slot < 0) return;
    [S.rs, r] = F.rnd(S.rs);
    const v = S.shift === 2 && S.st > 900 && !vip && S.st - S.lastVip > 900 && r % 100 < 25 ? 1 : 0;
    const life = (REC[ri].life + (live(S) <= 2 ? 10 : 0) - (v ? 10 : 0)) * 30;
    S.oR[slot] = ri; S.oT0[slot] = t; S.oDl[slot] = t + life; S.oV[slot] = v; S.oId[slot] = ++S.oSeq; S.spawned++;
    if (v) S.lastVip = S.st;
  }

  function step(S, inp, t) {
    if (S.over >= 0) return;
    let changed = false;
    for (let p = 0; p < S.n; p++) {
      if (inp[p] === null) { if (S.in[p]) { S.in[p] = 0; changed = true; } continue; }
      if (inp[p] && inp[p] !== NEUTRAL && !S.in[p]) { S.in[p] = 1; changed = true; }
    }
    if (changed) rebalance(S);
    if (!live(S)) { S.over = t; return; }
    for (let p = 0; p < S.n; p++) { const v = inp[p]; if (v && S.in[p] && v.c !== S.lc[p]) { S.lc[p] = v.c; if (v.op) command(S, p, v.op, t); } }
    if (S.ph === 0) { if (++S.t0 >= INTRO) { S.ph = 1; S.t0 = 0; startShift(S, t); } return; }
    S.st++;
    // pánve a hrnce
    const bt = burnT(S);
    for (let i = 0; i < S.n * CELLS; i++) {
      const ty = S.ct[i];
      if (ty === 102) { // f
        const v = S.cv[i]; if (v < 0) continue;
        const s = stOf(v); if (s === 3 && !S.shift) continue;
        S.cp[i]++;
        if (S.cp[i] === COOK && FRY[v] !== undefined) S.cv[i] = FRY[v];
        else if (S.cp[i] === COOK + bt && s === 2) S.cv[i] = v + 1;
        else if (S.cp[i] >= COOK + bt + FIRE_AFTER && s === 3) { S.cv[i] = -1; S.cp[i] = 0; S.cf[i] = FIRE_TAPS; S.fireT = t; }
      } else if (ty === 111) { // o
        const m = S.cv[i]; if ((m === 3 || m === 4) && S.cp[i] < POT_T + POT_BURN) S.cp[i]++;
      }
    }
    // lety mezi mobily
    for (let k = 0; k < MAXF; k++) {
      if (S.flT[k] < 0 || S.flT[k] > t) continue;
      const z = S.flZ[k], j = freeCounter(S, z, -1);
      if (j >= 0) { S.cv[j] = S.flV[k]; S.cp[j] = 0; S.cl[j] = t; S.flT[k] = -1; }
      else if (!S.flB[k]) { const back = S.flS[k]; S.flS[k] = z; S.flZ[k] = back; S.flC[k] = -1; S.flT[k] = t + FLY; S.flB[k] = 1; }
      else { S.flT[k] = -1; S.lostT = t; }
    }
    // objednávky
    for (let k = 0; k < MAXO; k++) if (S.oR[k] >= 0 && t >= S.oDl[k]) { S.oR[k] = -1; S.sc = Math.max(0, S.sc - 10); S.score = Math.max(0, S.score - 10); S.missed++; S.missT = t; }
    let open = 0; for (let k = 0; k < MAXO; k++) if (S.oR[k] >= 0) open++;
    if (!open && S.nextO - S.st > 90) S.nextO = S.st + 90; // prázdná kuchyně nečeká dlouho
    if (S.st >= S.nextO && S.st < SHIFT - 60) { spawnOrder(S, t); S.nextO = S.st + (S.spawned < 2 ? 120 : interval(S)); }
    // třetí směna: části kuchyně se točí mezi hráči
    if (S.shift === 2 && S.st >= S.nextRot && S.st < SHIFT - 150) {
      const A = []; for (let p = 0; p < S.n; p++) if (S.in[p]) A.push(p);
      if (A.length > 1) for (let z = 0; z < S.n; z++) { const a = A.indexOf(S.own[z]); S.own[z] = A[(a + 1) % A.length]; }
      S.rotT = t; S.nextRot += ROT;
    }
    if (S.st >= SHIFT) {
      let k = 0; while (k < 3 && S.sc >= S.thr[k]) k++;
      S.stars[S.shift] = k;
      if (S.shift >= 1 && !k) { S.closed = 1; S.over = t; return; }
      if (S.shift === 2) { S.won = 1; S.over = t; return; }
      S.shift++; S.ph = 0; S.t0 = 0; layout(S);
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const ARRAYS = ['in', 'lc', 'own', 'ct', 'cv', 'cp', 'cf', 'cl', 'flV', 'flZ', 'flS', 'flC', 'flT', 'flP', 'flB', 'oR', 'oT0', 'oDl', 'oV', 'oId', 'pingI', 'pingT', 'rejT', 'stars', 'thr'];
  function clone(S) { const o = { ...S }; for (const k of ARRAYS) o[k] = S[k].slice(); return o; }
  const OP_RE = /^(?:m[0-3][0-9ab][0-3][0-9ab]|s[0-3][0-9ab][0-3]|[xk][0-3][0-9ab]|n[0-7])$/;
  const spec = {
    init, step, endTick, neutral: NEUTRAL, clone,
    encode: v => `${v.c.toString(36)}.${v.op}`,
    decode: s => { const m = /^([0-9a-z]{1,2})\.(.*)$/.exec(s); if (!m || (m[2] && !OP_RE.test(m[2]))) return undefined; return { c: parseInt(m[1], 36), op: m[2] }; },
  };
  const _hash = S => ({ score: S.score, sc: S.sc, shift: S.shift, ph: S.ph, st: S.st, over: S.over, own: Array.from(S.own), cv: Array.from(S.cv), cp: Array.from(S.cp), cf: Array.from(S.cf), oR: Array.from(S.oR), flT: Array.from(S.flT) });

  // ── Kreslení jídla (obrázky do mezipaměti, žádné přechody v každém snímku) ──
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  function emo(g, ch, x, y, s) { g.font = `${s}px ${EMOJI_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ch, x, y + s * 0.06); }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  // vlastní tvary (střed 0,0, velikost s)
  const SHAPE = {
    bunTop(g, s) { g.fillStyle = '#e09a47'; g.beginPath(); g.ellipse(0, 0.04 * s, 0.42 * s, 0.3 * s, 0, Math.PI, 0); g.closePath(); g.fill(); g.fillStyle = '#f4c27d'; g.beginPath(); g.ellipse(-0.1 * s, -0.12 * s, 0.18 * s, 0.08 * s, -0.3, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff4dc'; for (const [x, y] of [[-0.2, -0.08], [0.05, -0.17], [0.2, -0.05], [-0.02, -0.02], [0.12, -0.12]]) { g.beginPath(); g.ellipse(x * s, y * s, 0.028 * s, 0.016 * s, 0.5, 0, 7); g.fill(); } },
    bunBot(g, s) { g.fillStyle = '#d88d3e'; rr(g, -0.4 * s, -0.07 * s, 0.8 * s, 0.15 * s, 0.07 * s); g.fill(); },
    bun(g, s) { SHAPE.bunTop(g, s); g.save(); g.translate(0, 0.17 * s); SHAPE.bunBot(g, s); g.restore(); },
    patty(g, s, burnt) { g.fillStyle = burnt ? '#2a1a12' : '#6b3a1e'; rr(g, -0.4 * s, -0.1 * s, 0.8 * s, 0.2 * s, 0.09 * s); g.fill(); g.strokeStyle = burnt ? '#120a06' : '#3d1f0e'; g.lineWidth = 0.03 * s; for (const x of [-0.2, 0, 0.2]) { g.beginPath(); g.moveTo((x - 0.05) * s, -0.06 * s); g.lineTo((x + 0.05) * s, 0.06 * s); g.stroke(); } },
    pattyBig(g, s, burnt) { g.fillStyle = burnt ? '#2a1a12' : '#6b3a1e'; g.beginPath(); g.ellipse(0, 0, 0.36 * s, 0.26 * s, 0, 0, 7); g.fill(); g.strokeStyle = burnt ? '#120a06' : '#3d1f0e'; g.lineWidth = 0.035 * s; for (const x of [-0.16, 0, 0.16]) { g.beginPath(); g.moveTo((x - 0.08) * s, -0.14 * s); g.lineTo((x + 0.08) * s, 0.14 * s); g.stroke(); } },
    cheese(g, s) { g.fillStyle = '#ffc93c'; g.beginPath(); g.moveTo(-0.38 * s, -0.06 * s); g.lineTo(0.38 * s, -0.06 * s); g.lineTo(0.38 * s, 0.03 * s); g.lineTo(0.2 * s, 0.03 * s); g.lineTo(0.14 * s, 0.12 * s); g.lineTo(0.08 * s, 0.03 * s); g.lineTo(-0.38 * s, 0.03 * s); g.closePath(); g.fill(); },
    lettuce(g, s) { g.fillStyle = '#5fd35a'; g.beginPath(); g.moveTo(-0.42 * s, 0); for (let k = 0; k <= 8; k++) g.quadraticCurveTo((-0.42 + k * 0.105 - 0.05) * s, (k % 2 ? 0.1 : -0.06) * s, (-0.42 + k * 0.105) * s, 0.02 * s); g.lineTo(0.42 * s, -0.05 * s); g.lineTo(-0.42 * s, -0.05 * s); g.closePath(); g.fill(); },
    sausage(g, s, st) { const c = st === 3 ? '#2b1712' : st === 2 ? '#c4553a' : '#f0a0a0'; g.save(); g.rotate(-0.35); g.fillStyle = c; rr(g, -0.4 * s, -0.11 * s, 0.8 * s, 0.22 * s, 0.11 * s); g.fill(); g.fillStyle = '#ffffff40'; rr(g, -0.3 * s, -0.08 * s, 0.5 * s, 0.05 * s, 0.025 * s); g.fill(); if (st === 2) { g.strokeStyle = '#7a2a18'; g.lineWidth = 0.03 * s; for (const x of [-0.18, 0, 0.18]) { g.beginPath(); g.moveTo(x * s, -0.1 * s); g.lineTo((x + 0.06) * s, 0.1 * s); g.stroke(); } } g.restore(); },
    smazak(g, s, burnt) { g.save(); g.rotate(-0.15); g.fillStyle = burnt ? '#2a1a10' : '#e2962f'; rr(g, -0.34 * s, -0.22 * s, 0.68 * s, 0.44 * s, 0.12 * s); g.fill(); g.fillStyle = burnt ? '#1a0f08' : '#f7c463'; for (let k = 0; k < 14; k++) { const a = k * 2.39, r = 0.06 + (k % 5) * 0.045; g.fillRect(Math.cos(a) * r * s * 1.5 - 0.015 * s, Math.sin(a) * r * s - 0.015 * s, 0.03 * s, 0.03 * s); } g.restore(); },
    sticks(g, s) { g.fillStyle = '#f6e3a1'; g.strokeStyle = '#c9a85a'; g.lineWidth = 0.02 * s; for (let k = 0; k < 6; k++) { g.save(); g.translate((-0.24 + k * 0.1) * s, (k % 2 ? 0.05 : -0.04) * s); g.rotate(-0.5 + k * 0.17); rr(g, -0.035 * s, -0.22 * s, 0.07 * s, 0.44 * s, 0.02 * s); g.fill(); g.stroke(); g.restore(); } },
  };
  const sprites = new Map();
  // obrázek položky (bez talíře) o velikosti px
  function itemSprite(v, px) {
    const key = v + '|' + px; if (sprites.has(key)) return sprites.get(key);
    const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'); g.translate(px / 2, px / 2);
    const ing = ingOf(v), st = stOf(v), s = px;
    if (ing === 6) { SHAPE.bun(g, s * 0.95); }
    else if (ing === 7) SHAPE.sausage(g, s, st);
    else if (ing === 4 && st >= 2) SHAPE.pattyBig(g, s, st === 3);
    else if (ing === 5 && st >= 2) SHAPE.smazak(g, s, st === 3);
    else if (ing === 3 && st === 1) SHAPE.sticks(g, s);
    else if (ing === 3 && st >= 2) { emo(g, '🍟', 0, 0, s * 0.7); }
    else if (st === 1) { // nakrájené: tři kousky
      for (const [x, y, r] of [[-0.17, 0.1, -0.4], [0.17, 0.08, 0.5], [0, -0.13, 0.1]]) { g.save(); g.translate(x * s, y * s); g.rotate(r); emo(g, ING[ing].e, 0, 0, s * 0.42); g.restore(); }
      g.strokeStyle = '#ffffffcc'; g.lineWidth = s * 0.025; g.beginPath(); g.moveTo(-0.32 * s, 0.32 * s); g.lineTo(0.32 * s, -0.32 * s); g.stroke();
    } else emo(g, ING[ing].e, 0, 0, s * 0.7);
    if (st === 3 && (ing === 3 || ing === 8)) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = '#1b0f08d8'; g.fillRect(-s / 2, -s / 2, s, s); g.globalCompositeOperation = 'source-over'; }
    sprites.set(key, c); return c;
  }
  // talíř s tím, co na něm je; bulka skládá burger po vrstvách
  function plateSprite(v, px) {
    const key = 'P' + v + '|' + px; if (sprites.has(key)) return sprites.get(key);
    const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d'), s = px; g.translate(px / 2, px / 2);
    g.fillStyle = '#00000040'; g.beginPath(); g.ellipse(0, 0.06 * s, 0.46 * s, 0.34 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#f2f0ff'; g.beginPath(); g.ellipse(0, 0.02 * s, 0.46 * s, 0.34 * s, 0, 0, 7); g.fill();
    g.fillStyle = '#d9d5f2'; g.beginPath(); g.ellipse(0, 0.02 * s, 0.33 * s, 0.24 * s, 0, 0, 7); g.fill();
    const m = v - PLATE, has = b => (m >> b) & 1;
    const done = REC.some(r => r.m === m);
    if (has(6) && has(7)) { // párek v rohlíku
      g.save(); g.translate(0, 0.02 * s); g.fillStyle = '#e09a47'; rr(g, -0.36 * s, -0.04 * s, 0.72 * s, 0.17 * s, 0.08 * s); g.fill(); SHAPE.sausage(g, s * 0.9, 2); g.fillStyle = '#ffd33d'; g.fillRect(-0.22 * s, -0.04 * s, 0.44 * s, 0.025 * s); g.restore();
    } else if (has(6)) { // burger
      const layers = []; if (has(3)) layers.push('patty'); if (has(4)) layers.push('cheese'); if (has(1)) layers.push('lettuce');
      const k = 0.62, h = 0.07 * layers.length; let y = 0.12 * s + (h * s) / 2;
      g.save(); g.translate(0, y); SHAPE.bunBot(g, s * k); g.restore(); y -= 0.07 * s;
      for (const l of layers) { g.save(); g.translate(0, y); SHAPE[l](g, s * k); g.restore(); y -= 0.075 * s; }
      g.save(); g.translate(0, y - 0.02 * s); SHAPE.bunTop(g, s * k); g.restore();
      // ostatní složky vedle
      let x = 0.3; for (const b of [0, 2, 5, 8]) if (has(b)) { g.drawImage(itemSprite(COMP[b], Math.round(s * 0.34)), (x - 0.17) * s, -0.05 * s, s * 0.34, s * 0.34); x -= 0.12; }
    } else {
      const bits = []; for (let b = 0; b < COMP.length; b++) if (has(b)) bits.push(b);
      const pos = bits.length === 1 ? [[0, 0]] : bits.length === 2 ? [[-0.15, 0], [0.15, 0]] : [[-0.17, 0.05], [0.17, 0.05], [0, -0.1], [0, 0.12]];
      bits.forEach((b, k) => { const [x, y] = pos[k] || [0, 0], z = bits.length === 1 ? 0.6 : 0.42; g.drawImage(itemSprite(COMP[b], Math.round(s * z)), (x - z / 2) * s, (y - z / 2 + 0.02) * s, s * z, s * z); });
    }
    if (done) { g.strokeStyle = '#7dff9b'; g.lineWidth = 0.03 * s; g.beginPath(); g.ellipse(0, 0.02 * s, 0.47 * s, 0.35 * s, 0, 0, 7); g.stroke(); }
    sprites.set(key, c); return c;
  }
  const spriteOf = (v, px) => (isPlate(v) ? plateSprite(v, px) : itemSprite(v, px));
  const urls = new Map();
  function iconUrl(v) { if (!urls.has(v)) urls.set(v, spriteOf(v, 64).toDataURL()); return urls.get(v); }
  const itemName = v => {
    if (isPlate(v)) { const r = REC.find(x => x.m === v - PLATE); return r ? L(...r.n) : L('talíř', 'plate'); }
    const b = compBit(v); if (b >= 0) return L(...COMP_N[b]);
    const n = L(...ING[ingOf(v)].n); return stOf(v) === 3 ? L(`spálené (${n})`, `burnt ${n}`) : n;
  };

  // ── Hra v prohlížeči ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const sopt = { reserve: 300 }, st = KitAction.stage(el, W, H, sopt);
    const cols = net.players.map(p => KitLive.colorOf(net, p.id)), esc = KitLive.esc, nick = p => esc((net.players[p] || {}).nick || '?');
    st.cv.classList.add('kc-field');
    st.hud.innerHTML = `<div class="kc-hud"><div class="kc-top"><div class="kc-shift"><span id="kcShift"></span><b id="kcTime">2:00</b></div>
      <div class="kc-goal"><div class="kc-bar"><i id="kcBar"></i><em style="left:0"></em><em></em><em></em></div><b id="kcScore">0</b></div></div>
      <div class="kc-orders" id="kcOrders"></div></div>`;
    st.foot.innerHTML = `<div class="kc-foot"><div class="kc-zone"><span>${L('Tvoje část kuchyně', 'Your part of the kitchen')}</span><div id="kcTabs"></div></div><div class="kc-toast" id="kcToast"></div></div>`;
    const $ = s => el.querySelector(s);
    const ordersEl = $('#kcOrders'), tabsEl = $('#kcTabs'), toastEl = $('#kcToast');
    const refit = () => { const top = st.wrap.getBoundingClientRect().top + scrollY; sopt.reserve = Math.ceil(top + st.foot.offsetHeight + 24); st.fit(); bgKey = ''; };
    addEventListener('resize', refit);
    let vz = -1, bg = null, bgKey = '', ordKey = '', tabKey = '', hudKey = '', ended = false, fitted = false, toastT = 0;
    const seen = { srv: -99, miss: -99, lost: -99, fire: -99, rot: -99, rej: -99, ping: new Int32Array(net.players.length).fill(-999) };
    const parts = [];
    const me = () => game.me;
    // příkazy: fronta, nejvýš jeden za 90 ms (čítač odliší stejné příkazy za sebou)
    const cmdQ = []; let cnt = 0, lastCmdAt = 0;
    function cmd(op) { cmdQ.push(op); flush(); }
    function flush() {
      const now = performance.now();
      if (!cmdQ.length || now - lastCmdAt < 90 || me() < 0) return;
      cnt = (cnt % 1295) + 1; lastCmdAt = now;
      game.setInput({ c: cnt, op: cmdQ.shift() });
    }
    function toast(html, cls) { toastEl.innerHTML = html; toastEl.className = `kc-toast show ${cls || ''}`; toastT = performance.now(); }
    const myZones = S => { const a = []; for (let z = 0; z < S.n; z++) if (S.own[z] === me()) a.push(z); return a; };
    const zoneName = (S, z) => L(...LAYOUT[S.shift][S.n - 2][z].n);

    // ── geometrie ──
    const cellX = c => GX + (c % COLS) * PX, cellY = c => GY + ((c / COLS) | 0) * PY;
    function portals(S) {
      const others = []; for (let z = 0; z < S.n; z++) if (z !== vz) others.push(z);
      const tw = 64, gap = 6, w = (W - 16 - tw - gap * others.length) / Math.max(1, others.length);
      const out = others.map((z, k) => ({ z, x: 8 + k * (w + gap), w }));
      out.push({ z: -1, x: W - 8 - tw, w: tw });
      return out;
    }
    function hit(S, lx, ly) {
      if (ly >= STRIP_Y - 14) { let best = null, bd = 1e9; for (const p of portals(S)) { const d = lx < p.x ? p.x - lx : lx > p.x + p.w ? lx - p.x - p.w : 0; if (d < bd) { bd = d; best = p; } } return best ? { portal: best.z } : null; }
      for (let c = 0; c < CELLS; c++) { const x = cellX(c), y = cellY(c); if (lx >= x - 3 && lx <= x + CW + 3 && ly >= y - 3 && ly <= y + CH + 3) return { c }; }
      return null;
    }
    const toLocal = e => { const r = st.cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H, r.width / W]; };

    // ── ovládání: táhni a pusť, švihni dolů k okénku spoluhráče, ťukni ──
    let drag = null; const pend = [], chopFx = new Map();
    st.cv.style.touchAction = 'none';
    st.cv.addEventListener('pointerdown', e => {
      const S = game.state; if (drag || me() < 0 || S.ph !== 1 || vz < 0 || S.own[vz] !== me()) return;
      const [lx, ly] = toLocal(e), h = hit(S, lx, ly); if (!h || h.portal !== undefined) return;
      const i = vz * CELLS + h.c;
      drag = { id: e.pointerId, c: h.c, x0: lx, y0: ly, x: lx, y: ly, v: peek(S, i), moved: false, hist: [[performance.now(), e.clientX, e.clientY]] };
      try { st.cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
      e.preventDefault();
    });
    st.cv.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const [lx, ly, k] = toLocal(e); drag.x = lx; drag.y = ly;
      if (!drag.moved && Math.hypot(lx - drag.x0, ly - drag.y0) * k > 10) drag.moved = true;
      drag.hist.push([performance.now(), e.clientX, e.clientY]); if (drag.hist.length > 8) drag.hist.shift();
    });
    const end = e => {
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag; drag = null; const S = game.state; if (vz < 0 || S.own[vz] !== me()) return;
      const [lx, ly, k] = toLocal(e), z = vz, c36 = d.c.toString(36);
      if (e.type === 'pointercancel') return;
      if (!d.moved) { // ťuknutí
        const ty = T(S, z * CELLS + d.c);
        if (ty === 'b' && d.v >= 0 && !stOf(d.v)) { chopFx.set(d.c, performance.now()); api.sound('tap'); KitTouch.buzz(10); }
        else if (ty === 'f' && S.cf[z * CELLS + d.c]) { chopFx.set(d.c, performance.now()); api.sound('erase'); KitTouch.buzz(15); }
        else if ((ty >= '0' && ty <= '7') || ty === 'p') { api.sound('soft'); KitTouch.buzz(8); }
        else return;
        cmd(`k${z}${c36}`); return;
      }
      if (d.v < 0) return;
      // švih: rychlý pohyb dolů = dopočítat, kam by prst doletěl
      let tx = lx, ty2 = ly;
      const h0 = d.hist[0], h1 = d.hist[d.hist.length - 1], dt = h1[0] - h0[0];
      if (dt > 0 && dt < 220) {
        const vx = (h1[1] - h0[1]) / dt, vy = (h1[2] - h0[2]) / dt, sp = Math.hypot(vx, vy);
        if (sp > 0.8 && vy > Math.abs(vx) * 0.6 && ly < STRIP_Y - 14) { const dy = STRIP_Y + 30 - ly; tx = F.clamp(lx + (vx / vy) * dy, 0, W); ty2 = STRIP_Y + 30; }
      }
      void k;
      const h = hit(S, tx, ty2); if (!h) return;
      if (h.portal === -1) { cmd(`x${z}${c36}`); pend.push({ c: d.c, v: d.v, at: performance.now(), to: 'x', x: tx, y: ty2 }); api.sound('erase'); KitTouch.buzz(10); return; }
      if (h.portal !== undefined) { cmd(`s${z}${c36}${h.portal}`); pend.push({ c: d.c, v: d.v, at: performance.now(), to: 's', z2: h.portal, x: tx, y: ty2 }); api.sound('line'); KitTouch.buzz(18); return; }
      if (h.c === d.c) return;
      cmd(`m${z}${c36}${z}${h.c.toString(36)}`); pend.push({ c: d.c, v: d.v, at: performance.now(), to: 'm', c2: h.c }); api.sound('place'); KitTouch.buzz(8);
    };
    st.cv.addEventListener('pointerup', end); st.cv.addEventListener('pointercancel', end);
    // ťuknutí na složku v objednávce = „potřebuju tohle!“ (rozbliká bednu u toho, kdo ji má)
    ordersEl.addEventListener('click', e => { const b = e.target.closest('[data-ing]'); if (!b || me() < 0) return; for (const i of b.dataset.ing.split(',')) cmd(`n${i}`); api.sound('ui'); KitTouch.buzz(10); b.classList.remove('pinged'); void b.offsetWidth; b.classList.add('pinged'); });
    tabsEl.addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; vz = +b.dataset.z; bgKey = ''; tabKey = ''; api.sound('ui'); });

    // ── statické pozadí části kuchyně ──
    function drawBg(S) {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height;
      const g = c.getContext('2d'), k = st.scale; g.scale(k, k);
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#1d1438'); gr.addColorStop(1, '#100a24'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      // dlaždičky na zdi
      g.strokeStyle = '#ffffff08'; g.lineWidth = 1; for (let y = 0; y < STRIP_Y; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      for (let c2 = 0; c2 < CELLS; c2++) {
        const x = cellX(c2), y = cellY(c2), ty = T(S, vz * CELLS + c2);
        // deska linky
        g.fillStyle = '#00000055'; rr(g, x, y + 4, CW, CH, 14); g.fill();
        const top = ty === '.' ? ['#3b2f63', '#2c2350'] : ty >= '0' && ty <= '7' ? ['#5a3b24', '#452c1a'] : ty === 'h' ? ['#1f5a4c', '#163f36'] : ['#3a3f5e', '#2a2e48'];
        const cg = g.createLinearGradient(0, y, 0, y + CH); cg.addColorStop(0, top[0]); cg.addColorStop(1, top[1]); g.fillStyle = cg; rr(g, x, y, CW, CH, 14); g.fill();
        g.strokeStyle = '#ffffff14'; g.lineWidth = 1.2; rr(g, x + 0.5, y + 0.5, CW - 1, CH - 1, 14); g.stroke();
        const cx = x + CW / 2, cy = y + CH / 2;
        g.fillStyle = '#ffffffa0'; g.font = '700 10px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        if (ty >= '0' && ty <= '7') {
          const ing = +ty; g.fillStyle = '#7a5232'; rr(g, x + 10, y + 26, CW - 20, CH - 34, 8); g.fill(); g.strokeStyle = '#2b1a0e'; g.lineWidth = 2; for (const yy of [y + 48, y + 70]) { g.beginPath(); g.moveTo(x + 12, yy); g.lineTo(x + CW - 12, yy); g.stroke(); }
          g.drawImage(itemSprite(ing * 4, 52), cx - 26, cy - 18, 52, 52);
          g.fillStyle = '#ffe3c4'; g.fillText(L(...ING[ing].n).toUpperCase(), cx, y + 17);
        } else if (ty === 'b') {
          g.fillStyle = '#c98b4f'; rr(g, x + 12, y + 18, CW - 24, CH - 30, 10); g.fill(); g.fillStyle = '#b07640'; rr(g, x + 12, y + CH - 20, CW - 24, 8, 4); g.fill();
          g.fillStyle = '#ffffff22'; for (let k2 = 0; k2 < 4; k2++) g.fillRect(x + 20, y + 28 + k2 * 12, CW - 40, 1.5);
          g.fillStyle = '#ffffffa0'; g.fillText(L('PRKÉNKO', 'BOARD'), cx, y + 13);
        } else if (ty === 'f') {
          g.fillStyle = '#15131f'; g.beginPath(); g.arc(cx, cy + 8, 30, 0, 7); g.fill(); g.strokeStyle = '#4a4766'; g.lineWidth = 4; g.stroke();
          g.fillStyle = '#4a4766'; rr(g, cx + 30, cy + 5, 22, 7, 3); g.fill();
          g.fillStyle = '#ffffffa0'; g.fillText(L('PÁNEV', 'PAN'), cx, y + 13);
        } else if (ty === 'o') {
          g.fillStyle = '#8c93b8'; rr(g, cx - 38, cy - 16, 76, 50, 12); g.fill(); g.fillStyle = '#6b7194'; rr(g, cx - 46, cy - 12, 10, 8, 3); g.fill(); rr(g, cx + 36, cy - 12, 10, 8, 3); g.fill();
          g.fillStyle = '#20253f'; g.beginPath(); g.ellipse(cx, cy - 16, 38, 9, 0, 0, 7); g.fill();
          g.fillStyle = '#ffffffa0'; g.fillText(L('HRNEC', 'POT'), cx, y + 13);
        } else if (ty === 'p') {
          for (let k2 = 0; k2 < 4; k2++) { g.fillStyle = k2 === 3 ? '#f2f0ff' : '#c9c5e6'; g.beginPath(); g.ellipse(cx, cy + 22 - k2 * 7, 38, 13, 0, 0, 7); g.fill(); g.strokeStyle = '#8f8ab8'; g.lineWidth = 1; g.stroke(); }
          g.fillStyle = '#ffffffa0'; g.fillText(L('TALÍŘE', 'PLATES'), cx, y + 13);
        } else if (ty === 'h') {
          g.fillStyle = '#0b2c25'; rr(g, x + 10, y + 22, CW - 20, CH - 30, 10); g.fill();
          g.fillStyle = '#ffd166'; g.beginPath(); g.arc(cx, cy + 12, 16, Math.PI, 0); g.fill(); g.fillRect(cx - 21, cy + 12, 42, 4); g.beginPath(); g.arc(cx, cy - 6, 3, 0, 7); g.fill();
          g.fillStyle = '#7dff9b'; g.font = '800 12px Unbounded,sans-serif'; g.fillText(L('VÝDEJ', 'PASS'), cx, y + 15);
        }
      }
      // lišta dole
      g.fillStyle = '#0b0718'; rr(g, 4, STRIP_Y - 4, W - 8, STRIP_H + 4, 16); g.fill();
      return c;
    }

    // ── kreslení každý snímek ──
    function drawItem(g, v, x, y, s, a) { if (a != null) g.globalAlpha = a; g.drawImage(spriteOf(v, Math.round(s * st.scale)), x - s / 2, y - s / 2, s, s); g.globalAlpha = 1; }
    function bin(g, x, y, on) { g.fillStyle = on ? '#ff8ba0' : '#8d88b0'; rr(g, x - 11, y - 9, 22, 4, 2); g.fill(); g.fillRect(x - 4, y - 12, 8, 3); g.beginPath(); g.moveTo(x - 9, y - 4); g.lineTo(x + 9, y - 4); g.lineTo(x + 7, y + 13); g.lineTo(x - 7, y + 13); g.closePath(); g.fill(); g.fillStyle = '#0b0718'; for (const dx of [-4, 0, 4]) g.fillRect(x + dx - 1, y, 2, 9); }
    function ring(g, x, y, r, f, col, w) { g.strokeStyle = '#00000080'; g.lineWidth = w + 2; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, f)); g.stroke(); }
    function paint(S, Tk) {
      const g = st.ctx, k = st.scale, now = performance.now();
      const key = `${S.shift}|${vz}|${st.cv.width}|${S.n}`;
      if (key !== bgKey) { bgKey = key; bg = drawBg(S); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(k, 0, 0, k, 0, 0);
      const bt = burnT(S), pulse = (Math.sin(now / 130) + 1) / 2;
      for (let i = pend.length - 1; i >= 0; i--) if (now - pend[i].at > 450) pend.splice(i, 1);
      const hidden = new Set(pend.filter(p => p.to !== 'k').map(p => p.c));
      if (drag && drag.moved && drag.v >= 0) hidden.add(drag.c);
      for (let c = 0; c < CELLS; c++) {
        const i = vz * CELLS + c, ty = T(S, i), x = cellX(c), y = cellY(c), cx = x + CW / 2, cy = y + CH / 2, v = S.cv[i];
        if (ty >= '0' && ty <= '7') {
          // ping: někdo tuhle surovinu potřebuje
          for (let p = 0; p < S.n; p++) if (S.pingI[p] === +ty && Tk - S.pingT[p] < 120 && Tk - S.pingT[p] >= 0) { g.strokeStyle = cols[p]; g.lineWidth = 3 + pulse * 3; rr(g, x - 2, y - 2, CW + 4, CH + 4, 16); g.stroke(); g.fillStyle = cols[p]; g.font = '700 11px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText(`${(net.players[p] || {}).nick || ''}: ${L('potřebuju!', 'need it!')}`.slice(0, 22), cx, y + CH - 4); }
          continue;
        }
        if (ty === 'f') {
          if (S.cf[i]) { // oheň
            const fl = 1 + Math.sin(now / 90) * 0.08; g.fillStyle = `rgba(255,80,40,${0.25 + pulse * 0.25})`; rr(g, x, y, CW, CH, 14); g.fill();
            emo(g, '🔥', cx, cy + 2, 54 * fl); g.fillStyle = '#fff'; g.font = '800 12px Unbounded,sans-serif'; g.textAlign = 'center'; g.fillText(`${L('ŤUKEJ', 'TAP')} ×${S.cf[i]}`, cx, y + CH - 6);
            continue;
          }
          if (v < 0 || hidden.has(c)) continue;
          const s2 = stOf(v);
          const wob = s2 < 3 ? Math.sin(now / 70 + c) * 1.2 : 0;
          drawItem(g, v, cx + wob, cy + 8, 52);
          if (s2 < 2) ring(g, cx, cy + 8, 36, S.cp[i] / COOK, '#ffd166', 4);
          else if (s2 === 2) { const f = (S.cp[i] - COOK) / bt; ring(g, cx, cy + 8, 36, 1, f > 0.55 ? (pulse > 0.5 ? '#ff4f6d' : '#ff9f43') : '#7dff9b', 5); if (f > 0.55) { g.fillStyle = '#ff4f6d'; rr(g, cx - 40, y + 2, 80, 17, 8); g.fill(); g.fillStyle = '#fff'; g.font = '800 10px Unbounded,sans-serif'; g.textAlign = 'center'; g.fillText(L('PÁLÍ SE!', 'BURNING!'), cx, y + 14); } }
          else { g.fillStyle = '#bbb'; for (let q = 0; q < 3; q++) { const a = ((now / 900 + q / 3) % 1); g.globalAlpha = 0.5 * (1 - a); g.beginPath(); g.arc(cx - 10 + q * 10, cy - 10 - a * 30, 6 + a * 8, 0, 7); g.fill(); } g.globalAlpha = 1; }
          continue;
        }
        if (ty === 'o') {
          const m = v < 0 ? 0 : v, res = potResult(S, i);
          if (res >= 0 && !hidden.has(c)) { drawItem(g, res, cx, cy - 4, 54); if (stOf(res) === 2) { const f = (S.cp[i] - POT_T) / POT_BURN; ring(g, cx, cy, 40, 1, f > 0.6 ? (pulse > 0.5 ? '#ff4f6d' : '#ff9f43') : '#7dff9b', 4); } }
          else if (m) {
            let xx = cx - 24; for (const [b, it] of [[1, 1], [2, 9], [4, 28]]) if (m & b) { drawItem(g, it, xx + 12, cy - 22, 30); xx += 26; }
            if (m === 3 || m === 4) { ring(g, cx, cy, 40, S.cp[i] / POT_T, '#55f6ff', 4); g.fillStyle = '#ffffffaa'; for (let q = 0; q < 4; q++) { const a = (now / 600 + q / 4) % 1; g.beginPath(); g.arc(cx - 20 + q * 13, cy - 16 - a * 16, 3 * (1 - a) + 1, 0, 7); g.fill(); } }
            else { g.fillStyle = '#ffffffb0'; g.font = '600 10px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText(m & 4 ? '' : m === 1 ? L('+ cibule', '+ onion') : L('+ rajče', '+ tomato'), cx, y + CH - 6); }
          }
          continue;
        }
        if (ty === 'b') {
          if (v < 0 || hidden.has(c)) continue;
          const fx = chopFx.get(c), ago = fx ? now - fx : 1e9, sq = ago < 120 ? 1 - ago / 600 : 1;
          drawItem(g, v, cx, cy + 6, 58 * sq);
          if (!stOf(v)) { for (let q = 0; q < CHOP; q++) { g.fillStyle = q < S.cp[i] ? '#ffd166' : '#ffffff30'; g.beginPath(); g.arc(cx - (CHOP - 1) * 8 + q * 16, y + CH - 9, 4.5, 0, 7); g.fill(); } if (ago < 200) emo(g, '🔪', cx + 22, cy - 14 + (ago / 200) * 14, 26); }
          continue;
        }
        if (ty === '.' && v >= 0 && !hidden.has(c)) {
          const ago = Tk - S.cl[i], sc2 = ago >= 0 && ago < 8 ? 0.7 + (ago / 8) * 0.3 : 1;
          drawItem(g, v, cx, cy + 2, (isPlate(v) ? 84 : 62) * sc2);
          if (stOf(v) === 3 && !isPlate(v)) { g.fillStyle = '#ff9f43'; g.font = '700 10px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText(L('do koše', 'bin it'), cx, y + CH - 5); }
        }
        if (ty === 'h' && Tk - S.srvT < 40 && S.srvZ === vz) { g.fillStyle = `rgba(125,255,155,${0.4 * (1 - (Tk - S.srvT) / 40)})`; rr(g, x, y, CW, CH, 14); g.fill(); }
      }
      // čekající příkazy: položka už je tam, kam ji prst dal
      for (const p of pend) { const a = 1 - (now - p.at) / 450; if (p.to === 'm') drawItem(g, p.v, cellX(p.c2) + CW / 2, cellY(p.c2) + CH / 2, isPlate(p.v) ? 80 : 58, 0.85 * a + 0.15); else { const f = (now - p.at) / 450; drawItem(g, p.v, p.x, p.y + f * 60, 50 * (1 - f * 0.6), 1 - f); } }
      // lety: odlétající od nás a přilétající k nám
      for (let f = 0; f < MAXF; f++) {
        if (S.flT[f] < 0) continue;
        const prog = F.clamp(1 - (S.flT[f] - Tk) / FLY, 0, 1);
        if (S.flZ[f] === vz) { const pt = portals(S).find(q => q.z === S.flS[f]); const px = pt ? pt.x + pt.w / 2 : W / 2; const yy = STRIP_Y + 30 - prog * 60; g.strokeStyle = cols[S.flP[f]] || '#fff'; g.lineWidth = 4; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(px, STRIP_Y + STRIP_H); g.lineTo(px, yy); g.stroke(); g.globalAlpha = 1; drawItem(g, S.flV[f], px, yy, 48); }
      }
      // lišta: okénka ke spoluhráčům a koš
      const tgt = drag && drag.moved ? hit(S, drag.x, drag.y) : null;
      for (const p of portals(S)) {
        const on = tgt && tgt.portal === p.z, y0 = STRIP_Y + 2, hh = STRIP_H - 8;
        if (p.z < 0) { g.fillStyle = on ? '#ff4f6d55' : '#ffffff0d'; rr(g, p.x, y0, p.w, hh, 12); g.fill(); bin(g, p.x + p.w / 2, y0 + hh / 2 - 7, on); g.fillStyle = '#ffffff90'; g.font = '700 10px "Space Grotesk",sans-serif'; g.textAlign = 'center'; g.fillText(L('KOŠ', 'BIN'), p.x + p.w / 2, y0 + hh - 6); continue; }
        const o = S.own[p.z], col = cols[o] || '#888', mine = o === me();
        g.fillStyle = on ? col + '66' : col + '22'; rr(g, p.x, y0, p.w, hh, 12); g.fill(); g.strokeStyle = col; g.lineWidth = on ? 3 : 1.5; rr(g, p.x, y0, p.w, hh, 12); g.stroke();
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 12.5px "Space Grotesk",sans-serif';
        const nm = mine ? L('Ty', 'You') : (net.players[o] || {}).nick || '?';
        g.fillText((nm.length > 11 ? nm.slice(0, 10) + '…' : nm), p.x + p.w / 2, y0 + 24);
        g.fillStyle = '#ffffffa8'; g.font = '600 10.5px "Space Grotesk",sans-serif'; const zn = zoneName(S, p.z); g.fillText(zn.length > 16 ? zn.slice(0, 15) + '…' : zn, p.x + p.w / 2, y0 + 40);
        g.fillStyle = col; g.font = '700 14px sans-serif'; g.fillText('⇣', p.x + p.w / 2, y0 + hh - 2);
        // odlétající položka do tohoto okénka
        for (let f = 0; f < MAXF; f++) if (S.flT[f] >= 0 && S.flS[f] === vz && S.flZ[f] === p.z) { const prog = F.clamp(1 - (S.flT[f] - Tk) / FLY, 0, 1); drawItem(g, S.flV[f], p.x + p.w / 2, STRIP_Y + 30 + prog * 40, 44 * (1 - prog * 0.5), 1 - prog * 0.8); }
      }
      // tažená položka pod prstem a zvýraznění cíle
      if (drag && drag.moved && drag.v >= 0) {
        if (tgt && tgt.c !== undefined && tgt.c !== drag.c) { g.strokeStyle = '#ffffffb0'; g.lineWidth = 3; rr(g, cellX(tgt.c) - 2, cellY(tgt.c) - 2, CW + 4, CH + 4, 16); g.stroke(); }
        g.fillStyle = '#00000055'; g.beginPath(); g.ellipse(drag.x, drag.y + 30, 26, 8, 0, 0, 7); g.fill();
        drawItem(g, drag.v, drag.x, drag.y - 18, isPlate(drag.v) ? 84 : 64);
        const nm = itemName(drag.v); g.font = '700 11px "Space Grotesk",sans-serif'; g.textAlign = 'center'; const tw = g.measureText(nm).width + 14; g.fillStyle = '#000000b0'; rr(g, drag.x - tw / 2, drag.y - 66, tw, 18, 9); g.fill(); g.fillStyle = '#fff'; g.fillText(nm, drag.x, drag.y - 53);
      }
      // jiskry po výdeji
      for (let q = parts.length - 1; q >= 0; q--) { const p = parts[q]; p.x += p.vx; p.y += p.vy; p.vy += 0.15; p.l -= 0.02; if (p.l <= 0) { parts.splice(q, 1); continue; } g.globalAlpha = p.l; g.fillStyle = p.c; g.fillRect(p.x - 2, p.y - 2, 4, 4); } g.globalAlpha = 1;
      g.setTransform(1, 0, 0, 1, 0, 0);
    }

    function hud(S, Tk) {
      const sec = S.ph === 1 ? Math.max(0, Math.ceil((SHIFT - S.st) / 30)) : SHIFT / 30;
      const top = S.thr[2] || 1;
      const hk = `${S.ph}|${S.shift}|${sec}|${S.sc}|${S.thr.join()}|${rush(S)}`;
      if (hk !== hudKey) {
        hudKey = hk;
        $('#kcShift').textContent = `${L('Směna', 'Shift')} ${S.shift + 1}/3`;
        $('#kcTime').textContent = `${(sec / 60) | 0}:${String(sec % 60).padStart(2, '0')}`; $('#kcTime').classList.toggle('hot', S.ph === 1 && sec <= 30);
        $('#kcScore').textContent = S.sc; $('#kcBar').style.width = `${Math.min(100, (S.sc / top) * 100)}%`;
        const ems = el.querySelectorAll('.kc-bar em'); for (let k = 0; k < 3; k++) { ems[k].hidden = S.ph !== 1; ems[k].style.left = `${(S.thr[k] / top) * 100}%`; ems[k].classList.toggle('on', S.sc >= S.thr[k] && S.ph === 1); ems[k].dataset.n = S.thr[k]; }
        el.querySelector('.kc-hud').classList.toggle('rush', rush(S));
      }
      // objednávky (nejstarší vlevo)
      const ord = []; for (let k = 0; k < MAXO; k++) if (S.oR[k] >= 0) ord.push(k);
      ord.sort((a, b) => S.oT0[a] - S.oT0[b]);
      const ok = ord.map(k => S.oId[k]).join() + '|' + Kit.lang;
      if (ok !== ordKey) {
        ordKey = ok;
        ordersEl.innerHTML = ord.length ? ord.map(k => {
          const r = REC[S.oR[k]], bits = []; for (let b = 0; b < COMP.length; b++) if ((r.m >> b) & 1) bits.push(b);
          return `<div class="kc-ord${S.oV[k] ? ' vip' : ''}" data-o="${S.oId[k]}"><div class="kc-oh"><span>${r.e}</span><b>${L(...r.n)}</b>${S.oV[k] ? '<em>×3</em>' : ''}</div>
            <div class="kc-oc">${bits.map(b => `<button type="button" data-ing="${COMP_ING[b].join(',')}" title="${L(...COMP_N[b])}"><img src="${iconUrl(COMP[b])}" alt="${L(...COMP_N[b])}"></button>`).join('')}</div><i></i></div>`;
        }).join('') : `<p class="kc-none">${S.ph === 1 ? L('Čekáme na hosty…', 'Waiting for guests…') : ''}</p>`;
      }
      for (const k of ord) { const d = ordersEl.querySelector(`[data-o="${S.oId[k]}"] > i`); if (!d) continue; const f = Math.max(0, (S.oDl[k] - Tk) / (S.oDl[k] - S.oT0[k])); d.style.width = `${f * 100}%`; d.className = f < 0.25 ? 'hot' : f < 0.5 ? 'warm' : ''; }
      // moje části kuchyně
      const mz = myZones(S);
      if (mz.length && !mz.includes(vz)) { const was = vz; vz = mz[0]; bgKey = ''; if (was >= 0 && S.ph === 1) { toast(`<b>${L('Přestavba!', 'Swap!')}</b> ${L('Teď máš', 'Now you run')}: ${esc(zoneName(S, vz))}`, 'rot'); KitTouch.buzz([40, 30, 40]); } }
      const tk = `${mz.join()}|${vz}|${S.shift}|${Kit.lang}`;
      if (tk !== tabKey) { tabKey = tk; tabsEl.innerHTML = mz.map(z => `<button type="button" data-z="${z}" class="${z === vz ? 'on' : ''}">${esc(zoneName(S, z))}</button>`).join('') || `<b>${L('Nic, sleduješ', 'Nothing, watching')}</b>`; }
      if (toastT && performance.now() - toastT > 2600) { toastEl.classList.remove('show'); toastT = 0; }
    }

    function events(S, Tk) {
      // důsledky až 8 tiků po události, ať se po přepočtu nic „nevrací“
      const ok = t => t >= 0 && Tk - t >= 8 && Tk - t < 90;
      if (S.srvT !== seen.srv && ok(S.srvT)) {
        seen.srv = S.srvT; api.sound('line'); if (S.srvZ === vz) { KitTouch.buzz(25); for (let q = 0; q < 26; q++) { const c = vz * CELLS + LAYOUT[S.shift][S.n - 2][vz].g.indexOf('h'); parts.push({ x: cellX(c % CELLS) + CW / 2, y: cellY(c % CELLS) + CH / 2, vx: (Math.random() - 0.5) * 5, vy: -Math.random() * 5, l: 1, c: ['#7dff9b', '#ffd166', '#55f6ff'][q % 3] }); } }
        toast(`<b>+${S.srvPts}</b> ${esc(L(...REC[S.srvR].n))} ${L('vydáno!', 'served!')}`, 'ok');
      }
      if (S.missT !== seen.miss && ok(S.missT)) { seen.miss = S.missT; api.sound('error'); KitTouch.buzz([60, 40, 60]); toast(`<b>−10</b> ${L('Host odešel hladový', 'A guest left hungry')}`, 'bad'); }
      if (S.lostT !== seen.lost && ok(S.lostT)) { seen.lost = S.lostT; api.sound('error'); toast(L('Nebylo kam položit, jídlo spadlo na zem.', 'No room to land, the food hit the floor.'), 'bad'); }
      if (S.fireT !== seen.fire && ok(S.fireT)) { seen.fire = S.fireT; api.sound('error'); KitTouch.buzz([100, 50, 100]); toast(`🔥 <b>${L('Hoří pánev!', 'Pan on fire!')}</b> ${L('Ťukej na ni.', 'Tap it.')}`, 'bad'); }
      const m = me();
      if (m >= 0 && S.rejT[m] !== seen.rej && ok(S.rejT[m])) { seen.rej = S.rejT[m]; api.sound('error'); KitTouch.buzz([40, 30, 40]); toast(L('Tohle nikdo neobjednal.', 'Nobody ordered that.'), 'bad'); }
      for (let p = 0; p < S.n; p++) if (S.pingT[p] !== seen.ping[p] && ok(S.pingT[p])) { seen.ping[p] = S.pingT[p]; if (p !== m && S.pingI[p] >= 0) { let mine = false; for (const z of myZones(S)) if (LAYOUT[S.shift][S.n - 2][z].g.includes(String(S.pingI[p]))) mine = true; if (mine) { api.sound('ui'); KitTouch.buzz(20); toast(`<i style="--pc:${cols[p]}"></i><b>${nick(p)}</b> ${L('potřebuje', 'needs')} ${L(...ING[S.pingI[p]].n)}!`, 'ping'); } } }
      if (S.rotT !== seen.rot && ok(S.rotT)) { seen.rot = S.rotT; api.sound('star'); }
    }

    function overlay(S, Tk) {
      if (S.over >= 0) {
        const stars = Array.from(S.stars).map(k => '★'.repeat(k) + '☆'.repeat(3 - k)).join(' · ');
        st.say(S.won ? `<b>${L('Konec služby!', 'Service over!')}</b><span>${S.score} ${L('bodů', 'points')} · ${stars}</span>` : `<b>${L('Zavřeno', 'Closed')}</b><span>${L(`Směna ${S.shift + 1} bez hvězdy. ${S.score} bodů.`, `Shift ${S.shift + 1} without a star. ${S.score} points.`)}</span>`, S.won ? '#7dff9b' : '#ff4f6d');
        return;
      }
      if (S.ph === 0) {
        const prev = S.shift ? `<span>${L('Směna', 'Shift')} ${S.shift}: ${'★'.repeat(S.stars[S.shift - 1])}${'☆'.repeat(3 - S.stars[S.shift - 1])}${S.shift === 1 && !S.stars[0] ? L(' · příště potřebujete aspoň hvězdu!', ' · next time you need a star!') : ''}</span>` : '';
        st.say(`${prev}<b>${L('Směna', 'Shift')} ${S.shift + 1}</b><span class="kc-sub">${esc(L(...SHIFTS[S.shift].n))}</span><span>${L(...SHIFTS[S.shift].tip)}</span><span class="kc-cd">${Math.ceil((INTRO - S.t0) / 30)}</span>`, '#ffd166');
        return;
      }
      if (S.shift === 2 && S.nextRot - S.st <= ROT_WARN && S.nextRot - S.st > 0 && S.st < SHIFT - 150) { st.say(`<b>${L('Přestavba za', 'Swap in')} ${Math.ceil((S.nextRot - S.st) / 30)}</b><span>${L('Posílejte rozdělané jídlo dál!', 'Pass on what you are holding!')}</span>`, '#ff4fd8'); return; }
      if (rush(S) && S.st < SHIFT - RUSH + 75) { st.say(`<b>${L('NÁVAL!', 'RUSH!')}</b><span>${L('Dvojnásobné spropitné', 'Double tips')}</span>`, '#ff9f43'); return; }
      st.say('', '');
      void Tk;
    }

    const game = KitAction.run({
      net, ...spec,
      render(prevS, S, alpha, Tk) {
        if (!fitted) { fitted = true; refit(); }
        flush();
        const m = me();
        if (vz < 0) { const mz = myZones(S); vz = mz.length ? mz[0] : 0; if (m < 0) vz = 0; }
        paint(S, Tk); hud(S, Tk); events(S, Tk); overlay(S, Tk);
        void prevS; void alpha;
      },
      onEnd(S) {
        if (ended) return; ended = true;
        const title = S.won ? L(`Konec služby: ${S.score} bodů`, `Service over: ${S.score} points`) : L(`Restaurace zavřela ve směně ${S.shift + 1}`, `The restaurant closed in shift ${S.shift + 1}`);
        if (S.won) api.solved({ score: S.score, title }); else api.failed({ score: S.score, title });
      },
    });
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); removeEventListener('resize', refit); },
      _game: game,
      _state: () => game.state,
      _view: () => vz,
      // e2e: střed políčka c v mé části kuchyně (souřadnice okna)
      _cellAt: c => { const r = st.cv.getBoundingClientRect(), k = r.width / W; return { x: r.left + (cellX(c) + CW / 2) * k, y: r.top + (cellY(c) + CH / 2) * k }; },
      _portalAt: z => { const r = st.cv.getBoundingClientRect(), k = r.width / W, p = portals(game.state).find(q => q.z === z); return p ? { x: r.left + (p.x + p.w / 2) * k, y: r.top + (STRIP_Y + 30) * k } : null; },
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="kc-art" viewBox="0 0 120 120"><rect x="6" y="10" width="50" height="86" rx="12" fill="#1d1438" stroke="#55f6ff" stroke-width="2"/><rect x="64" y="24" width="50" height="86" rx="12" fill="#1d1438" stroke="#ff4fd8" stroke-width="2"/>
      <circle cx="31" cy="40" r="14" fill="#15131f" stroke="#4a4766" stroke-width="3"/><rect x="21" y="35" width="20" height="10" rx="5" fill="#6b3a1e"/><rect x="14" y="62" width="34" height="22" rx="5" fill="#c98b4f"/><circle cx="31" cy="73" r="6" fill="#ff5a4a"/>
      <ellipse cx="89" cy="62" rx="18" ry="12" fill="#f2f0ff"/><path d="M76 62a13 9 0 0 1 26 0z" fill="#e09a47"/><rect x="76" y="62" width="26" height="4" fill="#6b3a1e"/><rect x="77" y="66" width="24" height="4" rx="2" fill="#d88d3e"/>
      <path d="M48 30Q62 8 80 40" stroke="#ffd166" stroke-width="3" fill="none" stroke-dasharray="4 4"/><circle cx="80" cy="40" r="4" fill="#ffd166"/><path d="M84 92h10a5 5 0 0 0 -10 0z" fill="#ffd166"/></svg>`;
  }
  return { DIFFS, generate, create, art, REC, LAYOUT, SHIFTS, COMP, _spec: spec, _hash, CELLS };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'kuchyne', title: 'BLÁZNIVÁ KUCHYNĚ', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Každý má na mobilu jinou část kuchyně. Krájejte, smažte, vařte a švihem si posílejte jídlo. Co-op pro 2–4, jen online.', 'Everyone runs a different part of the kitchen. Chop, fry, cook and flick the food to each other. Co-op for 2–4, online only.'),
  diffs: Kuchyne.DIFFS, generate: Kuchyne.generate, create: Kuchyne.create, art: Kuchyne.art,
  online: { kind: 'live', min: 2, max: 4, fast: true, coop: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Bláznivá kuchyně je <b>kooperativní</b> hra jen online pro 2 až 4 hráče. Vaříte spolu v jedné kuchyni, ale každý má na mobilu jinou její část.</p>
    <ul><li><b>Táhni prstem</b> suroviny z beden na linku, na prkénko, na pánev nebo do hrnce. Ťuknutím na bednu dáš surovinu na volné místo.</li>
    <li>Na prkénku <b>krájej ťukáním</b>. Pánev a hrnec vaří samy, ale nenech jídlo spálit. Spálené patří do koše a dlouho spálená pánev chytne.</li>
    <li>Hotové jídlo dej na talíř a talíř do okénka <b>VÝDEJ</b>. Část kuchyně ale má každý jinou, takže si věci <b>posílejte</b>: švihni položkou dolů k okénku spoluhráče.</li>
    <li>Objednávky vidí všichni. Ťuknutím na složku v objednávce dáš vědět tomu, kdo má tu surovinu, že ji potřebuješ.</li>
    <li>Tři směny, každá s novými jídly. Za body dostanete hvězdy. Od druhé směny bez hvězdy restaurace zavře. Ve třetí směně si každých 40 s vyměníte místa.</li></ul>`,
    `<p>Crazy kitchen is a <b>cooperative</b> online-only game for 2 to 4 players. You cook in one kitchen, but every phone shows a different part of it.</p>
    <ul><li><b>Drag</b> ingredients from the crates to the counter, a board, a pan or the pot. Tap a crate to put one on a free spot.</li>
    <li><b>Tap to chop</b> on a board. Pans and the pot cook by themselves, but don't let food burn. Burnt food goes in the bin, and a pan left burning catches fire.</li>
    <li>Put finished food on a plate and the plate in the <b>PASS</b> window. Everyone runs a different part, so <b>pass things on</b>: flick an item down to a teammate's window.</li>
    <li>Everyone sees the orders. Tap an ingredient in an order to tell whoever has it that you need it.</li>
    <li>Three shifts, each with new dishes. Points earn stars. From the second shift on, a shift without a star closes the restaurant. In the third shift you swap places every 40 s.</li></ul>`),
});
