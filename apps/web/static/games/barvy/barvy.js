'use strict';
// ── BAREVNÁ BITVA · Windowling, jen online, 2–6 hráčů ───────────────────────
// Každý hráč je kulička s barvou a kudy jede, tudy maluje. Ovládá se plovoucí páčkou
// (palec kdekoli na hřišti). Za 90 sekund vyhrává, kdo má zabarvenou největší plochu.
// Na hřišti se objevují bonusy: barevná bomba (velká kaňka), turbo a široký štětec.
// Simulace KitAction: jen celá čísla, mřížka 40 × 60 políček, poloha v 1/256 políčka.
const Barvy = (() => {
  const L = Kit.L, F = KitAction.fx;
  const W = 40, H = 60, U = 256, COUNT = 90, PLAY = 90 * 30, R_BALL = 300, BRUSH = 400, BIG_BRUSH = 700, BOMB = 5 * U;
  const SPEEDS = [0, 40, 62, 80], BOOST = 120, WIDE = 150, BONUS_EVERY = 150, MAX_BONUS = 2;
  const DIFFS = [{ id: 'normal', name: L('90 sekund', '90 seconds') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { a: 0, m: 0 };

  // ── Simulace ──
  function init(ctx) {
    const n = ctx.players.length;
    const S = { n, grid: new Uint8Array(W * H), cnt: new Int32Array(n + 1), x: new Int32Array(n), y: new Int32Array(n), a: new Int32Array(n),
      in: new Uint8Array(n).fill(1), boost: new Int32Array(n), wide: new Int32Array(n), t: 0, over: -1, rs: ctx.seed | 0,
      bx: new Int32Array(MAX_BONUS), by: new Int32Array(MAX_BONUS), bk: new Int8Array(MAX_BONUS).fill(-1), boom: new Int32Array(4).fill(-1) };
    S.cnt[0] = W * H;
    let r; [S.rs, r] = F.rnd(S.rs); const rot = r & 1023;
    const RX = (W / 2 - 6) * U, RY = (H / 2 - 8) * U;
    for (let i = 0; i < n; i++) {
      const ang = (rot + Math.floor((i * 1024) / n)) & 1023;
      S.x[i] = (W / 2) * U + Math.trunc((F.icos(ang) * RX) / 4096); S.y[i] = (H / 2) * U + Math.trunc((F.isin(ang) * RY) / 4096);
      S.a[i] = (ang + 512) & 1023;
      paint(S, i, S.x[i], S.y[i], BIG_BRUSH);
    }
    return S;
  }
  // zabarví políčka, jejichž střed leží v kruhu (cx, cy, r)
  function paint(S, p, cx, cy, r) {
    const x0 = Math.max(0, Math.floor((cx - r) / U)), x1 = Math.min(W - 1, Math.floor((cx + r) / U));
    const y0 = Math.max(0, Math.floor((cy - r) / U)), y1 = Math.min(H - 1, Math.floor((cy + r) / U)), rr = r * r, c = p + 1;
    for (let y = y0; y <= y1; y++) {
      const dy = y * U + U / 2 - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x * U + U / 2 - cx;
        if (dx * dx + dy * dy > rr) continue;
        const i = y * W + x, o = S.grid[i];
        if (o === c) continue;
        S.cnt[o]--; S.cnt[c]++; S.grid[i] = c;
      }
    }
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    S.t++;
    for (let p = 0; p < S.n; p++) if (inp[p] === null) S.in[p] = 0;
    if (S.t <= COUNT) return;
    const play = S.t - COUNT;
    if (play > PLAY) { S.over = t; return; }
    // bonusy
    if (play % BONUS_EVERY === 0) {
      for (let b = 0; b < MAX_BONUS; b++) {
        if (S.bk[b] >= 0) continue;
        let r1, r2, r3; [S.rs, r1] = F.rnd(S.rs ^ t); [S.rs, r2] = F.rnd(S.rs); [S.rs, r3] = F.rnd(S.rs);
        S.bx[b] = (3 + (r1 % (W - 6))) * U + U / 2; S.by[b] = (4 + (r2 % (H - 8))) * U + U / 2; S.bk[b] = r3 % 3;
        break;
      }
    }
    for (let p = 0; p < S.n; p++) {
      if (!S.in[p]) continue;
      const v = inp[p] || NEUTRAL;
      let sp = SPEEDS[v.m] || 0;
      if (S.boost[p] > 0) { S.boost[p]--; sp = Math.trunc((sp * 8) / 5); }
      if (S.wide[p] > 0) S.wide[p]--;
      if (sp) {
        S.a[p] = (v.a * 16) & 1023;
        S.x[p] = F.clamp(S.x[p] + Math.trunc((F.icos(S.a[p]) * sp) / 4096), R_BALL, W * U - R_BALL);
        S.y[p] = F.clamp(S.y[p] + Math.trunc((F.isin(S.a[p]) * sp) / 4096), R_BALL, H * U - R_BALL);
      }
    }
    // srážky kuliček: rozstrčí se od sebe
    for (let i = 0; i < S.n; i++) for (let j = i + 1; j < S.n; j++) {
      if (!S.in[i] || !S.in[j]) continue;
      const dx = S.x[j] - S.x[i], dy = S.y[j] - S.y[i], d = F.isqrt(dx * dx + dy * dy), min = R_BALL * 2;
      if (d >= min) continue;
      const push = (min - d + 1) >> 1;
      const nx = d ? Math.trunc((dx * 4096) / d) : 4096, ny = d ? Math.trunc((dy * 4096) / d) : 0;
      S.x[i] = F.clamp(S.x[i] - Math.trunc((nx * push) / 4096), R_BALL, W * U - R_BALL); S.y[i] = F.clamp(S.y[i] - Math.trunc((ny * push) / 4096), R_BALL, H * U - R_BALL);
      S.x[j] = F.clamp(S.x[j] + Math.trunc((nx * push) / 4096), R_BALL, W * U - R_BALL); S.y[j] = F.clamp(S.y[j] + Math.trunc((ny * push) / 4096), R_BALL, H * U - R_BALL);
    }
    for (let p = 0; p < S.n; p++) {
      if (!S.in[p]) continue;
      paint(S, p, S.x[p], S.y[p], S.wide[p] > 0 ? BIG_BRUSH : BRUSH);
      for (let b = 0; b < MAX_BONUS; b++) {
        if (S.bk[b] < 0) continue;
        const dx = S.bx[b] - S.x[p], dy = S.by[b] - S.y[p];
        if (dx * dx + dy * dy > (R_BALL + 350) ** 2) continue;
        const k = S.bk[b]; S.bk[b] = -1;
        if (k === 0) { paint(S, p, S.bx[b], S.by[b], BOMB); S.boom[0] = S.bx[b]; S.boom[1] = S.by[b]; S.boom[2] = t; S.boom[3] = p; }
        else if (k === 1) S.boost[p] = BOOST;
        else S.wide[p] = WIDE;
      }
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => `${v.a}.${v.m}`,
    decode: s => { const m = /^(\d{1,2})\.([0-3])$/.exec(s); if (!m || +m[1] > 63) return undefined; return { a: +m[1], m: +m[2] }; },
  };
  const pct = (S, p) => Math.round((S.cnt[p + 1] * 100) / (W * H));

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const st = KitAction.stage(el, W, H, { reserve: 180 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    const rgb = cols.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
    st.cv.classList.add('bb-field');
    st.foot.innerHTML = `<div class="bb-time"><i></i></div><p class="bb-tip">${L('Palcem kdekoli po hřišti: kam táhneš, tam jedeš a maluješ.', 'Thumb anywhere on the field: drag to move and paint.')}</p>`;
    const bar = st.foot.querySelector('.bb-time i');
    // barva: vrstva, do které se přimalovávají jen změněná políčka jako kapky (přesahují do sousedů,
    // novější barva leží navrch jako opravdová barva); pod ní rozmazaná kopie jako záře
    const layer = document.createElement('canvas'), lctx = layer.getContext('2d'), drawn = new Uint8Array(W * H);
    const small = document.createElement('canvas'); small.width = W; small.height = H;
    const sctx = small.getContext('2d'), img = sctx.createImageData(W, H);
    let hudKey = '', lastSec = -1, lastBoom = -1, lastGrid = -1;
    function drop(i, o, k) {
      const x = (i % W) * k + k / 2, y = ((i / W) | 0) * k + k / 2;
      lctx.fillStyle = cols[o - 1]; lctx.beginPath(); lctx.arc(x, y, k * 0.78, 0, Math.PI * 2); lctx.fill();
      lctx.fillStyle = 'rgba(255,255,255,0.07)'; lctx.beginPath(); lctx.arc(x - k * 0.18, y - k * 0.2, k * 0.3, 0, Math.PI * 2); lctx.fill();
    }
    const me = () => (game ? game.me : -1);
    const icons = ['✸', '»', '◎'], iconCol = ['#ff7a3d', '#7dff9b', '#ffd166'];
    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, grid: S.grid.slice(), cnt: S.cnt.slice(), x: S.x.slice(), y: S.y.slice(), a: S.a.slice(), in: S.in.slice(), boost: S.boost.slice(), wide: S.wide.slice(), bx: S.bx.slice(), by: S.by.slice(), bk: S.bk.slice(), boom: S.boom.slice() }),
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, k = st.scale, w = st.cv.width, h = st.cv.height;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        g.fillStyle = '#0d0a22'; g.fillRect(0, 0, w, h);
        // jemná šachovnice podkladu
        g.fillStyle = 'rgba(255,255,255,0.025)';
        for (let y = 0; y < H; y += 2) for (let x = (y / 2) % 2 ? 2 : 0; x < W; x += 4) g.fillRect(x * k, y * k, 2 * k, 2 * k);
        if (layer.width !== w || layer.height !== h) { layer.width = w; layer.height = h; drawn.fill(0); }
        if (T !== lastGrid) {
          lastGrid = T; const d = img.data;
          for (let i = 0; i < W * H; i++) {
            const o = S.grid[i], j = i * 4;
            if (o) { const c = rgb[o - 1]; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; } else d[j + 3] = 0;
            if (o !== drawn[i]) { drawn[i] = o; if (o) drop(i, o, k); else lctx.clearRect((i % W) * k, ((i / W) | 0) * k, k, k); }
          }
          sctx.putImageData(img, 0, 0);
        }
        g.imageSmoothingEnabled = true;
        g.globalAlpha = 0.4; g.drawImage(small, -1.5 * k, -1.5 * k, w + 3 * k, h + 3 * k);
        g.globalAlpha = 1; g.drawImage(layer, 0, 0);
        // bonusy
        for (let b = 0; b < MAX_BONUS; b++) {
          if (S.bk[b] < 0) continue;
          const x = (S.bx[b] / U) * k, y = (S.by[b] / U) * k, s = k * (1.6 + 0.2 * Math.sin(T * 0.25)), sp = KitAction.glow(iconCol[S.bk[b]], 8);
          g.drawImage(sp, x - s * 1.6, y - s * 1.6, s * 3.2, s * 3.2);
          g.fillStyle = '#0d0a22'; g.beginPath(); g.arc(x, y, s * 0.8, 0, Math.PI * 2); g.fill();
          g.fillStyle = iconCol[S.bk[b]]; g.font = `700 ${s * 1.2}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(icons[S.bk[b]], x, y + s * 0.05);
        }
        // výbuch bomby: rozšiřující se kruh
        if (S.boom[2] >= 0 && T - S.boom[2] < 15) {
          const f = (T - S.boom[2]) / 15; g.strokeStyle = cols[S.boom[3]]; g.globalAlpha = 1 - f; g.lineWidth = 3 * st.dpr;
          g.beginPath(); g.arc((S.boom[0] / U) * k, (S.boom[1] / U) * k, (BOMB / U) * k * (0.4 + f), 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
        }
        if (S.boom[2] !== lastBoom && S.boom[2] >= 0) { lastBoom = S.boom[2]; if (S.boom[3] === me()) { api.sound('win'); KitTouch.buzz(40); } }
        // kuličky
        for (let p = 0; p < S.n; p++) {
          const x = ((prev.x[p] + (S.x[p] - prev.x[p]) * alpha) / U) * k, y = ((prev.y[p] + (S.y[p] - prev.y[p]) * alpha) / U) * k, r = (R_BALL / U) * k;
          g.globalAlpha = S.in[p] ? 1 : 0.3;
          const sp = KitAction.glow(cols[p], 8), s = r * (S.boost[p] > 0 ? 3.4 : 2.6);
          g.drawImage(sp, x - s, y - s, s * 2, s * 2);
          g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
          g.fillStyle = cols[p]; g.beginPath(); g.arc(x, y, r * 0.72, 0, Math.PI * 2); g.fill();
          // směr
          const ax = F.icos(S.a[p]) / 4096, ay = F.isin(S.a[p]) / 4096;
          g.fillStyle = '#fff'; g.beginPath(); g.arc(x + ax * r * 0.45, y + ay * r * 0.45, r * 0.22, 0, Math.PI * 2); g.fill();
          if (S.wide[p] > 0) { g.strokeStyle = '#ffd166'; g.lineWidth = 2 * st.dpr; g.beginPath(); g.arc(x, y, (BIG_BRUSH / U) * k, 0, Math.PI * 2); g.stroke(); }
          if (p === me()) { g.strokeStyle = '#fff'; g.lineWidth = 2 * st.dpr; g.globalAlpha = 0.7; g.beginPath(); g.arc(x, y, r * 1.6, 0, Math.PI * 2); g.stroke(); }
          g.globalAlpha = 1;
        }
        // čas a nápisy
        const left = Math.max(0, PLAY - Math.max(0, S.t - COUNT)), sec = Math.ceil(left / 30);
        if (sec !== lastSec) { lastSec = sec; bar.style.width = `${(left / PLAY) * 100}%`; bar.classList.toggle('hot', sec <= 10); if (sec <= 5 && sec > 0 && S.t > COUNT) api.sound('place'); }
        const m = me();
        if (S.over >= 0) {
          const best = Math.max(...net.players.map((_, i) => S.cnt[i + 1])), win = net.players.findIndex((_, i) => S.cnt[i + 1] === best);
          st.say(`<b>${KitLive.esc(net.players[win].nick)}</b><span>${pct(S, win)} % ${L('hřiště', 'of the field')}</span>`, cols[win]);
        } else if (S.t <= COUNT) st.say(`<b>${Math.ceil((COUNT - S.t + 1) / 30)}</b><span>${m >= 0 ? `${L('Tvoje barva', 'Your colour')} <i style="color:${cols[m]}">●</i>` : ''}</span>`);
        else if (sec <= 10) st.say(`<b class="bb-count">${sec}</b>`);
        else if (m >= 0 && S.boost[m] > BOOST - 30) st.say(`<span>${L('Turbo!', 'Turbo!')}</span>`, '#7dff9b');
        else if (m >= 0 && S.wide[m] > WIDE - 30) st.say(`<span>${L('Široký štětec!', 'Wide brush!')}</span>`, '#ffd166');
        else st.say('');
        const hk = net.players.map((_, i) => pct(S, i)).join();
        if (hk !== hudKey) {
          hudKey = hk;
          st.hud.innerHTML = KitLive.scoreboard(net, Object.fromEntries(net.players.map((p, i) => [p.id, `${pct(S, i)} %`])));
        }
      },
      onEnd(S) {
        const m = game.me, mine = m >= 0 ? pct(S, m) : 0, best = Math.max(...net.players.map((_, i) => S.cnt[i + 1]));
        api.solved({ score: mine, title: m >= 0 && S.cnt[m + 1] === best ? L('Mistr barev!', 'Master of colour!') : L('Konec bitvy', 'Battle over') });
      },
    });
    KitTouch.stick(st.wrap, { radius: 50, onChange: v => game.setInput(v) });
    // klávesnice: šipky / WASD
    const keys = new Set();
    const onKey = e => {
      const k = { ArrowLeft: 'l', a: 'l', ArrowRight: 'r', d: 'r', ArrowUp: 'u', w: 'u', ArrowDown: 'D', s: 'D' }[e.key]; if (!k) return;
      if (e.type === 'keydown') keys.add(k); else keys.delete(k);
      const dx = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0), dy = (keys.has('D') ? 1 : 0) - (keys.has('u') ? 1 : 0);
      game.setInput(dx || dy ? { a: Math.round(KitTouch.angle(dx, dy) / 16) & 63, m: 3 } : NEUTRAL);
      e.preventDefault();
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
    el.innerHTML = `<svg class="bb-art" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#0d0a22"/><path d="M14 30c18-10 34 8 50-2s30 4 40 0v26c-14 8-30-6-46 4s-30-2-44 4z" fill="#55f6ff" opacity=".85"/><path d="M10 74c14-6 28 6 44 0s34 8 56 0v30H10z" fill="#ff4fd8" opacity=".85"/><circle cx="96" cy="38" r="9" fill="#fff"/><circle cx="96" cy="38" r="6.5" fill="#55f6ff"/><circle cx="30" cy="86" r="9" fill="#fff"/><circle cx="30" cy="86" r="6.5" fill="#ff4fd8"/></svg>`;
  }
  const _hash = S => ({ cnt: Array.from(S.cnt), x: Array.from(S.x), y: Array.from(S.y), bk: Array.from(S.bk), over: S.over, g: S.grid.reduce((h, v, i) => (h * 31 + v * (i + 1)) | 0, 7) });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _inputs: r => `${Math.floor(r() * 64)}.${Math.floor(r() * 4)}` };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'barvy', title: 'BAREVNÁ BITVA', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Kudy jedeš, tudy maluješ. Za 90 sekund vyhrává, kdo má zabarvenou největší plochu. 2–6 hráčů, jen online.', 'Wherever you roll, you paint. After 90 seconds the biggest area wins. 2–6 players, online only.'),
  diffs: Barvy.DIFFS, generate: Barvy.generate, create: Barvy.create, art: Barvy.art,
  online: { kind: 'live', min: 2, max: 6, fast: true, unit: '%' },
  rules: Kit.L(`<p>Barevná bitva se hraje jen online, ve 2 až 6 hráčích.</p>
    <ul><li>Jsi kulička se svou barvou. <b>Polož palec kamkoli</b> na hřiště a táhni: objeví se páčka a jedeš tím směrem. Čím dál táhneš, tím rychleji.</li>
    <li>Kudy jedeš, tudy maluješ, i přes barvu ostatních.</li>
    <li>Bonusy: <b>✸ bomba</b> udělá velkou kaňku, <b>» turbo</b> zrychlí, <b>◎ štětec</b> chvíli maluje široce.</li>
    <li>Po 90 sekundách vyhrává, kdo má zabarvenou největší plochu.</li></ul>`,
    `<p>Colour battle is online only, for 2 to 6 players.</p>
    <ul><li>You are a ball with your own colour. <b>Put your thumb anywhere</b> on the field and drag: a stick appears and you roll that way. The further you drag, the faster.</li>
    <li>You paint wherever you roll, even over other colours.</li>
    <li>Bonuses: <b>✸ bomb</b> makes a big splash, <b>» turbo</b> speeds you up, <b>◎ brush</b> paints wide for a while.</li>
    <li>After 90 seconds the biggest area wins.</li></ul>`),
});
