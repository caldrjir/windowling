'use strict';
// ── OBRANA JÁDRA · Windowling, jen online, co-op pro 2–4 hráče ──────────────
// Uprostřed je jádro, kolem něj obíhají štíty hráčů. Z okraje na jádro letí střely:
// bílou zastaví kdokoli, barevnou jen štít té barvy a velkou bombu jen dva štíty naráz.
// Od 6. vlny se barvy štítů občas prohodí (Přepólování). Přežijte 10 vln.
// Ovládání: prst kdekoli na aréně nebo na kruhu dole, štít se natočí tím směrem.
// Simulace KitAction: celá čísla, aréna 240 × 240 bodů, poloha střel v polárních
// souřadnicích (úhel 0..1023, vzdálenost v 1/256 bodu).
const Jadro = (() => {
  const L = Kit.L, F = KitAction.fx, U = 256, SIZE = 240, C = 120;
  const CORE = 14 * U, SHIELD = 46 * U, START_R = 125 * U, HP0 = 5, WAVES = 10, WAVE_T = 450, GAP = 60, COUNT = 90, SLEW = 32, POOL = 48;
  const HALF = [0, 120, 80, 68, 60];
  const DIFFS = [{ id: 'normal', name: L('10 vln', '10 waves') }];
  const generate = seed => ({ seed });
  const NEUTRAL = -1;
  const WHITE = -1, BOMB = -2;

  function init(ctx) {
    const n = ctx.players.length;
    const S = { n, sh: new Int32Array(n), in: new Uint8Array(n).fill(1), perm: new Int8Array(n),
      sa: new Int32Array(POOL), sr: new Int32Array(POOL), sv: new Int32Array(POOL), sc: new Int8Array(POOL), sd: new Int8Array(POOL), sl: new Uint8Array(POOL),
      hp: HP0, score: 0, combo: 0, blocks: 0, leaks: 0, t: 0, wave: 0, wt: 0, phase: 0, next: 0, over: -1, won: 0, rs: ctx.seed | 0,
      spark: new Int32Array(8).fill(-1), hitAt: -1, flipAt: -1 };
    for (let p = 0; p < n; p++) { S.sh[p] = (Math.floor((p * 1024) / n) + 768) & 1023; S.perm[p] = p; }
    return S;
  }
  const covers = (S, p, ang) => Math.abs(((ang - S.sh[p] + 512) & 1023) - 512) <= HALF[S.n];
  // kdo je teď majitelem barvy c (po přepólování), -1 = nikdo ve hře → bere se jako bílá
  function owner(S, c) { for (let p = 0; p < S.n; p++) if (S.perm[p] === c) return S.in[p] ? p : -1; return -1; }
  function spawn(S, t) {
    let slot = -1; for (let i = 0; i < POOL; i++) if (!S.sl[i]) { slot = i; break; }
    if (slot < 0) return;
    let r1, r2, r3; [S.rs, r1] = F.rnd(S.rs ^ t); [S.rs, r2] = F.rnd(S.rs); [S.rs, r3] = F.rnd(S.rs);
    const w = S.wave;
    S.sa[slot] = r1 & 1023; S.sr[slot] = START_R; S.sv[slot] = 120 + w * 16;
    const k = r2 % 100;
    S.sc[slot] = w >= 2 && k < 7 ? BOMB : k < 45 ? WHITE : (r3 % S.n);
    if (S.sc[slot] === BOMB) S.sv[slot] = Math.trunc((S.sv[slot] * 3) / 4);
    S.sd[slot] = w >= 3 && (r3 >> 8) % 100 < 30 ? ((r3 >> 4) & 1 ? 2 : -2) : 0;
    S.sl[slot] = 1;
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    S.t++;
    let live = 0;
    for (let p = 0; p < S.n; p++) { if (inp[p] === null) S.in[p] = 0; live += S.in[p]; }
    if (live === 0) { S.over = t; return; }
    // štíty se natáčejí za prstem
    for (let p = 0; p < S.n; p++) {
      const v = inp[p];
      if (v == null || v < 0 || !S.in[p]) continue;
      const want = (v * 16) & 1023, d = ((want - S.sh[p] + 1536) & 1023) - 512;
      S.sh[p] = (S.sh[p] + F.clamp(d, -SLEW, SLEW)) & 1023;
    }
    if (S.phase === 0) { if (S.t >= COUNT) { S.phase = 1; S.wt = 0; S.next = 30; } return; }
    // vlny
    S.wt++;
    if (S.phase === 1) {
      if (S.wt >= WAVE_T) { S.phase = 2; S.wt = 0; }
      else if (--S.next <= 0) { spawn(S, t); S.next = Math.max(8, Math.trunc((Math.max(12, 48 - 3 * S.wave) * 4) / (live + 2))); }
    } else if (S.phase === 2) {
      let any = 0; for (let i = 0; i < POOL; i++) any |= S.sl[i];
      if (S.wt >= GAP && !any) {
        if (S.wave + 1 >= WAVES) { S.won = 1; S.score += 200 * S.hp; S.over = t; return; }
        S.wave++; S.phase = 1; S.wt = 0; S.next = 20; if (S.hp < HP0) S.hp++;
        if (S.wave === 5 || S.wave === 7 || S.wave === 9) { const first = S.perm[0]; for (let p = 0; p < S.n - 1; p++) S.perm[p] = S.perm[p + 1]; S.perm[S.n - 1] = first; S.flipAt = t; }
      }
    }
    // střely
    for (let i = 0; i < POOL; i++) {
      if (!S.sl[i]) continue;
      const before = S.sr[i];
      S.sr[i] -= S.sv[i]; S.sa[i] = (S.sa[i] + S.sd[i]) & 1023;
      if (before > SHIELD && S.sr[i] <= SHIELD) {
        const c = S.sc[i]; let need = 1, got = 0, who = -1;
        if (c === BOMB) need = Math.min(2, live);
        const own = c >= 0 ? owner(S, c) : -1;
        for (let p = 0; p < S.n; p++) {
          if (!S.in[p] || !covers(S, p, S.sa[i])) continue;
          if (c >= 0 && own >= 0 && p !== own) continue;
          got++; who = p;
        }
        if (got >= need) {
          S.sl[i] = 0; S.blocks++; S.combo++;
          S.score += Math.trunc((10 * (8 + Math.min(32, S.combo))) / 8) * (c === BOMB ? 3 : 1);
          S.spark[0] = S.sa[i]; S.spark[1] = t; S.spark[2] = who; S.spark[3] = c;
          continue;
        }
      }
      if (S.sr[i] <= CORE) {
        S.sl[i] = 0; S.hp -= S.sc[i] === BOMB ? 2 : 1; S.combo = 0; S.leaks++; S.hitAt = t;
        if (S.hp <= 0) { S.hp = 0; S.over = t; return; }
      }
    }
  }
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => String(v),
    decode: s => { if (s === '-1') return -1; const m = /^\d{1,2}$/.exec(s); if (!m || +s > 63) return undefined; return +s; },
  };

  // ── Kreslení ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    const st = KitAction.stage(el, SIZE, SIZE, { reserve: 330 });
    const cols = net.players.map(p => KitLive.colorOf(net, p.id));
    st.cv.classList.add('jd-arena');
    st.foot.innerHTML = `<div class="jd-dial"><i></i><span>${L('Točením tady<br>nebo prstem na aréně', 'Spin here<br>or touch the arena')}</span></div>`;
    const dial = st.foot.querySelector('.jd-dial'), knob = dial.querySelector('i');
    let bg = null, bgKey = '', hudKey = '', lastBlocks = 0, lastHit = -1, lastFlip = -1, ended = false;
    const me = () => (game ? game.me : -1);
    const SHAPES = ['tri', 'sq', 'dia', 'hex'];
    function drawBg() {
      const c = document.createElement('canvas'); c.width = st.cv.width; c.height = st.cv.height;
      const g = c.getContext('2d'), k = st.scale, cx = C * k;
      const gr = g.createRadialGradient(cx, cx, 0, cx, cx, cx * 1.2); gr.addColorStop(0, '#1c1550'); gr.addColorStop(1, '#05040f');
      g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
      // hvězdy
      let s = 7; for (let i = 0; i < 90; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const x = (s % 1000) / 1000 * c.width; s = (s * 1103515245 + 12345) & 0x7fffffff; const y = (s % 1000) / 1000 * c.height; g.fillStyle = `rgba(255,255,255,${0.15 + (s % 7) / 20})`; g.fillRect(x, y, k * 0.8, k * 0.8); }
      g.strokeStyle = 'rgba(255,255,255,0.07)'; g.lineWidth = 1;
      for (const r of [60, 90, 118]) { g.beginPath(); g.arc(cx, cx, r * k, 0, Math.PI * 2); g.stroke(); }
      g.setLineDash([2 * k, 4 * k]); g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(cx, cx, (SHIELD / U) * k, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
      bg = c;
    }
    function shape(g, kind, x, y, r, col) {
      g.fillStyle = col; g.beginPath();
      if (kind === 'tri') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r * 1.05, y + r * 0.7); g.lineTo(x - r * 1.05, y + r * 0.7); }
      else if (kind === 'sq') g.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7);
      else if (kind === 'dia') { g.moveTo(x, y - r * 1.2); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.2); g.lineTo(x - r, y); }
      else if (kind === 'hex') for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1); }
      else g.arc(x, y, r, 0, Math.PI * 2);
      g.closePath(); g.fill();
    }
    const ANG = a => (a / 1024) * Math.PI * 2;
    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, sh: S.sh.slice(), in: S.in.slice(), perm: S.perm.slice(), sa: S.sa.slice(), sr: S.sr.slice(), sv: S.sv.slice(), sc: S.sc.slice(), sd: S.sd.slice(), sl: S.sl.slice(), spark: S.spark.slice() }),
      render(prev, S, alpha, T, syncing) {
        const g = st.ctx, k = st.scale, cx = C * k;
        st.sync.hidden = !syncing; st.sync.textContent = L('Dohání se hra…', 'Catching up…');
        if (bgKey !== String(st.cv.width)) { bgKey = String(st.cv.width); drawBg(); }
        g.drawImage(bg, 0, 0);
        const m = me(), shake = S.hitAt >= 0 && T - S.hitAt < 10 ? (10 - (T - S.hitAt)) * 0.4 * k * Math.sin(T * 3) : 0;
        g.save(); g.translate(shake, 0);
        // jádro
        const hurt = S.hitAt >= 0 && T - S.hitAt < 12, coreR = (CORE / U) * k * (1 + 0.05 * Math.sin(T * 0.2));
        const sp = KitAction.glow(hurt ? '#ff4f6d' : '#ffd166', 12); g.drawImage(sp, cx - coreR * 2.6, cx - coreR * 2.6, coreR * 5.2, coreR * 5.2);
        g.fillStyle = hurt ? '#ff4f6d' : '#fff2c4'; g.beginPath(); g.arc(cx, cx, coreR, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#1c1550'; g.font = `800 ${coreR * 1.05}px Unbounded, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(S.hp), cx, cx + coreR * 0.05);
        // štíty
        for (let p = 0; p < S.n; p++) {
          if (!S.in[p]) continue;
          const a0 = ANG(prev.sh[p]), a1 = ANG(S.sh[p]); let d = a1 - a0; if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
          const a = a0 + d * alpha, half = ANG(HALF[S.n]), col = cols[S.perm[p]] || cols[p];
          g.strokeStyle = col; g.globalAlpha = 0.3; g.lineWidth = (p === m ? 11 : 8) * k * 0.5 * 2; g.lineCap = 'round';
          g.beginPath(); g.arc(cx, cx, (SHIELD / U) * k, a - half, a + half); g.stroke();
          g.globalAlpha = 1; g.lineWidth = (p === m ? 5 : 3) * k;
          g.beginPath(); g.arc(cx, cx, (SHIELD / U) * k, a - half, a + half); g.stroke();
          if (p === m) { g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + Math.cos(a) * (SHIELD / U + 6) * k, cx + Math.sin(a) * (SHIELD / U + 6) * k, 1.6 * k, 0, Math.PI * 2); g.fill(); }
        }
        // střely
        for (let i = 0; i < POOL; i++) {
          if (!S.sl[i]) continue;
          const same = prev.sl[i] && prev.sr[i] >= S.sr[i];
          const r = (same ? prev.sr[i] + (S.sr[i] - prev.sr[i]) * alpha : S.sr[i]) / U * k;
          let ad = S.sa[i] - (same ? prev.sa[i] : S.sa[i]); if (ad > 512) ad -= 1024; if (ad < -512) ad += 1024;
          const a = ANG((same ? prev.sa[i] : S.sa[i]) + ad * alpha), x = cx + Math.cos(a) * r, y = cx + Math.sin(a) * r, c = S.sc[i];
          if (c === BOMB) {
            const s = 6 * k, gl = KitAction.glow('#ff7a3d', 10); g.drawImage(gl, x - s * 2.4, y - s * 2.4, s * 4.8, s * 4.8);
            g.fillStyle = '#2a0f10'; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
            g.strokeStyle = '#ff7a3d'; g.lineWidth = 1.6 * k; g.stroke();
            g.fillStyle = '#ff7a3d'; g.font = `800 ${s * 1.1}px sans-serif`; g.fillText('2', x, y + s * 0.05);
          } else if (c === WHITE) {
            const s = 3 * k, gl = KitAction.glow('#ffffff', 6); g.drawImage(gl, x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4);
            shape(g, 'dot', x, y, s, '#fff');
          } else {
            const p = owner(S, c), col = cols[c], s = 3.6 * k, gl = KitAction.glow(col, 6);
            g.drawImage(gl, x - s * 2.2, y - s * 2.2, s * 4.4, s * 4.4);
            shape(g, SHAPES[c % 4], x, y, s, p < 0 ? '#fff' : col);
          }
        }
        // jiskra po zablokování
        if (S.spark[1] >= 0 && T - S.spark[1] < 12) {
          const f = (T - S.spark[1]) / 12, a = ANG(S.spark[0]), x = cx + Math.cos(a) * (SHIELD / U) * k, y = cx + Math.sin(a) * (SHIELD / U) * k;
          const col = S.spark[3] === BOMB ? '#ff7a3d' : S.spark[2] >= 0 ? cols[S.perm[S.spark[2]]] : '#fff', gl = KitAction.glow(col, 8), s = (4 + f * 10) * k;
          g.globalAlpha = 1 - f; g.drawImage(gl, x - s, y - s, s * 2, s * 2); g.globalAlpha = 1;
        }
        g.restore();
        // zvuky, vibrace (až po 8 tikách, aby se neozvalo nic, co se pak vrátí)
        if (S.blocks > lastBlocks && T - S.spark[1] >= 0) { if (S.spark[2] === m) KitTouch.buzz(12); api.sound('place'); lastBlocks = S.blocks; } else if (S.blocks < lastBlocks) lastBlocks = S.blocks;
        if (S.hitAt !== lastHit && S.hitAt >= 0 && T - S.hitAt >= 8) { lastHit = S.hitAt; api.sound('error'); KitTouch.buzz([70, 40, 70]); }
        // nápisy
        const myCol = m >= 0 ? cols[S.perm[m]] : '#fff', myShape = m >= 0 ? SHAPES[S.perm[m] % 4] : '';
        const sym = { tri: '▲', sq: '■', dia: '◆', hex: '⬢' }[myShape] || '';
        if (S.over >= 0) st.say(S.won ? `<b>${L('Jádro přežilo!', 'The core survived!')}</b><span>${S.score} ${L('bodů', 'points')}</span>` : `<b>${L('Jádro padlo', 'The core fell')}</b><span>${L(`vlna ${S.wave + 1}`, `wave ${S.wave + 1}`)} · ${S.score} ${L('bodů', 'points')}</span>`, S.won ? '#7dff9b' : '#ff4f6d');
        else if (S.phase === 0) st.say(`<b>${Math.ceil((COUNT - S.t) / 30)}</b><span>${L('Tvůj štít', 'Your shield')} <i style="color:${myCol}">${sym}</i> ${L('chytá bílé a své střely', 'stops white shots and your own')}</span>`);
        else if (S.flipAt >= 0 && T - S.flipAt < 75) st.say(`<b>${L('Přepólování!', 'Polarity swap!')}</b><span>${L('Tvoje nová barva', 'Your new colour')} <i style="color:${myCol}">${sym}</i></span>`, myCol);
        else if (S.phase === 2 && S.wave + 1 < WAVES) st.say(`<b>${L(`Vlna ${S.wave + 2}`, `Wave ${S.wave + 2}`)}</b><span>${S.wave + 2 >= 3 && S.wave + 2 <= 3 ? L('pozor, bomby: dva štíty naráz!', 'bombs: two shields at once!') : ''}</span>`);
        else st.say('');
        const hk = `${S.wave}|${S.score}|${S.combo >= 8 ? Math.min(5, 1 + (S.combo >> 3)) : 1}|${S.perm.join()}`;
        if (hk !== hudKey) {
          hudKey = hk;
          const mult = S.combo >= 8 ? Math.min(5, 1 + (S.combo >> 3)) : 1;
          st.hud.innerHTML = `<div class="jd-hud"><span>${L('Vlna', 'Wave')} <b>${Math.min(WAVES, S.wave + 1)}/${WAVES}</b></span><span>${L('Body', 'Score')} <b>${S.score}</b></span><span class="${mult > 1 ? 'hot' : ''}">combo <b>×${mult}</b></span></div>${KitLive.scoreboard(net, null)}`;
          for (const [i, el] of st.hud.querySelectorAll('.lv-score span').entries()) el.style.setProperty('--pc', cols[S.perm[i]] || cols[i]);
          knob.style.setProperty('--pc', myCol);
        }
        if (m >= 0) knob.style.transform = `rotate(${ANG(S.sh[m])}rad)`;
      },
      onEnd(S) {
        if (ended) return; ended = true;
        const title = S.won ? L('Jádro přežilo!', 'The core survived!') : L(`Jádro padlo ve vlně ${S.wave + 1}`, `The core fell in wave ${S.wave + 1}`);
        if (S.won) api.solved({ score: S.score, title }); else api.failed({ score: S.score, title });
      },
    });
    // ovládání: úhel od středu k prstu (na aréně i na kruhu dole)
    const toAngle = (x, y) => Math.round(KitTouch.angle(x - 127.5, y - 127.5) / 16) & 63;
    KitTouch.drag(st.cv, v => v && game.setInput(toAngle(v[0], v[1])), { release: false });
    KitTouch.drag(dial, v => v && game.setInput(toAngle(v[0], v[1])), { release: false });
    const onKey = e => {
      if (e.type !== 'keydown' || me() < 0) return;
      const d = { ArrowLeft: -2, a: -2, ArrowRight: 2, d: 2 }[e.key]; if (!d) return;
      game.setInput(((Math.round(game.state.sh[me()] / 16) + d) & 63)); e.preventDefault();
    };
    addEventListener('keydown', onKey);
    return {
      getState: () => null,
      destroy() { game.stop(); st.destroy(); KitTouch.destroy(); removeEventListener('keydown', onKey); },
      _game: game,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="jd-art" viewBox="0 0 120 120"><circle cx="60" cy="60" r="56" fill="#140f3a"/><circle cx="60" cy="60" r="11" fill="#fff2c4"/><path d="M60 26A34 34 0 0 1 90 44" stroke="#55f6ff" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M30 76A34 34 0 0 1 28 50" stroke="#ff4fd8" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="100" cy="22" r="4" fill="#fff"/><path d="M14 100l6-10 6 10z" fill="#ff4fd8"/><rect x="88" y="92" width="9" height="9" fill="#55f6ff"/></svg>`;
  }
  const _hash = S => ({ hp: S.hp, score: S.score, wave: S.wave, over: S.over, sh: Array.from(S.sh), sr: Array.from(S.sr), sl: Array.from(S.sl) });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _inputs: r => String(r() < 0.05 ? -1 : Math.floor(r() * 64)) };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'jadro', title: 'OBRANA JÁDRA', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Spolu ubraňte jádro: každý točí svým štítem a chytá střely své barvy. 10 vln, 2–4 hráči, jen online.', 'Defend the core together: everyone spins a shield and catches the shots of their colour. 10 waves, 2–4 players, online only.'),
  diffs: Jadro.DIFFS, generate: Jadro.generate, create: Jadro.create, art: Jadro.art,
  online: { kind: 'live', min: 2, max: 4, fast: true, coop: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Obrana jádra je <b>kooperativní</b> hra jen online pro 2 až 4 hráče. Vyhrává nebo prohrává celý tým.</p>
    <ul><li>Každý má štít, který obíhá kolem jádra. Prstem na aréně (nebo na kruhu pod ní) ukaž směr a štít se tam natočí.</li>
    <li><b>Bílé</b> střely zastaví kdokoli. <b>Barevné</b> (s tvarem ▲ ■ ◆ ⬢) jen štít té barvy, ostatní jimi proletí.</li>
    <li>Velkou <b>bombu</b> se dvojkou musí chytit dva štíty naráz.</li>
    <li>Od 6. vlny se barvy štítů občas prohodí. Domlouvejte se!</li>
    <li>Jádro vydrží 5 zásahů (bomba bere 2). Přežijte 10 vln. Série chycených střel násobí body.</li></ul>`,
    `<p>Core defence is a <b>cooperative</b> online-only game for 2 to 4 players. The whole team wins or loses together.</p>
    <ul><li>Everyone has a shield orbiting the core. Point with your finger on the arena (or the ring below) and your shield turns there.</li>
    <li><b>White</b> shots are stopped by anyone. <b>Coloured</b> ones (shaped ▲ ■ ◆ ⬢) only by the shield of that colour; others let them through.</li>
    <li>A big <b>bomb</b> marked 2 needs two shields at once.</li>
    <li>From wave 6 the shield colours swap now and then. Talk to each other!</li>
    <li>The core takes 5 hits (a bomb counts 2). Survive 10 waves. A streak of catches multiplies the score.</li></ul>`),
});
