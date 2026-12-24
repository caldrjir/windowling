'use strict';
// ── BAŠTY · Windowling, jen online, co-op tower defense pro 2–4 hráče ──────────
// Dvě cesty se slévají v jednu silnici k reaktoru. Tým staví věže podél cest; každý hráč
// smí stavět jen své druhy věží (role), takže žádnou vlnu nikdo neubrání sám. Věž sousedící
// s věží jiného hráče je silnější (spojení), vylepšit smí kdokoli cizí věž svým zlatem
// a zlato se dá poslat spoluhráči. Přežijte 15 vln, reaktor vydrží 20 průniků.
// Simulace KitAction: jen celá čísla. Mapa 9 × 14 políček, políčko = 256 jednotek.
// Vstup hráče je poslední příkaz s pořadovým číslem; krok simulace ho provede, když se
// pořadové číslo změní (stavba, vylepšení, prodej, dar, další vlna, značka).
const Basty = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256, W = 9, H = 14, CELLS = W * H, PT = 16;
  // ── Mapy: '.' stavět, '#' skála, 'a'/'b' větve (A, B vstupy), 'c' společná silnice, 'R' reaktor ──
  const MAPS = [
    { name: L('Soutok', 'Confluence'), rows: ['.A.....B.', '.a.....b.', '.a.....b.', '.aaa.bbb.', '...a.b...', '...a.b...', '.aaa.bbb.', '.a.....b.', '.aaacbbb.', '....c....', '..ccc..#.', '..c......', '..cccc...', '.....R...'] },
    { name: L('Serpentiny', 'Switchbacks'), rows: ['A........', 'aaaaaa...', '.....a...', '.#...a...', '..aaaa..B', '..a.....b', '..a..bbbb', '..a..b...', '..a..bbb.', '..a....b.', '..a.bbbb.', '..acb....', '...c...#.', '...cccR..'] },
    { name: L('Kaňon', 'Canyon'), rows: ['....A....', '....a....', '.aaaa....', '.a.......', '.a..bbbbB', '.a..b....', '.a..b....', '.aa.b....', '..acb.#..', '...c.....', '...cccc..', '......c..', '..ccccc..', '..R......'] },
  ];
  // Cesta větve: políčka od vstupu k reaktoru (sousedé po stranách, vždy jediný další krok).
  function trace(rows, ch) {
    let x = -1, y = -1;
    rows.forEach((r, j) => { const i = r.indexOf(ch.toUpperCase()); if (i >= 0) { x = i; y = j; } });
    const own = ch, out = [[x, y]], seen = new Set([y * W + x]);
    while (rows[y][x] !== 'R') {
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy])
        .filter(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && !seen.has(b * W + a) && [own, 'c', 'R'].includes(rows[b][a]));
      if (nb.length !== 1) throw new Error('Bašty: nejednoznačná cesta');
      [x, y] = nb[0]; seen.add(y * W + x); out.push([x, y]);
    }
    return out;
  }
  for (const m of MAPS) {
    m.path = ['a', 'b'].map(ch => trace(m.rows, ch));
    m.px = m.path.map(p => Int32Array.from(p, ([x]) => x * U + U / 2));
    m.py = m.path.map(p => Int32Array.from(p, ([, y]) => y * U + U / 2));
    m.len = m.path.map(p => (p.length - 1) * U);
    m.build = Uint8Array.from(m.rows.join(''), c => (c === '.' ? 1 : 0));
    m.road = Uint8Array.from(m.rows.join(''), c => (c === '#' ? 2 : c === '.' ? 0 : 1));
  }

  // ── Věže: 0 laser, 1 plazma, 2 mráz, 3 blesk ──
  const TW = [
    { cost: 50, cd: 8, range: 640, dmg: [8, 13, 18], col: '#55f6ff', name: L('Laser', 'Laser'), tip: L('rychlé střely, na běžce a bosse', 'rapid shots, for runners and bosses') },
    { cost: 70, cd: 36, range: 768, dmg: [14, 22, 31], col: '#ff4fd8', name: L('Plazma', 'Plasma'), tip: L('výbuch zasáhne celý hlouček', 'the blast hits a whole pack') },
    { cost: 60, cd: 30, range: 512, dmg: [2, 4, 6], col: '#7dff9b', name: L('Mráz', 'Frost'), tip: L('zpomalí všechny kolem', 'slows everything around') },
    { cost: 80, cd: 30, range: 640, dmg: [18, 29, 40], col: '#ffd166', name: L('Blesk', 'Lightning'), tip: L('přeskakuje, trhá štíty', 'chains, tears shields') },
  ];
  const SLOW = [60, 75, 90], CHAIN = [3, 4, 5], SPLASH = 256, HOP = 384, BUILD = 30, UPGRADE = 15, CAP = 40, GIFT = 25;
  const rangeOf = (t, l) => TW[t].range + 64 * l;
  const upCost = (t, l) => TW[t].cost * (l + 1);
  // Role: bity 1 laser, 2 plazma, 4 mráz, 8 blesk; podle počtu hráčů, kteří zrovna hrají.
  const ROLES = [[], [15], [5, 10], [5, 6, 12], [1, 2, 8, 4]];

  // ── Nepřátelé ──
  const EN = [
    { hp: 60, spd: 9, bounty: 6, lives: 1, col: '#e8e6ff', r: 70, name: L('Pěšák', 'Walker') },
    { hp: 30, spd: 14, bounty: 6, lives: 1, col: '#ff9f43', r: 60, name: L('Běžec', 'Runner') },
    { hp: 15, spd: 11, bounty: 2, lives: 1, col: '#ff6bd6', r: 42, name: L('Roj', 'Swarm') },
    { hp: 300, spd: 5, bounty: 20, lives: 2, col: '#8fa6d6', r: 92, armour: 4, name: L('Obrněnec', 'Armoured') },
    { hp: 80, spd: 8, bounty: 16, lives: 1, col: '#b48cff', r: 76, shield: 100, name: L('Štítonoš', 'Shield bearer') },
    { hp: 2500, spd: 4, bounty: 120, lives: 5, col: '#ff4f6d', r: 120, name: L('Boss', 'Boss') },
  ];
  const E = 120;
  // Vlny: [začátek v ticích, druh, počet, rozestup, vstup 0 = A, 1 = B, 2 = střídavě]
  const WAVES = [
    [[0, 0, 8, 30, 0]],
    [[0, 0, 10, 26, 1]],
    [[0, 0, 6, 30, 0], [60, 1, 6, 30, 0]],
    [[0, 2, 12, 6, 1], [200, 2, 12, 6, 1]],
    [[0, 0, 8, 28, 0], [90, 3, 3, 70, 0]],
    [[0, 4, 6, 40, 2], [30, 0, 8, 30, 2]],
    [[0, 2, 12, 6, 0], [0, 1, 8, 24, 1], [220, 2, 12, 6, 1]],
    [[0, 0, 10, 24, 2], [150, 5, 1, 1, 0]],
    [[0, 3, 5, 60, 1], [40, 4, 6, 40, 0]],
    [[0, 2, 12, 6, 0], [0, 2, 12, 6, 1], [150, 1, 10, 18, 2], [300, 2, 12, 6, 2]],
    [[0, 4, 8, 34, 2], [60, 3, 4, 70, 2], [0, 0, 10, 24, 2]],
    [[0, 1, 12, 16, 2], [100, 2, 12, 5, 0], [200, 2, 12, 5, 1], [300, 2, 12, 5, 2]],
    [[0, 3, 8, 45, 2], [30, 4, 8, 40, 2]],
    [[0, 0, 14, 18, 2], [60, 1, 12, 16, 2], [120, 4, 8, 30, 2], [180, 3, 6, 50, 2], [240, 2, 24, 5, 2]],
    [[0, 5, 1, 1, 0], [0, 5, 1, 1, 1], [60, 4, 8, 40, 2], [90, 3, 6, 60, 2], [120, 1, 12, 20, 2]],
  ];
  const NW = WAVES.length, LIVES = 20, PREP = 450, BREAK = 180, GOLD0 = 120;
  const SCALE = [10, 10, 10, 14, 18];
  // Program vlny: seřazené trojice [tik, druh, větev]; jen podle počtu hráčů (mimo stav).
  const programs = new Map();
  function program(n, w) {
    const key = `${n}.${w}`; if (programs.has(key)) return programs.get(key);
    const sc = SCALE[Math.min(4, n)], ev = [];
    for (const [at, k, cnt, gap, ent] of WAVES[w]) {
      const c = k === 5 ? cnt : Math.max(1, Math.round((cnt * sc) / 10)), g = k === 5 ? gap : Math.max(4, Math.floor((gap * 10) / sc));
      for (let i = 0; i < c; i++) ev.push([at + i * g, k, ent === 2 ? i & 1 : ent, ev.length]);
    }
    ev.sort((a, b) => a[0] - b[0] || a[3] - b[3]);
    const out = Int32Array.from(ev.flatMap(e => [e[0], e[1], e[2]]));
    programs.set(key, out); return out;
  }
  const DIFFS = [{ id: 'normal', name: L('Normální', 'Normal') }, { id: 'hard', name: L('Těžká', 'Hard'), note: L('nepřátelé +40 % životů', 'enemies +40 % health') }];
  const generate = (seed, diff) => ({ seed, diff });
  const NEUTRAL = { c: 0, op: '' };

  // ── Simulace ──
  function makeSpec(diff) {
    const HARD = diff === 'hard' ? 145 : 100;
    function init(ctx) {
      const n = ctx.players.length;
      const S = { n, map: (ctx.seed >>> 0) % MAPS.length, seed: ctx.seed | 0,
        g: new Int32Array(n).fill(GOLD0), lc: new Int32Array(n), in: new Uint8Array(n).fill(1), role: new Uint8Array(n), built: new Int32Array(n),
        pc: new Int16Array(n).fill(-1), pt: new Int32Array(n).fill(-1e6), gf: new Int8Array(n).fill(-1), gt: new Int32Array(n).fill(-1e6), gs: new Int32Array(n),
        tk: new Int8Array(CELLS).fill(-1), tl: new Uint8Array(CELLS), to: new Int8Array(CELLS).fill(-1), tb: new Int16Array(CELLS), tc: new Int16Array(CELLS),
        tv: new Int32Array(CELLS), tf: new Int32Array(CELLS).fill(-1e6), fn: new Uint8Array(CELLS), fx: new Int32Array(CELLS * 10),
        ek: new Int8Array(E).fill(-1), eb: new Uint8Array(E), ed: new Int32Array(E), eh: new Int32Array(E), em: new Int32Array(E), es: new Int32Array(E), esl: new Int16Array(E), eu: new Int32Array(E),
        ph: 0, tl0: PREP, wave: 0, wt: 0, si: 0, lives: LIVES, pool: 0, score: 0, kills: 0, leaks: 0, early: 0, uid: 0, over: -1, won: 0, hitAt: -1e6 };
      roles(S);
      return S;
    }
    function roles(S) {
      const act = []; for (let p = 0; p < S.n; p++) if (S.in[p]) act.push(p);
      S.role.fill(0); const r = ROLES[Math.min(4, act.length)] || [];
      act.forEach((p, i) => { S.role[p] = r[i] || 0; });
    }
    const active = S => { let k = 0; for (let p = 0; p < S.n; p++) k += S.in[p]; return k; };
    const capOf = S => Math.floor(CAP / S.n);
    const ex = new Int32Array(E), ey = new Int32Array(E), hit = new Uint8Array(E);
    function locate(S) {
      const M = MAPS[S.map];
      for (let e = 0; e < E; e++) {
        if (S.ek[e] < 0) continue;
        const b = S.eb[e], d = S.ed[e], i = d >> 8, f = d & 255, px = M.px[b], py = M.py[b], j = Math.min(i + 1, px.length - 1);
        ex[e] = px[i] + (((px[j] - px[i]) * f) >> 8); ey[e] = py[i] + (((py[j] - py[i]) * f) >> 8);
      }
    }
    function kill(S, e) {
      const k = EN[S.ek[e]]; S.pool += k.bounty; S.score += k.bounty; S.kills++; S.ek[e] = -1;
    }
    function damage(S, e, dmg, t) {
      const k = S.ek[e]; if (k < 0) return;
      if (k === 3) dmg = Math.max(1, dmg - EN[3].armour);
      if (k === 4 && S.es[e] > 0) { S.es[e] = Math.max(0, S.es[e] - (t === 3 ? dmg * 3 : Math.max(1, dmg >> 2))); return; }
      S.eh[e] -= dmg; if (S.eh[e] <= 0) kill(S, e);
    }
    // nejdál postoupivší nepřítel v dosahu (méně zbývající cesty), jinak -1
    function best(S, cx, cy, r) {
      const M = MAPS[S.map], r2 = r * r; let bi = -1, bv = 1e9;
      for (let e = 0; e < E; e++) {
        if (S.ek[e] < 0) continue;
        const dx = ex[e] - cx, dy = ey[e] - cy; if (dx * dx + dy * dy > r2) continue;
        const left = M.len[S.eb[e]] - S.ed[e]; if (left < bv) { bv = left; bi = e; }
      }
      return bi;
    }
    function links(S, c) {
      const x = c % W, y = (c / W) | 0, o = S.to[c]; let n = 0;
      if (x > 0 && S.tk[c - 1] >= 0 && S.to[c - 1] !== o) n++;
      if (x < W - 1 && S.tk[c + 1] >= 0 && S.to[c + 1] !== o) n++;
      if (y > 0 && S.tk[c - W] >= 0 && S.to[c - W] !== o) n++;
      if (y < H - 1 && S.tk[c + W] >= 0 && S.to[c + W] !== o) n++;
      return Math.min(2, n);
    }
    function command(S, p, v, t) {
      const op = v.op[0], M = MAPS[S.map];
      if (op === 'n') { // další vlna hned: každému zlato za ušetřené sekundy
        if (S.ph !== 0) return;
        const secs = Math.floor(S.tl0 / 30);
        for (let q = 0; q < S.n; q++) if (S.in[q]) S.g[q] += secs;
        S.early += secs; S.tl0 = 0; return;
      }
      if (op === 'g') {
        const q = parseInt(v.op.slice(1), 10);
        if (q === p || !(q >= 0 && q < S.n) || !S.in[q] || S.g[p] < GIFT) return;
        S.g[p] -= GIFT; S.g[q] += GIFT; S.gf[q] = p; S.gt[q] = t; S.gs[p] += GIFT; return;
      }
      const c = parseInt(v.op.slice(op === 'b' ? 2 : 1), 36);
      if (!(c >= 0 && c < CELLS)) return;
      if (op === 'p') { S.pc[p] = c; S.pt[p] = t; return; }
      if (S.ph === 2) return;
      if (op === 'b') {
        const ty = +v.op[1];
        if (!M.build[c] || S.tk[c] >= 0 || !(S.role[p] & (1 << ty)) || S.g[p] < TW[ty].cost || S.built[p] >= capOf(S)) return;
        S.g[p] -= TW[ty].cost; S.tk[c] = ty; S.tl[c] = 0; S.to[c] = p; S.tb[c] = BUILD; S.tc[c] = 0; S.tv[c] = TW[ty].cost; S.tf[c] = -1e6; S.built[p]++;
      } else if (op === 'u') {
        const ty = S.tk[c]; if (ty < 0 || S.tl[c] >= 2) return;
        const cost = upCost(ty, S.tl[c]); if (S.g[p] < cost) return;
        S.g[p] -= cost; S.tl[c]++; S.tv[c] += cost; S.tb[c] = Math.max(S.tb[c], UPGRADE);
      } else if (op === 's') {
        if (S.tk[c] < 0 || S.to[c] !== p) return;
        S.g[p] += Math.floor((S.tv[c] * 60) / 100); S.tk[c] = -1; S.to[c] = -1; S.built[p]--;
      }
    }
    function fire(S, c, t) {
      const ty = S.tk[c], lv = S.tl[c], cx = (c % W) * U + U / 2, cy = ((c / W) | 0) * U + U / 2, r = rangeOf(ty, lv);
      const dmg = Math.trunc((TW[ty].dmg[lv] * (100 + 15 * links(S, c))) / 100);
      if (ty === 2) { // mráz: puls na všechny v dosahu
        let any = 0; const r2 = r * r;
        for (let e = 0; e < E; e++) {
          if (S.ek[e] < 0) continue;
          const dx = ex[e] - cx, dy = ey[e] - cy; if (dx * dx + dy * dy > r2) continue;
          any = 1; S.esl[e] = Math.max(S.esl[e], SLOW[lv]); damage(S, e, dmg, ty);
        }
        if (!any) return false;
        S.fn[c] = 0; S.tf[c] = t; return true;
      }
      const e0 = best(S, cx, cy, r); if (e0 < 0) return false;
      S.tf[c] = t; S.fn[c] = 1; S.fx[c * 10] = ex[e0]; S.fx[c * 10 + 1] = ey[e0];
      if (ty === 0) damage(S, e0, dmg, ty);
      else if (ty === 1) {
        const x0 = ex[e0], y0 = ey[e0], s2 = SPLASH * SPLASH;
        for (let e = 0; e < E; e++) { if (S.ek[e] < 0) continue; const dx = ex[e] - x0, dy = ey[e] - y0; if (dx * dx + dy * dy <= s2) damage(S, e, dmg, ty); }
      } else { // blesk: skáče na nejbližší dosud nezasažené
        hit.fill(0); let cur = e0, n = 0;
        while (cur >= 0 && n < CHAIN[lv]) {
          hit[cur] = 1; const x0 = ex[cur], y0 = ey[cur];
          S.fx[c * 10 + n * 2] = x0; S.fx[c * 10 + n * 2 + 1] = y0; n++;
          damage(S, cur, dmg, ty);
          let nx = -1, nd = HOP * HOP;
          for (let e = 0; e < E; e++) { if (S.ek[e] < 0 || hit[e]) continue; const dx = ex[e] - x0, dy = ey[e] - y0, d = dx * dx + dy * dy; if (d <= nd) { nd = d; nx = e; } }
          cur = nx;
        }
        S.fn[c] = n;
      }
      return true;
    }
    function step(S, inp, t) {
      if (S.over >= 0) return;
      // odchody: role a zlato se přerozdělí
      for (let p = 0; p < S.n; p++) if (inp[p] === null && S.in[p]) { S.in[p] = 0; S.pool += S.g[p]; S.g[p] = 0; roles(S); }
      if (!active(S)) { S.over = t; return; }
      for (let p = 0; p < S.n; p++) { const v = inp[p]; if (v && S.in[p] && v.c !== S.lc[p]) { S.lc[p] = v.c; if (v.op) command(S, p, v, t); } }
      const sc = SCALE[Math.min(4, S.n)];
      if (S.ph === 0) {
        if (S.tl0 > 0) S.tl0--;
        else { S.ph = 1; S.wt = 0; S.si = 0; }
      }
      if (S.ph === 1) {
        const prog = program(S.n, S.wave);
        while (S.si < prog.length && prog[S.si] <= S.wt) {
          let slot = -1; for (let e = 0; e < E; e++) if (S.ek[e] < 0) { slot = e; break; }
          if (slot < 0) break;
          const k = prog[S.si + 1], en = EN[k], hp = Math.trunc((en.hp * (100 + 15 * S.wave) * HARD * (k === 5 ? sc : 10)) / 100000);
          S.ek[slot] = k; S.eb[slot] = prog[S.si + 2]; S.ed[slot] = 0; S.eh[slot] = S.em[slot] = hp;
          S.es[slot] = en.shield ? Math.trunc((en.shield * (100 + 15 * S.wave) * HARD) / 10000) : 0; S.esl[slot] = 0; S.eu[slot] = ++S.uid;
          S.si += 3;
        }
        S.wt++;
      }
      // věže
      locate(S);
      for (let c = 0; c < CELLS; c++) {
        if (S.tk[c] < 0) continue;
        if (S.tb[c] > 0) { S.tb[c]--; continue; }
        if (S.tc[c] > 0) { S.tc[c]--; continue; }
        S.tc[c] = fire(S, c, t) ? TW[S.tk[c]].cd : 3;
      }
      // pohyb a průniky
      const M = MAPS[S.map];
      for (let e = 0; e < E; e++) {
        const k = S.ek[e]; if (k < 0) continue;
        let sp = EN[k].spd; if (S.esl[e] > 0) { sp = Math.trunc((sp * 60) / 100); S.esl[e]--; }
        S.ed[e] += sp;
        if (S.ed[e] >= M.len[S.eb[e]]) { S.ek[e] = -1; S.lives -= EN[k].lives; S.leaks++; S.hitAt = t; }
      }
      if (S.lives <= 0) { S.lives = 0; S.ph = 2; S.over = t; S.score += S.early * 5; return; }
      // konec vlny
      if (S.ph === 1 && S.si >= program(S.n, S.wave).length) {
        let alive = 0; for (let e = 0; e < E; e++) if (S.ek[e] >= 0) { alive = 1; break; }
        if (!alive) {
          S.pool += Math.trunc(((40 + 4 * S.wave) * sc) / 10); S.wave++;
          if (S.wave >= NW) { S.won = 1; S.ph = 2; S.over = t; S.score += S.lives * 100 + S.early * 5 + 1000; }
          else { S.ph = 0; S.tl0 = BREAK; }
        }
      }
      // zlato z odměn rovným dílem hráčům, kteří hrají
      const k = active(S);
      if (S.pool >= k) { const share = Math.floor(S.pool / k); for (let p = 0; p < S.n; p++) if (S.in[p]) S.g[p] += share; S.pool -= share * k; }
    }
    const endTick = S => (S.over >= 0 ? S.over : null);
    return {
      init, step, endTick, neutral: NEUTRAL,
      encode: v => `${v.c.toString(36)}.${v.op}`,
      decode: s => { const m = /^([0-9a-z]{1,2})\.((?:b[0-3][0-9a-z]{1,2})|(?:[usp][0-9a-z]{1,2})|(?:g[0-3])|n)?$/.exec(s); return m ? { c: parseInt(m[1], 36), op: m[2] || '' } : undefined; },
    };
  }
  const SPECS = { normal: makeSpec('normal'), hard: makeSpec('hard') };
  const ARRAYS = ['g', 'lc', 'in', 'role', 'built', 'pc', 'pt', 'gf', 'gt', 'gs', 'tk', 'tl', 'to', 'tb', 'tc', 'tv', 'tf', 'fn', 'fx', 'ek', 'eb', 'ed', 'eh', 'em', 'es', 'esl', 'eu'];
  function clone(S) { const o = { ...S }; for (const k of ARRAYS) o[k] = S[k].slice(); return o; }
  const total = S => S.score;

  // ── Kreslení ──
  const ICON = {
    0: c => `<svg viewBox="0 0 24 24"><path d="M12 2L21 12L12 22L3 12Z" fill="${c}"/><path d="M12 7L16 12L12 17L8 12Z" fill="#07051a"/></svg>`,
    1: c => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="none" stroke="${c}" stroke-width="3"/><circle cx="12" cy="12" r="4.5" fill="${c}"/></svg>`,
    2: c => `<svg viewBox="0 0 24 24"><path d="M12 2V22M3.3 7L20.7 17M3.3 17L20.7 7" stroke="${c}" stroke-width="3" stroke-linecap="round"/></svg>`,
    3: c => `<svg viewBox="0 0 24 24"><path d="M14 2L5 14H11L9 22L19 9H13Z" fill="${c}"/></svg>`,
  };
  const icon = t => `<i class="bs-ic">${ICON[t](TW[t].col)}</i>`;

  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const diff = opts.diff === 'hard' ? 'hard' : 'normal', spec = SPECS[diff];
    const sopt = { reserve: 300 }, st = KitAction.stage(el, W * PT, H * PT, sopt);
    const cols = net.players.map(p => KitLive.colorOf(net, p.id)), esc = KitLive.esc;
    st.cv.classList.add('bs-field');
    st.foot.innerHTML = `<div class="bs-foot"><div class="bs-row"><div class="bs-me"><div class="bs-gold"><span>${L('Tvoje zlato', 'Your gold')}</span><b id="bsGold">0</b></div><div class="bs-roles" id="bsRoles"></div></div>
      <button class="bs-next" id="bsNext" disabled></button></div><div class="bs-team" id="bsTeam"></div></div>`;
    // plátno co největší, ale lišta dole musí zůstat na obrazovce (výška hlavičky se liší)
    let fitted = false;
    const refit = () => { const top = st.wrap.getBoundingClientRect().top + scrollY; sopt.reserve = Math.ceil(top + st.foot.offsetHeight + 32); st.fit(); };
    addEventListener('resize', refit);
    const pop = document.createElement('div'); pop.className = 'bs-pop'; pop.hidden = true; st.wrap.appendChild(pop);
    const $ = s => st.foot.querySelector(s);
    let bg = null, bgKey = '', hudKey = '', footKey = '', sel = -1, popKey = '', ghost = null, lastLives = LIVES, lastHitAt = -1, lastWave = 0, lastGiftT = -1, lastPop = 0, ended = false;
    const seen = new Map(), parts = [];
    const me = () => game.me;
    const cmdQ = []; let cnt = 0, lastCmdAt = 0;
    function cmd(op) { cmdQ.push(op); flush(); }
    function flush() {
      const now = performance.now();
      if (!cmdQ.length || now - lastCmdAt < 90 || me() < 0) return;
      cnt = (cnt % 1295) + 1; lastCmdAt = now;
      game.setInput({ c: cnt, op: cmdQ.shift() });
    }
    // ── statické pozadí mapy (jednou na velikost) ──
    function drawBg(S) {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height;
      const g = c.getContext('2d'), t = PT * st.scale, M = MAPS[S.map];
      const gr = g.createLinearGradient(0, 0, 0, c.height); gr.addColorStop(0, '#120d34'); gr.addColorStop(1, '#07051a');
      g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const v = M.road[y * W + x];
        if (v === 0) { g.fillStyle = (x + y) % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.055)'; g.fillRect(x * t + 1, y * t + 1, t - 2, t - 2); g.fillStyle = 'rgba(85,246,255,0.18)'; g.fillRect(x * t + t / 2 - 1, y * t + t / 2 - 1, 2, 2); }
        else if (v === 2) { g.fillStyle = '#1d1748'; g.beginPath(); g.moveTo(x * t + t * 0.2, y * t + t * 0.85); g.lineTo(x * t + t * 0.45, y * t + t * 0.15); g.lineTo(x * t + t * 0.85, y * t + t * 0.8); g.closePath(); g.fill(); g.strokeStyle = '#3b3190'; g.lineWidth = 1.5; g.stroke(); }
      }
      // silnice: široká záře + tmavý pruh + střední čárkování
      const line = (p, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineJoin = 'round'; g.lineCap = 'round'; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo : g.moveTo).call(g, x * t + t / 2, y * t + t / 2)); g.stroke(); };
      for (const p of M.path) line(p, t * 0.98, 'rgba(85,246,255,0.10)');
      for (const p of M.path) line(p, t * 0.78, '#1a1446');
      for (const p of M.path) line(p, t * 0.62, '#231b5c');
      g.setLineDash([t * 0.12, t * 0.28]); for (const p of M.path) line(p, Math.max(1, t * 0.05), 'rgba(255,255,255,0.16)'); g.setLineDash([]);
      // vstupy
      M.path.forEach((p, b) => { const [x, y] = p[0]; g.fillStyle = b ? 'rgba(255,79,216,0.25)' : 'rgba(85,246,255,0.25)'; g.beginPath(); g.arc(x * t + t / 2, y * t + t / 2, t * 0.42, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = `700 ${t * 0.4}px Unbounded, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b ? 'B' : 'A', x * t + t / 2, y * t + t / 2 + 1); });
      bg = c;
    }
    const cellXY = c => [(c % W) * PT + PT / 2, ((c / W) | 0) * PT + PT / 2];
    function towerShape(g, ty, x, y, r, col) {
      g.fillStyle = col; g.strokeStyle = col;
      if (ty === 0) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); g.fill(); g.fillStyle = '#07051a'; g.beginPath(); g.moveTo(x, y - r * 0.45); g.lineTo(x + r * 0.45, y); g.lineTo(x, y + r * 0.45); g.lineTo(x - r * 0.45, y); g.fill(); }
      else if (ty === 1) { g.lineWidth = r * 0.3; g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x, y, r * 0.38, 0, Math.PI * 2); g.fill(); }
      else if (ty === 2) { g.lineWidth = r * 0.28; g.lineCap = 'round'; g.beginPath(); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3 + Math.PI / 2; g.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.lineTo(x - Math.cos(a) * r, y - Math.sin(a) * r); } g.stroke(); }
      else { g.beginPath(); g.moveTo(x + r * 0.2, y - r); g.lineTo(x - r * 0.7, y + r * 0.15); g.lineTo(x - r * 0.05, y + r * 0.15); g.lineTo(x - r * 0.25, y + r); g.lineTo(x + r * 0.75, y - r * 0.2); g.lineTo(x + r * 0.1, y - r * 0.2); g.closePath(); g.fill(); }
    }
    function enemyPos(S, e, M) { const b = S.eb[e], d = S.ed[e], i = d >> 8, f = (d & 255) / 256, px = M.px[b], py = M.py[b], j = Math.min(i + 1, px.length - 1); return [(px[i] + (px[j] - px[i]) * f) / U * PT, (py[i] + (py[j] - py[i]) * f) / U * PT]; }

    const game = KitAction.run({
      net, ...spec, clone,
      render(prev, S, alpha, Tk, syncing) {
        flush();
        const g = st.ctx, k = st.scale, M = MAPS[S.map], t = PT * k, now = performance.now() / 1000;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        const bk = `${S.map}|${st.cv.width}x${st.cv.height}`; if (bk !== bgKey) { bgKey = bk; drawBg(S); }
        g.drawImage(bg, 0, 0);
        // další vlna: zářící vstupy
        if (S.ph === 0 && S.wave < NW) {
          const prog = program(S.n, S.wave), use = [0, 0]; for (let i = 0; i < prog.length; i += 3) use[prog[i + 2]] = 1;
          M.path.forEach((p, b) => { if (!use[b]) return; const [x, y] = cellXY(p[0][1] * W + p[0][0]); const s = t * (0.9 + 0.15 * Math.sin(now * 5)); g.globalAlpha = 0.8; g.drawImage(KitAction.glow(b ? '#ff4fd8' : '#55f6ff', 10), x * k - s, y * k - s, s * 2, s * 2); g.globalAlpha = 1; });
        }
        // reaktor
        { const p = M.path[0], [x, y] = cellXY(p[p.length - 1][1] * W + p[p.length - 1][0]), hurt = Tk - S.hitAt < 20, s = t * (0.85 + 0.08 * Math.sin(now * 3));
          g.drawImage(KitAction.glow(hurt ? '#ff4f6d' : '#ffd166', 12), x * k - s * 1.3, y * k - s * 1.3, s * 2.6, s * 2.6);
          g.fillStyle = hurt ? '#ff8a9c' : '#fff2c4'; g.beginPath(); g.arc(x * k, y * k, t * 0.28, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#ffd166'; g.lineWidth = Math.max(1.5, t * 0.06); g.beginPath(); g.arc(x * k, y * k, t * 0.42, now * 2, now * 2 + 4.2); g.stroke(); }
        // spojení mezi věžemi různých hráčů
        g.lineWidth = Math.max(2, t * 0.09); g.lineCap = 'round';
        for (let c = 0; c < CELLS; c++) {
          if (S.tk[c] < 0) continue; const x = c % W;
          for (const n of [x < W - 1 ? c + 1 : -1, c + W < CELLS ? c + W : -1]) {
            if (n < 0 || S.tk[n] < 0 || S.to[n] === S.to[c]) continue;
            const [ax, ay] = cellXY(c), [bx, by] = cellXY(n), gr = g.createLinearGradient(ax * k, ay * k, bx * k, by * k);
            gr.addColorStop(0, cols[S.to[c]] || '#fff'); gr.addColorStop(1, cols[S.to[n]] || '#fff');
            g.strokeStyle = gr; g.globalAlpha = 0.55 + 0.25 * Math.sin(now * 4 + c); g.beginPath(); g.moveTo(ax * k, ay * k); g.lineTo(bx * k, by * k); g.stroke(); g.globalAlpha = 1;
          }
        }
        // věže
        for (let c = 0; c < CELLS; c++) {
          const ty = S.tk[c]; if (ty < 0) continue;
          const [x0, y0] = cellXY(c), x = x0 * k, y = y0 * k, oc = cols[S.to[c]] || '#888', col = TW[ty].col, bld = S.tb[c] > 0;
          g.fillStyle = '#0d0a2a'; g.strokeStyle = oc; g.lineWidth = Math.max(1.5, t * 0.07);
          const h = t * 0.42; g.beginPath(); g.roundRect ? g.roundRect(x - h, y - h, h * 2, h * 2, t * 0.12) : g.rect(x - h, y - h, h * 2, h * 2); g.fill(); g.stroke();
          g.fillStyle = oc; g.beginPath(); g.moveTo(x - h, y - h); g.lineTo(x - h + t * 0.28, y - h); g.lineTo(x - h, y - h + t * 0.28); g.fill();
          const fresh = Tk - S.tf[c] < 6;
          if (fresh) { const s = t * 0.7; g.drawImage(KitAction.glow(col, 8), x - s, y - s, s * 2, s * 2); }
          g.globalAlpha = bld ? 0.35 + 0.3 * Math.sin(now * 12) : 1;
          towerShape(g, ty, x, y, t * 0.27, col); g.globalAlpha = 1;
          if (bld) { const f = 1 - S.tb[c] / BUILD; g.strokeStyle = '#fff'; g.lineWidth = Math.max(1.5, t * 0.06); g.beginPath(); g.arc(x, y, t * 0.36, -Math.PI / 2, -Math.PI / 2 + Math.max(0.05, f) * Math.PI * 2); g.stroke(); }
          for (let i = 0; i < S.tl[c]; i++) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + h - t * 0.1 - i * t * 0.16, y + h - t * 0.1, t * 0.055, 0, Math.PI * 2); g.fill(); }
        }
        // nepřátelé
        const alive = new Set();
        for (let e = 0; e < E; e++) {
          const kd = S.ek[e]; if (kd < 0) continue;
          alive.add(S.eu[e]);
          let [x, y] = enemyPos(S, e, M);
          if (prev.ek[e] === kd && prev.eu[e] === S.eu[e]) { const [px, py] = enemyPos(prev, e, M); x = px + (x - px) * alpha; y = py + (y - py) * alpha; }
          x *= k; y *= k; const en = EN[kd], r = (en.r / U) * t;
          seen.set(S.eu[e], [x, y, en.col, kd, S.ed[e] >= M.len[S.eb[e]] - 300]);
          if (kd === 5) { const s = r * 2.2; g.drawImage(KitAction.glow('#ff4f6d', 12), x - s, y - s, s * 2, s * 2); }
          g.fillStyle = en.col;
          if (kd === 1) { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.9, y + r * 0.7); g.lineTo(x - r * 0.9, y + r * 0.7); g.closePath(); g.fill(); }
          else if (kd === 3) { g.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); g.fillStyle = '#4b5a80'; g.fillRect(x - r * 0.45, y - r * 0.45, r * 0.9, r * 0.9); }
          else if (kd === 5) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3 + now; (i ? g.lineTo : g.moveTo).call(g, x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); g.fillStyle = '#2a0a14'; g.beginPath(); g.arc(x, y, r * 0.4, 0, Math.PI * 2); g.fill(); }
          else { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(7,5,26,0.45)'; g.beginPath(); g.arc(x, y, r * 0.42, 0, Math.PI * 2); g.fill(); }
          if (kd === 4 && S.es[e] > 0) { g.strokeStyle = '#4fa3ff'; g.lineWidth = Math.max(1.5, r * 0.35); g.globalAlpha = 0.4 + 0.6 * Math.min(1, S.es[e] / 100); g.beginPath(); g.arc(x, y, r * 1.45, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
          if (S.esl[e] > 0) { g.strokeStyle = '#7dff9b'; g.lineWidth = 1.2 * st.dpr; g.beginPath(); g.arc(x, y, r * 1.2, 0, Math.PI * 2); g.stroke(); }
          if (S.eh[e] < S.em[e] && kd !== 2) { const w = Math.max(r * 2, t * 0.5), f = Math.max(0, S.eh[e] / S.em[e]); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x - w / 2, y - r - t * 0.16, w, t * 0.08); g.fillStyle = f > 0.5 ? '#7dff9b' : f > 0.25 ? '#ffd166' : '#ff4f6d'; g.fillRect(x - w / 2, y - r - t * 0.16, w * f, t * 0.08); }
        }
        // zmizelí nepřátelé: výbuch (jen efekt)
        let kills = 0;
        for (const [u, v] of seen) if (!alive.has(u)) { seen.delete(u); if (!v[4]) { kills++; for (let i = 0; i < (v[3] === 5 ? 26 : 7); i++) { const a = Math.random() * 6.28, sp = (0.5 + Math.random()) * t * 0.06; parts.push({ x: v[0], y: v[1], vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, l: 1, c: v[2] }); } } }
        if (kills && now - lastPop > 0.09) { lastPop = now; api.sound('soft'); }
        for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx; p.y += p.vy; p.l -= 0.045; if (p.l <= 0) { parts.splice(i, 1); continue; } g.globalAlpha = p.l; g.fillStyle = p.c; g.fillRect(p.x - t * 0.04, p.y - t * 0.04, t * 0.08, t * 0.08); }
        g.globalAlpha = 1;
        // střely a pulzy
        for (let c = 0; c < CELLS; c++) {
          const ty = S.tk[c]; if (ty < 0) continue; const age = Tk - S.tf[c]; if (age > 7) continue;
          const [x0, y0] = cellXY(c), x = x0 * k, y = y0 * k, col = TW[ty].col, f = 1 - age / 8;
          g.globalAlpha = f; g.strokeStyle = col;
          if (ty === 2) { g.lineWidth = Math.max(1.5, t * 0.08); g.beginPath(); g.arc(x, y, (rangeOf(2, S.tl[c]) / U) * t * (age + 1) / 8, 0, Math.PI * 2); g.stroke(); }
          else if (ty === 0) { g.lineWidth = Math.max(1.5, t * 0.07); g.beginPath(); g.moveTo(x, y); g.lineTo((S.fx[c * 10] / U) * t, (S.fx[c * 10 + 1] / U) * t); g.stroke(); }
          else if (ty === 1) { const tx = (S.fx[c * 10] / U) * t, tyy = (S.fx[c * 10 + 1] / U) * t, s = t * (0.4 + (age / 8) * 0.8); g.drawImage(KitAction.glow(col, 10), tx - s, tyy - s, s * 2, s * 2); if (age < 3) { g.lineWidth = Math.max(1, t * 0.05); g.beginPath(); g.moveTo(x, y); g.lineTo(tx, tyy); g.stroke(); } }
          else { g.lineWidth = Math.max(1.5, t * 0.06); g.beginPath(); g.moveTo(x, y); for (let i = 0; i < S.fn[c]; i++) { const tx = (S.fx[c * 10 + i * 2] / U) * t, tyy = (S.fx[c * 10 + i * 2 + 1] / U) * t, px = i ? (S.fx[c * 10 + i * 2 - 2] / U) * t : x, py = i ? (S.fx[c * 10 + i * 2 - 1] / U) * t : y; const mx = (px + tx) / 2 + ((c * 7 + i * 13 + age * 5) % 9 - 4) * t * 0.04, my = (py + tyy) / 2 + ((c * 5 + i * 11 + age * 3) % 9 - 4) * t * 0.04; g.lineTo(mx, my); g.lineTo(tx, tyy); } g.stroke(); }
          g.globalAlpha = 1;
        }
        // značky hráčů
        for (let p = 0; p < S.n; p++) {
          const age = Tk - S.pt[p]; if (S.pc[p] < 0 || age > 150) continue;
          const [x0, y0] = cellXY(S.pc[p]), x = x0 * k, y = y0 * k, f = (age % 30) / 30;
          g.strokeStyle = cols[p]; g.lineWidth = Math.max(2, t * 0.08); g.globalAlpha = 1 - age / 150;
          g.beginPath(); g.arc(x, y, t * (0.35 + f * 0.35), 0, Math.PI * 2); g.stroke();
          g.fillStyle = cols[p]; g.beginPath(); g.moveTo(x, y - t * 0.05); g.lineTo(x - t * 0.18, y - t * 0.4); g.lineTo(x + t * 0.18, y - t * 0.4); g.fill(); g.globalAlpha = 1;
        }
        // výběr políčka, dosah, duch stavby
        if (sel >= 0) {
          const [x0, y0] = cellXY(sel), x = x0 * k, y = y0 * k, ty = S.tk[sel] >= 0 ? S.tk[sel] : ghost ? ghost.t : -1;
          g.strokeStyle = '#fff'; g.lineWidth = Math.max(2, t * 0.07); g.strokeRect(x - t / 2 + 1, y - t / 2 + 1, t - 2, t - 2);
          if (ty >= 0) { const r = (rangeOf(ty, S.tk[sel] >= 0 ? S.tl[sel] : 0) / U) * t; g.fillStyle = TW[ty].col + '18'; g.strokeStyle = TW[ty].col + 'aa'; g.lineWidth = Math.max(1, t * 0.04); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.stroke(); if (S.tk[sel] < 0) { g.globalAlpha = 0.5; towerShape(g, ty, x, y, t * 0.27, TW[ty].col); g.globalAlpha = 1; } }
        }
        // nápisy
        const m = me();
        if (S.over >= 0) st.say(S.won ? `<b>${L('Ubráněno!', 'Defended!')}</b><span>${total(S)} ${L('bodů', 'points')}</span>` : `<b>${L('Reaktor padl', 'Reactor down')}</b><span>${L(`ve vlně ${S.wave + 1}`, `in wave ${S.wave + 1}`)}</span>`, S.won ? '#7dff9b' : '#ff4f6d');
        else if (S.ph === 0 && S.wave === 0) st.say(S.tl0 > PREP - 150 ? `<b>${L('Stavějte!', 'Build!')}</b><span>${esc(M.name)} · ${L('ťukni na volné políčko', 'tap a free tile')}</span>` : '');
        else if (S.ph === 0 && S.tl0 > BREAK - 60) st.say(`<b>${L(`Vlna ${S.wave} ubráněna`, `Wave ${S.wave} cleared`)}</b>`, '#7dff9b');
        else if (S.ph === 1 && S.wt < 45) st.say(`<b>${L(`Vlna ${S.wave + 1}`, `Wave ${S.wave + 1}`)}</b>${program(S.n, S.wave).some((v, i) => i % 3 === 1 && v === 5) ? `<span>${L('Boss!', 'Boss!')}</span>` : ''}`, '#ffd166');
        else st.say('');
        // zvuky (jen efekt)
        if (S.lives < lastLives && S.hitAt !== lastHitAt) { api.sound('error'); KitTouch.buzz(40); }
        lastLives = S.lives; lastHitAt = S.hitAt;
        if (S.wave > lastWave && !S.won) api.sound('star'); lastWave = S.wave;
        if (m >= 0 && S.gt[m] !== lastGiftT && Tk - S.gt[m] < 60) { lastGiftT = S.gt[m]; api.sound('star'); api.toast(L(`${esc(net.players[S.gf[m]].nick)} ti poslal(a) ${GIFT} zlata`, `${esc(net.players[S.gf[m]].nick)} sent you ${GIFT} gold`)); }
        hud(S); foot(S); popup(S);
        if (ghost && (S.tk[ghost.c] >= 0 || performance.now() - ghost.at > 1500)) ghost = null;
      },
      onEnd(S) {
        if (ended) return; ended = true;
        const title = S.won ? L('Bašty ubráněny!', 'The bastions held!') : L(`Reaktor padl ve vlně ${S.wave + 1}`, `The reactor fell in wave ${S.wave + 1}`);
        if (S.won) api.solved({ score: total(S), title }); else api.failed({ score: total(S), title });
      },
    });
    cnt = me() >= 0 ? game.state.lc[me()] : 0;

    function hud(S) {
      const next = S.wave < NW ? program(S.n, S.wave) : null, kinds = [];
      if (next) for (let i = 1; i < next.length; i += 3) if (!kinds.includes(next[i])) kinds.push(next[i]);
      const key = `${S.lives}|${S.wave}|${S.ph}|${total(S)}|${Math.ceil(S.tl0 / 30)}`;
      if (key === hudKey) return; hudKey = key;
      const timer = S.ph === 0 && S.over < 0 ? `<em>${Math.ceil(S.tl0 / 30)} s</em>` : '';
      st.hud.innerHTML = `<div class="bs-hud"><span class="bs-lives ${S.lives <= 5 ? 'low' : ''}"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7" fill="#ffd166"/><circle cx="12" cy="12" r="10.5" fill="none" stroke="#ffd166" stroke-width="1.5" opacity=".5"/></svg><b>${S.lives}</b></span>
        <span class="bs-wave">${L('Vlna', 'Wave')} <b>${Math.min(NW, S.wave + (S.ph === 1 ? 1 : 0))}/${NW}</b>${timer}</span>
        <span class="bs-next-w" title="${L('Další vlna', 'Next wave')}">${S.ph === 0 && next ? kinds.map(k => `<i style="--ec:${EN[k].col}" class="bs-e${k}"></i>`).join('') : ''}</span>
        <span class="bs-score"><b>${total(S)}</b></span></div>`;
    }
    function foot(S) {
      const m = me(), key = `${m >= 0 ? S.g[m] : 0}|${S.role.join()}|${S.g.join()}|${S.in.join()}|${S.ph}|${Math.ceil(S.tl0 / 30)}|${S.built.join()}`;
      if (key === footKey) return; footKey = key;
      $('#bsGold').textContent = m >= 0 ? S.g[m] : '–';
      $('#bsRoles').innerHTML = m >= 0 ? [0, 1, 2, 3].filter(t => S.role[m] & (1 << t)).map(t => `<span class="${S.g[m] >= TW[t].cost ? '' : 'poor'}">${icon(t)}<b>${TW[t].cost}</b></span>`).join('') + `<small>${S.built[m]}/${Math.floor(CAP / S.n)}</small>` : '';
      $('#bsTeam').innerHTML = net.players.map((p, i) => i === m ? '' : `<button class="bs-mate ${S.in[i] ? '' : 'off'}" data-p="${i}" style="--pc:${cols[i]}" ${m < 0 || !S.in[i] || S.g[m] < GIFT || S.over >= 0 ? 'disabled' : ''}>
        <i class="bs-dot"></i><span class="bs-mate-n">${esc(p.nick)}</span><span class="bs-mate-r">${[0, 1, 2, 3].filter(t => S.role[i] & (1 << t)).map(icon).join('')}<b>${S.g[i]}</b></span><em>+${GIFT}</em></button>`).join('');
      const nb = $('#bsNext'); nb.disabled = !(S.ph === 0 && S.over < 0 && m >= 0);
      nb.innerHTML = nb.disabled ? `<span>${S.over >= 0 ? L('Konec', 'Over') : L('Vlna běží', 'Wave on')}</span>` : `<span>${L('Vlna hned', 'Send wave')} <b>▶</b></span><small>+${Math.floor(S.tl0 / 30)} ${L('zlata', 'gold')}</small>`;
      if (!fitted) { fitted = true; refit(); }
    }
    function popup(S) {
      const m = me();
      if (sel < 0 || m < 0 || S.over >= 0) { if (!pop.hidden) { pop.hidden = true; popKey = ''; } if (S.over >= 0) sel = -1; return; }
      const M = MAPS[S.map], ty = S.tk[sel];
      const key = `${sel}|${ty}|${S.tl[sel]}|${S.to[sel]}|${S.g[m]}|${S.role[m]}|${S.built[m]}|${ghost ? ghost.t : -1}`;
      if (key === popKey) return; popKey = key;
      let html = '';
      if (ty >= 0) {
        const lv = S.tl[sel], own = S.to[sel], cost = lv < 2 ? upCost(ty, lv) : 0;
        html = `<div class="bs-pop-h">${icon(ty)}<b>${TW[ty].name}</b><span>${L('úroveň', 'level')} ${lv + 1}/3</span><i style="background:${cols[own] || '#888'}" title="${esc((net.players[own] || {}).nick || '')}"></i></div><p class="bs-pop-t">${TW[ty].tip}</p>
          <div class="bs-pop-b">${lv < 2 ? `<button data-op="u" ${S.g[m] < cost ? 'disabled' : ''}>${L('Vylepšit', 'Upgrade')}<b>${cost}</b></button>` : `<button disabled>${L('Nejvyšší úroveň', 'Max level')}</button>`}
          ${own === m ? `<button data-op="s" class="sell">${L('Prodat', 'Sell')}<b>+${Math.floor((S.tv[sel] * 60) / 100)}</b></button>` : ''}<button data-op="p" class="ping" title="${L('Označit', 'Mark')}">📍</button></div>`;
      } else if (M.build[sel]) {
        const mine = [0, 1, 2, 3].filter(t => S.role[m] & (1 << t)), full = S.built[m] >= Math.floor(CAP / S.n);
        html = `<div class="bs-pop-b">${mine.map(t => `<button data-op="b" data-t="${t}" class="${ghost && ghost.t === t ? 'on' : ''}" ${S.g[m] < TW[t].cost || full ? 'disabled' : ''} style="--tc:${TW[t].col}">${icon(t)}<span>${ghost && ghost.t === t ? L('Postavit', 'Build') : TW[t].name}</span><b>${TW[t].cost}</b></button>`).join('')}<button data-op="p" class="ping" title="${L('Označit pro spoluhráče', 'Mark for teammates')}">📍</button></div>
          <p class="bs-pop-t">${full ? L('Máš postaveno nejvíc věží.', 'You have built your maximum.') : ghost ? TW[ghost.t].tip : L('Vyber věž, nebo označ místo spoluhráčům.', 'Pick a tower, or mark the spot for teammates.')}</p>`;
      } else { pop.hidden = true; return; }
      pop.innerHTML = html; pop.hidden = false;
      // poloha: nad políčkem, u horního okraje pod ním
      const cw = st.cv.clientWidth, ch = st.cv.clientHeight, tp = cw / W, [cx, cy] = [(sel % W) * tp + tp / 2, ((sel / W) | 0) * tp + tp / 2];
      const pw = pop.offsetWidth, ph = pop.offsetHeight, ox = st.cv.offsetLeft, oy = st.cv.offsetTop;
      const left = Math.max(4, Math.min(cw - pw - 4, cx - pw / 2)), top = cy - tp * 0.7 - ph > 4 ? cy - tp * 0.7 - ph : Math.min(ch - ph - 4, cy + tp * 0.7);
      pop.style.left = `${ox + left}px`; pop.style.top = `${oy + top}px`;
    }
    pop.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.disabled || sel < 0) return;
      const op = b.dataset.op, c36 = sel.toString(36);
      if (op === 'b') {
        const t = +b.dataset.t;
        // první ťuknutí ukáže dosah, druhé staví (ochrana před tlustým prstem)
        if (!ghost || ghost.t !== t || ghost.c !== sel) { ghost = { c: sel, t, at: performance.now() + 1e9 }; popKey = ''; api.sound('tap'); return; }
        cmd(`b${t}${c36}`); ghost.at = performance.now(); api.sound('place'); KitTouch.buzz(12); sel = -1;
      } else if (op === 'u') { cmd(`u${c36}`); api.sound('place'); sel = -1; }
      else if (op === 's') { cmd(`s${c36}`); api.sound('erase'); sel = -1; }
      else if (op === 'p') { cmd(`p${c36}`); api.sound('ui'); sel = -1; }
      popKey = '';
    });
    // ťuknutí na mapu: vybrat políčko
    let down = null;
    st.cv.style.touchAction = 'manipulation';
    st.cv.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
    st.cv.addEventListener('pointerup', e => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 20) { down = null; return; } down = null;
      const r = st.cv.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * W), y = Math.floor(((e.clientY - r.top) / r.height) * H);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const c = y * W + x, S = game.state, M = MAPS[S.map];
      if (c === sel || (!M.build[c] && S.tk[c] < 0)) { sel = -1; ghost = null; popKey = ''; return; }
      sel = c; popKey = ''; api.sound('tap');
      if (S.tk[c] < 0) { const mine = [0, 1, 2, 3].filter(t => S.role[game.me] & (1 << t)); ghost = mine.length === 1 && game.me >= 0 ? { c, t: mine[0], at: performance.now() + 1e9 } : null; } else ghost = null;
    });
    st.foot.addEventListener('click', e => {
      const mate = e.target.closest('.bs-mate'); if (mate && !mate.disabled) { cmd(`g${mate.dataset.p}`); api.sound('ui'); KitTouch.buzz(10); return; }
      const nb = e.target.closest('#bsNext'); if (nb && !nb.disabled) { cmd('n'); api.sound('ui'); }
    });
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); removeEventListener('resize', refit); },
      _game: game,
      _state: () => game.state,
      // e2e: střed k-tého volného stavebního políčka v souřadnicích okna
      _tileAt: n => { const S = game.state, M = MAPS[S.map], r = st.cv.getBoundingClientRect(); let i = 0; for (let c = 0; c < CELLS; c++) if (M.build[c] && S.tk[c] < 0 && i++ === n) return { x: r.left + ((c % W) + 0.5) * (r.width / W), y: r.top + (((c / W) | 0) + 0.5) * (r.height / H) }; return null; },
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="bs-art" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#120d34"/><path d="M28 6V40H60V74M92 6V40H60M60 74V96H84V114" stroke="#231b5c" stroke-width="16" fill="none" stroke-linejoin="round"/><path d="M28 6V40H60V74M92 6V40H60M60 74V96H84V114" stroke="#ffffff30" stroke-width="1.5" stroke-dasharray="3 5" fill="none"/>
      <rect x="36" y="50" width="16" height="16" rx="3" fill="#0d0a2a" stroke="#55f6ff" stroke-width="2"/><path d="M44 52L50 58L44 64L38 58Z" fill="#55f6ff"/>
      <rect x="68" y="50" width="16" height="16" rx="3" fill="#0d0a2a" stroke="#ff4fd8" stroke-width="2"/><circle cx="76" cy="58" r="5" fill="none" stroke="#ff4fd8" stroke-width="2.5"/>
      <path d="M52 58H68" stroke="#ffd166" stroke-width="2.5"/><rect x="68" y="70" width="16" height="16" rx="3" fill="#0d0a2a" stroke="#ffd166" stroke-width="2"/><path d="M77 72L71 79H76L74 85L81 77H77Z" fill="#ffd166"/>
      <circle cx="60" cy="82" r="4" fill="#ff9f43"/><circle cx="28" cy="24" r="4.5" fill="#e8e6ff"/><circle cx="92" cy="20" r="3" fill="#ff6bd6"/><circle cx="96" cy="27" r="3" fill="#ff6bd6"/>
      <circle cx="84" cy="112" r="9" fill="#ffd16655"/><circle cx="84" cy="112" r="5" fill="#fff2c4"/><path d="M44 58L60 82" stroke="#55f6ff" stroke-width="1.5"/></svg>`;
  }
  const _hash = S => ({ score: S.score, lives: S.lives, wave: S.wave, ph: S.ph, over: S.over, g: Array.from(S.g), tk: Array.from(S.tk), tl: Array.from(S.tl), ek: Array.from(S.ek), ed: Array.from(S.ed), eh: Array.from(S.eh) });
  return { DIFFS, generate, create, art, icon, MAPS, TW, EN, WAVES, SPECS, program, clone, _hash, W, H, CELLS };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'basty', title: 'BAŠTY', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Kooperativní tower defense: každý staví jiné věže, spolu ubráníte reaktor před 15 vlnami. 2–4 hráči, jen online.', 'Co-op tower defence: everyone builds different towers, together you hold the reactor through 15 waves. 2–4 players, online only.'),
  diffs: Basty.DIFFS, generate: Basty.generate, create: Basty.create, art: Basty.art,
  online: { kind: 'live', min: 2, max: 4, fast: true, coop: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Bašty jsou <b>kooperativní</b> tower defense jen online pro 2 až 4 hráče. Vyhrává nebo prohrává celý tým.</p>
    <ul><li>Nepřátelé jdou ze dvou vstupů (A a B) po cestě k reaktoru. Reaktor vydrží 20 průniků, přežijte 15 vln.</li>
    <li><b>Ťukni na volné políčko</b> a vyber věž, dalším ťuknutím ji postav. Každý smí stavět <b>jen své druhy</b>: ${Basty.icon(0)} laser, ${Basty.icon(1)} plazma, ${Basty.icon(2)} mráz a ${Basty.icon(3)} blesk jsou rozdělené mezi hráče.</li>
    <li>Obrněnce zastaví síla, roj plazma, běžce mráz s laserem a <b>štít</b> Štítonoše jen blesk. Domlouvejte se, kdo postaví co.</li>
    <li><b>Spojení</b>: věž vedle věže jiného hráče střílí o 15 % silněji (nejvýš +30 %).</li>
    <li>Vylepšit smíš i věž spoluhráče svým zlatem. Ťuknutím na spoluhráče dole mu pošleš 25 zlata. 📍 označí místo pro ostatní.</li>
    <li>Odměny se dělí rovným dílem. „Vlna hned“ pošle další vlnu dřív a každý dostane zlato za ušetřené sekundy.</li></ul>`,
    `<p>Bastions is a <b>cooperative</b> online-only tower defence for 2 to 4 players. The whole team wins or loses together.</p>
    <ul><li>Enemies come from two entries (A and B) along the road to the reactor. It survives 20 leaks; hold out for 15 waves.</li>
    <li><b>Tap a free tile</b> and pick a tower, tap again to build it. Everyone builds <b>only their own kinds</b>: ${Basty.icon(0)} laser, ${Basty.icon(1)} plasma, ${Basty.icon(2)} frost and ${Basty.icon(3)} lightning are split between the players.</li>
    <li>Armoured foes need raw power, swarms need plasma, runners need frost with lasers, and a Shield bearer's <b>shield</b> only breaks to lightning. Agree on who builds what.</li>
    <li><b>Link</b>: a tower next to another player's tower fires 15 % harder (up to +30 %).</li>
    <li>You may upgrade a teammate's tower with your own gold. Tap a teammate below to send them 25 gold. 📍 marks a spot for the others.</li>
    <li>Bounties are split evenly. "Send wave" calls the next wave early and everyone gets gold for the seconds saved.</li></ul>`),
});
