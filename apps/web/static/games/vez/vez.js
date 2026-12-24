'use strict';
// ── VĚŽ Z KOSTEK · Windowling, jen online, 2–4 hráči ─────────────────────────
// Hráči se střídají v pokládání kostek na jednu společnou věž se skutečnou fyzikou
// (physics.js, deterministická, takže věž je na všech telefonech stejná).
// Souboj: bezpečně položená kostka +1, nový rekord věže +2, shození −3 (spadlé kostky
// zmizí a staví se dál). Konec po daném počtu kostek, nebo když někdo shodí potřetí.
// Spolu: jedna věž, tři životy, skóre je nejvyšší výška věže.
// Tahy: "m.<tah>.<x>.<r>" náhled pozice (x v osminách kostky, r = natočení po 90°),
// "d.<tah>.<x>.<r>.<otisk>" puštění kostky (otisk stavu odhalí rozejití hry),
// "t.<tah>" vypršel čas a hráč nereaguje: kostka padne tam, kde ji měl naposled.
const Vez = (() => {
  const L = Kit.L, P = VezPhys;
  const TURN = 20000, LATE = 3000, XMAX = 48, STRIKES = 3, LIVES = 3, COOP_MAX = 60;
  const DIFFS = [
    { id: 'souboj', name: L('Souboj', 'Versus'), note: L('Kdo věž shodí, ztrácí body', 'Topple it and lose points') },
    { id: 'spolu', name: L('Spolu', 'Co-op'), note: L('Co nejvyšší věž, 3 životy', 'Tallest tower, 3 lives') },
  ];
  const coop = P_ => P_.diff === 'spolu';
  const perPlayer = n => (n <= 2 ? 10 : n === 3 ? 7 : 6);
  const cm = h => Math.round(h * 10);
  const fmtH = h => { const c = cm(h); return c >= 100 ? `${(c / 100).toFixed(2).replace('.', Kit.LANG === 'en' ? '.' : ',')} m` : `${c} cm`; };

  function generate(seed, diffId) {
    const D = DIFFS.find(d => d.id === diffId) || DIFFS[0];
    const total = P.SHAPES.reduce((a, s) => a + s.w, 0);
    const cache = [];
    // Kostka č. k: vážený los ze seedu, první dvě jsou vždy jednoduché.
    const shape = k => {
      if (cache[k] != null) return cache[k];
      if (k < 2) return (cache[k] = k === 0 ? 1 : 0);
      let r = Kit.rng(Kit.hash(`vez:${seed}:${k}`))() * total, i = 0;
      while (i < P.SHAPES.length - 1 && r >= P.SHAPES[i].w) { r -= P.SHAPES[i].w; i++; }
      return (cache[k] = i);
    };
    return { seed, diff: D.id, D, shape };
  }

  // ── Pravidla nad záznamem tahů ──
  function init(Pz, players, rec) {
    const ids = players.map(p => p.id);
    const S = {
      P: Pz, ids, pres: KitLive.presence(players), W: P.world(), k: 0, np: 0, cur: null, turnAt: 0,
      pv: { x: 0, r: 0 }, score: {}, strikes: {}, placed: {}, lives: LIVES, maxH: 0, over: false, endAt: null,
      cap: coop(Pz) ? COOP_MAX : perPlayer(ids.length) * ids.length, anim: null, last: null, n: 0, desync: false, rec,
    };
    for (const id of ids) { S.score[id] = 0; S.strikes[id] = 0; S.placed[id] = 0; }
    S.cur = ids.length ? ids[Kit.hash(`vez:${Pz.seed}:first`) % ids.length] : null;
    return S;
  }
  function nextPlayer(S, from) {
    const n = S.ids.length, i = S.ids.indexOf(from);
    for (let d = 1; d <= n; d++) { const id = S.ids[(i + d) % n]; if (S.pres.has(id)) return id; }
    return null;
  }
  function newTurn(S, at, who) {
    S.k++; S.cur = who; S.turnAt = at; S.pv = { x: 0, r: 0 };
    if (!who) { S.over = true; S.endAt = at; }
  }
  function doDrop(S, act, x, r, h) {
    const W = S.W, hashNow = P.hash(W);
    if (h && h !== hashNow) S.desync = true;
    const who = S.cur, owner = S.ids.indexOf(who), shape = S.P.shape(S.np);
    const oldMax = S.maxH;
    const before = { score: { ...S.score }, strikes: { ...S.strikes }, lives: S.lives, top: P.top(W), maxH: S.maxH };
    const res = P.drop(W, shape, x / 8, r, owner, S.rec(act.at));
    S.np++; S.placed[who]++;
    const top = P.top(W), fell = res.fell.length;
    let gain = 0, record = false;
    if (fell) {
      if (coop(S.P)) S.lives--; else { gain = -3; S.strikes[who]++; }
    } else {
      gain = 1;
      if (top > oldMax + 0.05) { record = true; if (!coop(S.P) && S.np > 1) gain += 2; }
    }
    if (top > S.maxH) S.maxH = top;
    if (!coop(S.P)) S.score[who] += gain;
    const dur = Math.round(((res.steps + 1) / 2) * (1000 / 60));
    S.anim = { at: act.at, dur, frames: res.frames, ids: res.ids, shapes: res.shapes, owners: res.owners, fell: res.fell, id: res.id };
    S.last = { n: ++S.n, by: who, fell, gain, record, at: act.at, dur, before };
    const at = act.at + dur + 350;
    const end = coop(S.P) ? S.lives <= 0 || S.np >= S.cap : S.strikes[who] >= STRIKES || S.np >= S.cap;
    if (end) { S.over = true; S.endAt = at; S.k++; S.cur = null; return; }
    newTurn(S, at, nextPlayer(S, who));
  }
  function apply(S, act) {
    S.pres.apply(act);
    if (S.over) return;
    const a = act.a;
    if (a[0] === '~') {
      // Kdo odešel, ztrácí tah; když nezbyl nikdo, hra končí.
      if (a === '~off' && act.id === S.cur) newTurn(S, Math.max(S.turnAt, act.at), nextPlayer(S, act.id));
      return;
    }
    let m = /^m\.(\d+)\.(-?\d+)\.([0-3])$/.exec(a);
    if (m) {
      if (+m[1] !== S.k || act.id !== S.cur) return;
      const x = +m[2]; if (x < -XMAX || x > XMAX) return;
      S.pv = { x, r: +m[3] }; S.n++;
      return;
    }
    m = /^d\.(\d+)\.(-?\d+)\.([0-3])\.([0-9a-z]{1,8})$/.exec(a);
    if (m) {
      if (+m[1] !== S.k || act.id !== S.cur) return;
      const x = +m[2]; if (x < -XMAX || x > XMAX) return;
      doDrop(S, act, x, +m[3], m[4]);
      return;
    }
    m = /^t\.(\d+)$/.exec(a);
    if (m && +m[1] === S.k && act.at >= S.turnAt + TURN + LATE && S.cur) doDrop(S, act, S.pv.x, S.pv.r, null);
  }

  // ── Kreslení kostek ──
  function shade(hex, k) {
    const n = parseInt(hex.slice(1), 16), f = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  }
  // Těleso v jeho vlastních souřadnicích (y nahoru), kreslí se už transformované.
  function drawShape(ctx, kids, col, mode) {
    if (mode === 'ghost') {
      ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx, k.oy - k.hy, k.hx * 2, k.hy * 2, 0.08);
      ctx.fillStyle = col + '22'; ctx.fill(); ctx.setLineDash([0.12, 0.1]); ctx.lineWidth = 0.05; ctx.strokeStyle = col + 'aa'; ctx.stroke(); ctx.setLineDash([]);
      return;
    }
    ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx - 0.035, k.oy - k.hy - 0.035, k.hx * 2 + 0.07, k.hy * 2 + 0.07, 0.11);
    ctx.fillStyle = shade(col, -0.62); ctx.fill();
    let y0 = Infinity, y1 = -Infinity; for (const k of kids) { y0 = Math.min(y0, k.oy - k.hy); y1 = Math.max(y1, k.oy + k.hy); }
    const g = ctx.createLinearGradient(0, y1, 0, y0);
    g.addColorStop(0, shade(col, 0.35)); g.addColorStop(0.5, col); g.addColorStop(1, shade(col, -0.3));
    ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx, k.oy - k.hy, k.hx * 2, k.hy * 2, 0.08);
    ctx.fillStyle = g; ctx.fill();
    // lesk a drážky jako na dřevěné kostce
    ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx + 0.1, k.oy + k.hy - 0.16, k.hx * 2 - 0.2, 0.07, 0.035);
    ctx.fillStyle = 'rgba(255,255,255,.38)'; ctx.fill();
    ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx + 0.12, k.oy - k.hy + 0.12, k.hx * 2 - 0.24, k.hy * 2 - 0.24, 0.06);
    ctx.lineWidth = 0.025; ctx.strokeStyle = 'rgba(255,255,255,.16)'; ctx.stroke();
    if (mode === 'hover') { ctx.beginPath(); for (const k of kids) rrect(ctx, k.ox - k.hx, k.oy - k.hy, k.hx * 2, k.hy * 2, 0.08); ctx.lineWidth = 0.05; ctx.strokeStyle = '#fff'; ctx.stroke(); }
  }
  const kidsOf = shapeIdx => P.makeBody(-1, shapeIdx, 0, 0, -1).kids;

  // Hvězdy na pozadí (pevné, jen vzhled).
  const STARS = (() => { const r = Kit.rng(7), a = []; for (let i = 0; i < 90; i++) a.push([r(), r() * 60 - 4, 0.3 + r() * 1.1, r() * 6.28]); return a; })();

  function create(el, Pz, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Věž z kostek se hraje jen online.', 'Block Tower is online only.')}</p>`; return { getState: () => null }; }
    const isCoop = coop(Pz);
    el.innerHTML = `<div class="vz-wrap">
      <div class="vz-top" id="vzTop"></div>
      <div class="vz-turn" id="vzTurn"><span id="vzWho"></span><div class="vz-bar"><i id="vzBar"></i></div></div>
      <div class="vz-stage" id="vzStage">
        <canvas class="vz-canvas" id="vzCv"></canvas>
        <div class="vz-next" id="vzNext"></div>
        <div class="vz-hud" id="vzHud"></div>
        <div class="vz-pop" id="vzPop"></div>
        <p class="vz-drag" id="vzDrag">${L('Táhni prstem doleva a doprava', 'Drag left and right')}</p>
      </div>
      <div class="vz-ctl">
        <button class="vz-rot" id="vzRotL" aria-label="${L('Otočit doleva', 'Rotate left')}"><svg viewBox="0 0 24 24"><path d="M9 4 4 9l5 5M4.5 9H14a6 6 0 0 1 0 12h-3"/></svg></button>
        <button class="vz-drop" id="vzDrop">${L('Pustit', 'Drop')}</button>
        <button class="vz-rot" id="vzRotR" aria-label="${L('Otočit doprava', 'Rotate right')}"><svg viewBox="0 0 24 24"><path d="m15 4 5 5-5 5m4.5-5H10a6 6 0 0 0 0 12h3"/></svg></button>
      </div></div>`;
    const $ = s => el.querySelector(s);
    const cv = $('#vzCv'), ctx = cv.getContext('2d'), stage = $('#vzStage');
    const top = $('#vzTop'), who = $('#vzWho'), bar = $('#vzBar'), turnEl = $('#vzTurn'), nextEl = $('#vzNext'), hud = $('#vzHud'), pop = $('#vzPop'), dragTip = $('#vzDrag');
    const dropBtn = $('#vzDrop'), rotL = $('#vzRotL'), rotR = $('#vzRotR');
    // Snímky animace jen pro nedávné tahy (při přehrávání starého záznamu se nekreslí).
    const rec = at => net.now() - at < 12000;
    let W = 0, H = 0, dpr = 1, sc = 30, camB = -2.5, camT = null, shake = 0;
    const mine = { k: -1, x: 0, r: 0, sentK: -1, tSent: -1, tips: 0, moveAt: 0, moves: 0, pending: null };
    let lastN = -1, lastHud = '', lastAnimSeen = null, pvx = 0, pvr = 0, lastTurnK = -1;

    function size() {
      const r = stage.getBoundingClientRect();
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      W = Math.max(200, r.width); H = Math.max(260, r.height);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
      sc = Math.min(W / 11, H / 13);
    }
    size();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(size) : null; if (ro) ro.observe(stage);

    const myTurn = (S, t) => !S.over && S.cur === net.me && t >= S.turnAt;
    const toS = (x, y) => [W / 2 + x * sc, H - (y - camB) * sc];

    function sendMove(S, force) {
      const t = performance.now();
      if (mine.moves >= 14 && !force) return;
      if (!force && t - mine.moveAt < 300) { clearTimeout(mine.pending); mine.pending = setTimeout(() => sendMove(game.state, true), 320 - (t - mine.moveAt)); return; }
      clearTimeout(mine.pending);
      if (S.k !== mine.k || !myTurn(S, net.now())) return;
      if (S.pv.x === mine.x && S.pv.r === mine.r) return;
      mine.moveAt = t; mine.moves++;
      net.send(`m.${S.k}.${mine.x}.${mine.r}`);
    }
    function doDropMine(S) {
      if (!myTurn(S, net.now()) || mine.sentK === S.k) return;
      mine.sentK = S.k; clearTimeout(mine.pending);
      api.sound('place');
      net.send(`d.${S.k}.${mine.x}.${mine.r}.${P.hash(S.W)}`);
    }

    // ── vykreslení ──
    function draw(S, t) {
      const anim = S.anim && t < S.anim.at + S.anim.dur + 120 && S.anim.frames.length ? S.anim : null;
      const towerTop = P.top(S.W);
      // kamera: věž + prostor pro kostku nad ní
      const want = Math.max(-2.5, towerTop + 6.2 - H / sc);
      camB += (want - camB) * 0.06;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // obloha
      const g = ctx.createLinearGradient(0, 0, 0, H);
      const lift = Math.min(1, Math.max(0, camB / 30));
      g.addColorStop(0, lift > 0.5 ? '#05031a' : '#0a0727'); g.addColorStop(0.6, '#1a1145'); g.addColorStop(1, '#2d1650');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (const [sx, sy, sr, ph] of STARS) {
        const [, py] = toS(0, sy + camB * 0.6); const y = ((py % (H + 20)) + H + 20) % (H + 20) - 10;
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(t / 900 + ph)); ctx.fillStyle = '#fff';
        ctx.fillRect(sx * W, y, sr, sr);
      }
      ctx.globalAlpha = 1;
      ctx.save();
      if (shake > 0) { ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake); shake *= 0.9; if (shake < 0.3) shake = 0; }
      // měřítko výšky po metru (10 kostek)
      ctx.font = `600 ${Math.max(10, sc * 0.34)}px Space Grotesk, sans-serif`; ctx.textAlign = 'left';
      for (let m = 5; m < camB + H / sc + 5; m += 5) {
        const [, y] = toS(0, m); if (y < -10 || y > H + 10) continue;
        ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(0, y, W, 1);
        ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillText(fmtH(m), 8, y - 4);
      }
      // rekord
      const maxH = anim && S.last ? S.last.before.maxH : S.maxH;
      if (maxH > 0.5) {
        const [, y] = toS(0, maxH);
        ctx.strokeStyle = 'rgba(255,209,102,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#ffd166'; ctx.textAlign = 'right'; ctx.fillText(`${L('rekord', 'best')} ${fmtH(maxH)}`, W - 8, y - 5); ctx.textAlign = 'left';
      }
      // skála a plošina
      const [px0, py0] = toS(-P.PLAT, 0), [px1] = toS(P.PLAT, 0);
      const rock = ctx.createLinearGradient(0, py0, 0, H + 40);
      rock.addColorStop(0, '#3b2f6b'); rock.addColorStop(1, '#120c2e');
      ctx.fillStyle = rock; ctx.beginPath(); ctx.moveTo(px0 - sc * 0.2, py0); ctx.lineTo(px1 + sc * 0.2, py0);
      ctx.lineTo(px1 + sc * 0.9, py0 + sc * 3); ctx.lineTo(px1 + sc * 0.4, H + 60); ctx.lineTo(px0 - sc * 0.6, H + 60); ctx.lineTo(px0 - sc * 0.8, py0 + sc * 2.6); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#8b7cff'; ctx.fillRect(px0 - sc * 0.2, py0, px1 - px0 + sc * 0.4, Math.max(2, sc * 0.12));
      ctx.fillStyle = 'rgba(139,124,255,.25)'; ctx.fillRect(px0 - sc * 0.2, py0 - 3, px1 - px0 + sc * 0.4, 3);
      // tělesa
      const color = owner => (owner >= 0 ? KitLive.COLORS[owner % KitLive.COLORS.length] : '#888888');
      const body = (x, y, c, s, shape, owner, mode) => {
        const [sx, sy] = toS(x, y);
        ctx.save(); ctx.translate(sx, sy); ctx.scale(sc, -sc); ctx.transform(c, s, -s, c, 0, 0);
        drawShape(ctx, kidsOf(shape), color(owner), mode); ctx.restore();
      };
      if (anim) {
        const f = Math.max(0, Math.min(anim.frames.length - 1, Math.floor((t - anim.at) / (1000 / 60))));
        const fr = anim.frames[f];
        for (let i = 0; i < anim.ids.length; i++) body(fr[i * 4], fr[i * 4 + 1], fr[i * 4 + 2], fr[i * 4 + 3], anim.shapes[i], anim.owners[i], anim.ids[i] === anim.id && f < 6 ? 'hover' : '');
      } else for (const b of S.W.bodies) if (!b.stat) body(b.x, b.y, b.c, b.s, b.shape, b.owner, '');
      // kostka na tahu: náhled nad věží, svislé vodítko a stín dopadu
      if (!anim && !S.over && S.cur && t >= S.turnAt - 50) {
        const meTurn = S.cur === net.me;
        const x = meTurn && mine.k === S.k ? mine.x : S.pv.x, r = meTurn && mine.k === S.k ? mine.r : S.pv.r;
        pvx += (x / 8 - pvx) * (meTurn ? 0.6 : 0.25); pvr = r;
        const shape = S.P.shape(S.np), b = P.makeBody(-1, shape, pvx, pvr, -1), bb = P.aabb(b);
        const hy = towerTop + 2.5 - bb[1];
        const land = P.landing(S.W, shape, pvx, pvr);
        const col = color(S.ids.indexOf(S.cur));
        const [gx] = toS(pvx, 0), [, gy0] = toS(0, hy + bb[1]), [, gy1] = toS(0, land == null ? -3 : land + bb[1]);
        ctx.strokeStyle = col + '55'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.moveTo(gx, gy0); ctx.lineTo(gx, gy1); ctx.stroke(); ctx.setLineDash([]);
        if (land != null) body(pvx, land, b.c, b.s, shape, S.ids.indexOf(S.cur), 'ghost');
        const bob = Math.sin(t / 260) * 0.05;
        body(pvx, hy + bob, b.c, b.s, shape, S.ids.indexOf(S.cur), meTurn ? 'hover' : '');
      }
      ctx.restore();
      // mlha v propasti
      const fog = ctx.createLinearGradient(0, H - sc * 2.2, 0, H);
      fog.addColorStop(0, 'rgba(45,22,80,0)'); fog.addColorStop(1, 'rgba(45,22,80,.85)');
      ctx.fillStyle = fog; ctx.fillRect(0, H - sc * 2.2, W, sc * 2.2);
    }

    function nextHtml(S) {
      const items = [S.np + 1, S.np + 2].filter(k => k < S.cap).map(k => {
        const kids = kidsOf(S.P.shape(k));
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const q of kids) { x0 = Math.min(x0, q.ox - q.hx); x1 = Math.max(x1, q.ox + q.hx); y0 = Math.min(y0, q.oy - q.hy); y1 = Math.max(y1, q.oy + q.hy); }
        const pad = 0.2, vb = `${x0 - pad} ${-y1 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;
        return `<svg viewBox="${vb}">${kids.map(q => `<rect x="${q.ox - q.hx}" y="${-(q.oy + q.hy)}" width="${q.hx * 2}" height="${q.hy * 2}" rx=".08"/>`).join('')}</svg>`;
      });
      return items.length ? `<small>${L('Další', 'Next')}</small>${items.join('')}` : '';
    }

    function ui(S, t) {
      const meTurn = myTurn(S, t);
      // dokud kostka padá, ukazujeme stav před tahem (výsledek až po dopadu)
      const B = S.last && t < S.last.at + Math.min(S.last.dur, 900) ? S.last.before : { score: S.score, strikes: S.strikes, lives: S.lives, top: P.top(S.W), maxH: S.maxH };
      top.innerHTML = KitLive.scoreboard(net, isCoop ? null : B.score, { off: id => !S.pres.has(id) });
      const curName = S.cur ? KitLive.esc(KitLive.nickOf(net, S.cur)) : '';
      turnEl.style.setProperty('--pc', S.cur ? KitLive.colorOf(net, S.cur) : '#888');
      who.innerHTML = S.over ? L('Konec hry', 'Game over') : S.cur === net.me ? `<b>${L('Tvůj tah', 'Your turn')}</b> · ${KitLive.esc(P.SHAPES[S.P.shape(S.np)][Kit.LANG === 'en' ? 'en' : 'cs'])}` : `${L('Hraje', 'Playing:')} <b>${curName}</b>`;
      nextEl.innerHTML = nextHtml(S);
      const left = S.cap - S.np;
      const hearts = isCoop ? `<span class="vz-hearts">${Array.from({ length: LIVES }, (_, i) => `<i class="${i < B.lives ? 'on' : ''}"></i>`).join('')}</span>` : `<span>${L('Shození', 'Topples')} <b>${B.strikes[net.me] || 0}/${STRIKES}</b></span>`;
      hud.innerHTML = `${hearts}<span>${L('Výška', 'Height')} <b>${fmtH(B.top)}</b></span><span>${L('Zbývá', 'Left')} <b>${left}</b></span>${S.desync ? `<span class="vz-warn">${L('Hra se rozešla', 'Out of sync')}</span>` : ''}`;
      dropBtn.disabled = !meTurn || mine.sentK === S.k; rotL.disabled = rotR.disabled = dropBtn.disabled;
      el.querySelector('.vz-wrap').classList.toggle('mine', S.cur === net.me && !S.over);
    }

    function popup(text, cls, col) {
      pop.innerHTML = `<b class="${cls}" style="--pc:${col}">${text}</b>`;
      pop.classList.remove('go'); void pop.offsetWidth; pop.classList.add('go');
    }

    const game = KitLive.run({
      net, init: () => init(Pz, net.players, rec), apply,
      render(S, t, dirty) {
        if (S.k !== mine.k) { mine.k = S.k; mine.x = S.pv.x; mine.r = S.pv.r; mine.moves = 0; }
        if (S.n !== lastN || dirty) { lastN = S.n; ui(S, t); }
        // výsledek tahu ukážeme, až dopadne
        if (S.last && S.anim && lastAnimSeen !== S.last.n && t >= S.anim.at + Math.min(S.anim.dur, 900)) {
          lastAnimSeen = S.last.n;
          if (t - S.anim.at < 8000) {
            const L_ = S.last, col = KitLive.colorOf(net, L_.by);
            if (L_.fell) { api.sound('error'); shake = 14; popup(isCoop ? L(`Spadlo! Zbývá ${S.lives} ${S.lives === 1 ? 'život' : 'životy'}`, `It fell! ${S.lives} ${S.lives === 1 ? 'life' : 'lives'} left`) : L('Spadlo! −3', 'It fell! −3'), 'bad', col); if (navigator.vibrate) navigator.vibrate(120); }
            else if (L_.record) { api.sound('line'); popup(isCoop ? `${L('Rekord', 'Record')} ${fmtH(S.maxH)}` : L(`Rekord! +${L_.gain}`, `Record! +${L_.gain}`), 'good', col); }
            else { api.sound('soft'); if (!isCoop) popup('+1', 'ok', col); }
          }
          ui(S, t);
        }
        // začátek tahu
        if (lastTurnK !== S.k && t >= S.turnAt) { lastTurnK = S.k; ui(S, t); if (S.cur === net.me && !S.over && t - S.turnAt < 3000) { api.sound('star'); if (++mine.tips <= 2) dragTip.classList.add('show'); clearTimeout(mine.tipT); mine.tipT = setTimeout(() => dragTip.classList.remove('show'), 3500); if (navigator.vibrate) navigator.vibrate(30); } }
        // odpočet tahu
        const leftMs = S.over || !S.cur ? 0 : Math.max(0, Math.min(TURN, S.turnAt + TURN - t));
        bar.style.transform = `scaleX(${t < S.turnAt ? 1 : leftMs / TURN})`;
        turnEl.classList.toggle('hot', leftMs > 0 && leftMs < 5000 && t >= S.turnAt);
        if (!S.over && S.cur) {
          if (S.cur === net.me && t >= S.turnAt + TURN) doDropMine(S);
          else if (S.cur !== net.me && t >= S.turnAt + TURN + LATE + 400 && mine.tSent !== S.k) { mine.tSent = S.k; net.send(`t.${S.k}`); }
        }
        draw(S, t);
      },
      endAt: S => (S.over ? S.endAt : null),
      grace: 800,
      onEnd(S) {
        const score = isCoop ? cm(S.maxH) : Math.max(0, S.score[net.me] || 0);
        api.solved({ score, title: isCoop ? L(`Věž měřila ${fmtH(S.maxH)}`, `The tower reached ${fmtH(S.maxH)}`) : L(`${score} ${score === 1 ? 'bod' : score < 5 && score > 0 ? 'body' : 'bodů'}`, `${score} point${score === 1 ? '' : 's'}`) });
      },
    });

    // ── ovládání: tah prstem kdekoli na ploše posouvá kostku, tlačítka otáčí a pouštějí ──
    let drag = null;
    stage.addEventListener('pointerdown', e => {
      const S = game.state; if (!myTurn(S, net.now()) || mine.sentK === S.k) return;
      drag = { id: e.pointerId, x0: e.clientX, v0: mine.x }; stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
      dragTip.classList.remove('show');
    });
    stage.addEventListener('pointermove', e => {
      if (!drag || e.pointerId !== drag.id) return;
      const S = game.state; if (!myTurn(S, net.now())) return;
      const nx = Math.max(-XMAX, Math.min(XMAX, drag.v0 + Math.round(((e.clientX - drag.x0) / sc) * 8)));
      if (nx !== mine.x) { mine.x = nx; if (nx % 4 === 0) api.sound('soft'); sendMove(S); }
    });
    const up = e => { if (drag && e.pointerId === drag.id) { drag = null; sendMove(game.state, true); } };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    const rotate = d => { const S = game.state; if (!myTurn(S, net.now()) || mine.sentK === S.k) return; mine.r = (mine.r + d + 4) & 3; api.sound('tap'); sendMove(S, true); };
    rotL.onclick = () => rotate(1); rotR.onclick = () => rotate(-1);
    dropBtn.onclick = () => doDropMine(game.state);
    const key = e => {
      const S = game.state; if (!myTurn(S, net.now())) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { mine.x = Math.max(-XMAX, Math.min(XMAX, mine.x + (e.key === 'ArrowLeft' ? -2 : 2))); sendMove(S); e.preventDefault(); }
      else if (e.key === 'ArrowUp' || e.key === 'q' || e.key === 'e') { rotate(e.key === 'e' ? -1 : 1); e.preventDefault(); }
      else if (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown') { doDropMine(S); e.preventDefault(); }
    };
    addEventListener('keydown', key);

    return {
      getState: () => null,
      destroy() { game.stop(); if (ro) ro.disconnect(); removeEventListener('keydown', key); clearTimeout(mine.pending); },
      _state: () => game.state,
      _hash: () => P.hash(game.state.W),
      _mine: () => ({ ...mine }),
      _set: (x, r) => { mine.x = x; mine.r = r; },
    };
  }

  function art(el) {
    const blocks = [[-2.5, 0, 5, 1, '#55f6ff'], [-1.5, 1, 1, 2, '#ff4fd8'], [0.5, 1, 1, 2, '#ffd166'], [-2, 3, 4, 0.6, '#7dff9b'], [-0.5, 3.6, 1, 1, '#ff4fd8'], [-1.4, 4.6, 2.8, 0.9, '#55f6ff']];
    el.innerHTML = `<svg class="vz-art" viewBox="-3.4 -6.8 6.8 7.6"><rect x="-3" y="0" width="6" height="0.6" rx=".1" fill="#8b7cff"/>${blocks.map(([x, y, w, h, c], i) => `<rect x="${x}" y="${-(y + h)}" width="${w}" height="${h}" rx=".12" fill="${c}" stroke="#07051a" stroke-width=".08" transform="rotate(${i === 5 ? -6 : 0} 0 ${-(y + h / 2)})"/>`).join('')}</svg>`;
  }

  return { DIFFS, TURN, generate, init, apply, create, art };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'vez', title: 'VĚŽ Z KOSTEK', wording: 'play', onlineOnly: true,
  tagline: Kit.L('Stavějte spolu jednu věž se skutečnou fyzikou. Střídáte se v pokládání kostek, a komu věž spadne, ten ztrácí. Nebo hrajte spolu na co nejvyšší věž. 2–4 hráči, jen online.', 'Build one tower with real physics. Take turns placing blocks, and whoever topples it loses points. Or team up for the tallest tower. 2–4 players, online only.'),
  diffs: Vez.DIFFS, generate: Vez.generate, create: Vez.create, art: Vez.art,
  online: { kind: 'live', min: 2, max: 4, coop: d => d === 'spolu', unit: d => (d === 'spolu' ? 'cm' : Kit.L('bodů', 'points')) },
  rules: Kit.L(`<p>Věž z kostek se hraje jen online, ve 2 až 4 hráčích, na jedné společné věži se <b>skutečnou fyzikou</b>.</p>
    <ul><li>Na tahu je vždy jeden hráč. <b>Táhni prstem</b> doleva a doprava, tlačítky kostku <b>otoč</b> a pak ji <b>pusť</b>. Tečkovaný obrys ukazuje, kam dopadne.</li>
    <li>Na tah máš 20 sekund, pak kostka spadne sama.</li>
    <li>Kostky mají různé tvary: trámy, prkna, sloupy, elka, mosty… Nahoře vidíš, které přijdou.</li>
    <li>Cokoli spadne z plošiny, zmizí v propasti a věž se staví dál.</li>
    <li><b>Souboj:</b> položená kostka +1, nový rekord výšky +2, shození −3. Kdo shodí potřetí, hra končí. Vyhrává nejvíc bodů.</li>
    <li><b>Spolu:</b> stavíte jednu věž co nejvýš. Máte 3 životy, každé shození jeden stojí.</li></ul>`,
    `<p>Block Tower is online only, for 2 to 4 players, on one shared tower with <b>real physics</b>.</p>
    <ul><li>One player is on turn. <b>Drag</b> left and right, <b>rotate</b> with the buttons, then <b>drop</b>. The dotted outline shows where it lands.</li>
    <li>You have 20 seconds per turn, then the block drops by itself.</li>
    <li>Blocks come in many shapes: beams, planks, pillars, L blocks, arches… The next ones are shown at the top.</li>
    <li>Whatever falls off the platform is lost in the abyss, and the tower goes on.</li>
    <li><b>Versus:</b> a placed block +1, a new height record +2, a topple −3. The third topple by one player ends the game. Most points wins.</li>
    <li><b>Co-op:</b> build one tower as tall as you can. You have 3 lives; every topple costs one.</li></ul>`),
});
