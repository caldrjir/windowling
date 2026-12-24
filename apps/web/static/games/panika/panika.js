'use strict';
// ── PANIKA NA LODI · Windowling, jen online, co-op pro 2–4 hráče ─────────────
// Každý má na mobilu jiný ovládací panel vesmírné lodi (vypínače, přepínače, posuvníky,
// kolečka, tlačítka) a úkoly, které ale většinou patří k panelu někoho jiného. Takže se
// křičí: "Kdo má plazmový tlumič?! Nastav ho na 3!" Nesplněný úkol poškodí trup.
// 8 úrovní, každá s novým panelem; občas asteroid (všichni naráz držte PANIKU) a červí díra.
// Běží na KitAction (časovače úkolů tikají i bez tahů); vstup = celý stav panelu.
const Panika = (() => {
  const L = Kit.L, F = KitAction.fx;
  const LEVELS = 8, HOLD = 12, HULL = 5, COUNT = 90, PAUSE = 75, GAP = 15, AST_T = 150;
  const TYPES = ['toggle', 'switch', 'slider', 'dial', 'button'], RANGE = [2, 3, 5, 4, 36], WEIGHT = [25, 20, 22, 15, 18];
  const ADJ = [['kvantový', 'quantum'], ['plazmový', 'plasma'], ['gravitační', 'gravity'], ['warpový', 'warp'], ['iontový', 'ion'], ['fotonový', 'photon'], ['antihmotový', 'antimatter'], ['magnetický', 'magnetic'],
    ['neutronový', 'neutron'], ['pulzní', 'pulse'], ['tachyonový', 'tachyon'], ['krystalový', 'crystal'], ['nouzový', 'emergency'], ['hyperprostorový', 'hyperspace'], ['zadní', 'rear'], ['přední', 'front']];
  const NOUN = [['ventil', 'valve'], ['tlumič', 'damper'], ['měnič', 'converter'], ['generátor', 'generator'], ['kompenzátor', 'compensator'], ['stabilizátor', 'stabiliser'], ['filtr', 'filter'], ['akumulátor', 'accumulator'],
    ['rozdělovač', 'splitter'], ['rotor', 'rotor'], ['deflektor', 'deflector'], ['kondenzátor', 'capacitor'], ['modulátor', 'modulator'], ['zesilovač', 'amplifier'], ['regulátor', 'regulator'], ['vysílač', 'transmitter'], ['injektor', 'injector'], ['kompresor', 'compressor']];
  const DIRS = [['sever', 'north'], ['východ', 'east'], ['jih', 'south'], ['západ', 'west']], ROMAN = ['I', 'II', 'III'];
  const DIFFS = [{ id: 'normal', name: L('8 úrovní', '8 levels') }];
  const generate = seed => ({ seed });
  const NEUTRAL = { v: [], p: 0 };
  const kOf = n => (n === 2 ? 5 : 4);
  const needOf = n => 6 + 2 * n;
  const timeOf = lv => Math.max(150, 300 - 20 * (lv - 1));

  function init(ctx) {
    const n = ctx.players.length, K = kOf(n), N = n * K;
    const S = { n, K, in: new Uint8Array(n).fill(1), level: 1, done: 0, hull: HULL, score: 0, phase: 0, t: 0, t0: 0, over: -1, won: 0, rs: ctx.seed | 0,
      type: new Int8Array(N), name: new Int16Array(N), cur: new Int8Array(N), panic: new Uint8Array(n),
      ic: new Int16Array(n).fill(-1), iw: new Int8Array(n), ib: new Int8Array(n), it0: new Int32Array(n), idl: new Int32Array(n), igap: new Int32Array(n), ihold: new Int8Array(n), ires: new Int8Array(n), iresAt: new Int32Array(n).fill(-99),
      ast: -1, astAt: -1, astRes: 0, astResAt: -99, lt: 0, hits: 0, levelAt: 0 };
    panels(S);
    return S;
  }
  // nové panely pro úroveň: typy podle vah, jména bez opakování (do 3. úrovně i různá podstatná jména)
  function panels(S) {
    const N = S.n * S.K, used = new Set(), nouns = new Set(), adjs = new Set();
    for (let i = 0; i < N; i++) {
      let r; [S.rs, r] = F.rnd(S.rs);
      let w = r % 100, ty = 0; while (w >= WEIGHT[ty]) { w -= WEIGHT[ty]; ty++; }
      // nejvýš jeden posuvník (přes celou šířku) a jedno kolečko na panel, ať se panel vejde na displej
      const p0 = i - (i % S.K); let sl = 0, di = 0; for (let k = p0; k < i; k++) { if (S.type[k] === 2) sl++; if (S.type[k] === 3) di++; }
      if (ty === 2 && sl) ty = 1; if (ty === 3 && di) ty = 4;
      S.type[i] = ty;
      for (let tries = 0; tries < 50; tries++) {
        [S.rs, r] = F.rnd(S.rs); const a = r % ADJ.length, b = (r >>> 8) % NOUN.length, key = a * 32 + b;
        if (used.has(key) || (S.level <= 3 && (nouns.has(b) || adjs.has(a)))) continue;
        used.add(key); nouns.add(b); adjs.add(a); S.name[i] = key; break;
      }
    }
    // ať má každý aspoň jedno tlačítko nebo vypínač (rychlé úkoly)
    for (let p = 0; p < S.n; p++) { let ok = false; for (let j = 0; j < S.K; j++) if (S.type[p * S.K + j] === 0 || S.type[p * S.K + j] === 4) ok = true; if (!ok) S.type[p * S.K] = 0; }
    S.ic.fill(-1); S.ires.fill(0);
  }
  function instruct(S, p, t) {
    const busy = new Set(); for (let q = 0; q < S.n; q++) if (S.ic[q] >= 0) busy.add(S.ic[q]);
    const mine = [], others = [];
    for (let i = 0; i < S.n * S.K; i++) { const o = (i / S.K) | 0; if (!S.in[o] || busy.has(i)) continue; (o === p ? mine : others).push(i); }
    let r; [S.rs, r] = F.rnd(S.rs ^ t);
    const pool = others.length && (r % 100 < 75 || !mine.length) ? others : mine;
    if (!pool.length) { S.igap[p] = t + 10; return; }
    [S.rs, r] = F.rnd(S.rs); const c = pool[r % pool.length], ty = S.type[c];
    S.ic[p] = c; S.it0[p] = t; S.ihold[p] = 0; S.idl[p] = t + timeOf(S.level);
    if (ty === 4) { S.ib[p] = S.cur[c]; S.iw[p] = 0; }
    else { [S.rs, r] = F.rnd(S.rs); const rg = RANGE[ty]; S.iw[p] = (S.cur[c] + 1 + (r % (rg - 1))) % rg; }
  }
  function step(S, inp, t) {
    if (S.over >= 0) return;
    S.t++;
    let live = 0;
    for (let p = 0; p < S.n; p++) {
      if (inp[p] === null) S.in[p] = 0;
      live += S.in[p];
      if (!S.in[p]) { S.panic[p] = 0; continue; }
      const v = inp[p] || NEUTRAL;
      S.panic[p] = v.p ? 1 : 0;
      for (let j = 0; j < S.K; j++) { const i = p * S.K + j, ty = S.type[i], raw = v.v[j] || 0; S.cur[i] = ty === 4 ? raw % 36 : F.clamp(raw, 0, RANGE[ty] - 1); }
    }
    if (live < 2) { S.over = t; return; }
    if (S.phase === 0) { if (++S.t0 >= COUNT) { S.phase = 1; S.t0 = 0; startLevel(S, t); } return; }
    if (S.phase === 2) { if (++S.t0 >= PAUSE) { S.phase = 1; S.t0 = 0; startLevel(S, t); } return; }
    S.lt++;
    // asteroid: všichni ve hře musí naráz držet PANIKU
    if (S.astAt >= 0 && S.lt === S.astAt) S.ast = t;
    if (S.ast >= 0) {
      let all = true; for (let p = 0; p < S.n; p++) if (S.in[p] && !S.panic[p]) all = false;
      if (all) { S.ast = -1; S.astAt = -1; S.score += 50; S.astRes = 1; S.astResAt = t; }
      else if (t - S.ast >= AST_T) { S.ast = -1; S.astAt = -1; S.hull -= 2; S.hits++; S.astRes = 2; S.astResAt = t; if (S.hull <= 0) { S.hull = 0; S.over = t; return; } }
    }
    for (let p = 0; p < S.n; p++) {
      if (!S.in[p]) { S.ic[p] = -1; continue; }
      if (S.ic[p] < 0) { if (t >= S.igap[p]) instruct(S, p, t); continue; }
      const c = S.ic[p], owner = (c / S.K) | 0;
      // nastavená hodnota musí chvilku vydržet (náhodné mačkání všeho naráz nepomůže)
      if (S.type[c] !== 4) S.ihold[p] = S.cur[c] === S.iw[p] ? Math.min(100, S.ihold[p] + 1) : 0;
      const ok = !S.in[owner] || (S.type[c] === 4 ? S.cur[c] !== S.ib[p] : S.ihold[p] >= HOLD);
      if (ok) {
        S.done++; S.score += 10 + Math.floor((S.idl[p] - t) / 30); S.ires[p] = 1; S.iresAt[p] = t; S.ic[p] = -1; S.igap[p] = t + GAP;
      } else if (t >= S.idl[p]) {
        S.hull--; S.hits++; S.ires[p] = 2; S.iresAt[p] = t; S.ic[p] = -1; S.igap[p] = t + GAP;
        if (S.hull <= 0) { S.hull = 0; S.over = t; return; }
      }
    }
    if (S.done >= needOf(live)) {
      S.score += 100;
      if (S.level >= LEVELS) { S.won = 1; S.score += 50 * S.hull; S.over = t; return; }
      S.level++; S.done = 0; S.hull = Math.min(HULL, S.hull + 1); S.phase = 2; S.t0 = 0; S.levelAt = t;
      panels(S);
    }
  }
  function startLevel(S, t) {
    S.lt = 0; S.ast = -1; S.astAt = -1;
    for (let p = 0; p < S.n; p++) S.igap[p] = t + 10 + p * 25;
    if (S.level >= 3) { let r; [S.rs, r] = F.rnd(S.rs); if (r % 100 < 70) S.astAt = 240 + (r >>> 8) % 300; }
  }
  const wormhole = S => S.level === 5 || S.level === 7;
  const endTick = S => (S.over >= 0 ? S.over : null);
  const spec = {
    init, step, endTick, neutral: NEUTRAL,
    encode: v => v.v.map(x => x.toString(36)).join('') + (v.p ? '1' : '0'),
    decode: s => { if (!/^[0-9a-z]{1,8}$/.test(s)) return undefined; return { v: s.slice(0, -1).split('').map(c => parseInt(c, 36)), p: s.slice(-1) === '1' ? 1 : 0 }; },
  };
  const nameOf = key => { const a = ADJ[(key / 32) | 0], b = NOUN[key % 32]; return L(`${a[0]} ${b[0]}`, `${a[1]} ${b[1]}`); };
  function order(S, p) {
    const c = S.ic[p]; if (c < 0) return '';
    const x = `<b>${nameOf(S.name[c])}</b>`, w = S.iw[p];
    switch (S.type[c]) {
      case 0: return w ? L(`Zapni ${x}`, `Turn on the ${x}`) : L(`Vypni ${x}`, `Turn off the ${x}`);
      case 1: return L(`Přepni ${x} na ${ROMAN[w]}`, `Switch the ${x} to ${ROMAN[w]}`);
      case 2: return L(`Nastav ${x} na ${w}`, `Set the ${x} to ${w}`);
      case 3: return L(`Otoč ${x} na ${DIRS[w][0]}`, `Turn the ${x} to ${DIRS[w][1]}`);
      default: return L(`Zmáčkni ${x}!`, `Press the ${x}!`);
    }
  }

  // ── Panel (DOM) ──
  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Hraje se jen online.', 'Online only.')}</p>`; return { getState: () => null }; }
    el.innerHTML = `<div class="pn"><div class="pn-crew"></div>
      <div class="pn-top"><div class="pn-hull"></div><div class="pn-lv"><span></span><div class="pn-prog"><i></i></div></div></div>
      <div class="pn-card"><small>${L('Tvůj úkol', 'Your order')}</small><p></p><div class="pn-timer"><i></i></div></div>
      <div class="pn-grid"></div>
      <button class="pn-panic" type="button">${L('PANIKA', 'PANIC')}</button>
      <div class="pn-over"></div></div>`;
    const $ = s => el.querySelector(s);
    const crew = $('.pn-crew'), hullEl = $('.pn-hull'), lvEl = $('.pn-lv span'), prog = $('.pn-prog i'), card = $('.pn-card'), cardP = $('.pn-card p'), timer = $('.pn-timer i'), grid = $('.pn-grid'), panicB = $('.pn-panic'), over = $('.pn-over');
    crew.innerHTML = KitLive.scoreboard(net, null);
    let loc = [], panicOn = 0, panelKey = '', hudKey = '', cardKey = '', resSeen = -99, astSeen = -99, lvSeen = 1, ended = false;
    const send = () => game.setInput({ v: loc.slice(), p: panicOn });
    function build(S, m) {
      const K = S.K; loc = new Array(K).fill(0);
      grid.innerHTML = Array.from({ length: K }, (_, j) => {
        const i = m * K + j, ty = S.type[i], nm = nameOf(S.name[i]);
        let ctl = '';
        if (ty === 0) ctl = `<button class="pn-tg" data-j="${j}"><i></i></button>`;
        else if (ty === 1) ctl = `<div class="pn-seg" data-j="${j}">${ROMAN.map((r, k) => `<button data-k="${k}">${r}</button>`).join('')}</div>`;
        else if (ty === 2) ctl = `<div class="pn-seg pn-sl" data-j="${j}">${[0, 1, 2, 3, 4].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div>`;
        else if (ty === 3) ctl = `<button class="pn-dial" data-j="${j}"><i></i><em>${L('S', 'N')}</em></button>`;
        else ctl = `<button class="pn-btn" data-j="${j}">${L('ZMÁČKNI', 'PRESS')}</button>`;
        return `<div class="pn-ctl t${ty}"><span>${nm}</span>${ctl}</div>`;
      }).join('');
      // lichý počet polovičních ovladačů: poslední přes celou šířku, ať v mřížce nezůstane díra
      const halfs = [...grid.children].filter(c => !c.classList.contains('t2'));
      if (halfs.length % 2) halfs[halfs.length - 1].classList.add('wide');
      paint(S);
    }
    function paint(S) {
      for (const c of grid.querySelectorAll('[data-j]')) {
        const j = +c.dataset.j, v = loc[j];
        if (c.classList.contains('pn-tg')) c.classList.toggle('on', !!v);
        else if (c.classList.contains('pn-seg')) for (const b of c.children) b.classList.toggle('on', +b.dataset.k === v);
        else if (c.classList.contains('pn-dial')) { c.querySelector('i').style.transform = `rotate(${v * 90}deg)`; c.querySelector('em').textContent = DIRS[v][L(0, 1)].slice(0, 1).toUpperCase(); }
      }
    }
    // ovladače: jen místní stav, do hry jde celý panel
    grid.addEventListener('pointerdown', e => {
      const b = e.target.closest('button'); if (!b) return;
      const c = b.closest('[data-j]'); if (!c) return;
      const j = +c.dataset.j, S = game.state, m = game.me; if (m < 0) return;
      const ty = S.type[m * S.K + j];
      if (ty === 0) loc[j] = loc[j] ? 0 : 1;
      else if (ty === 1 || ty === 2) loc[j] = +b.dataset.k;
      else if (ty === 3) loc[j] = (loc[j] + 1) % 4;
      else { loc[j] = (loc[j] + 1) % 36; b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit'); }
      KitTouch.buzz(8); api.sound('place'); paint(S); send(); e.preventDefault();
    });
    // posuvník: tažením přes políčka
    grid.addEventListener('pointermove', e => {
      if (!e.buttons && e.pointerType === 'mouse') return;
      const t = document.elementFromPoint(e.clientX, e.clientY), b = t && t.closest('.pn-sl button'); if (!b) return;
      const j = +b.parentElement.dataset.j, k = +b.dataset.k; if (loc[j] === k) return;
      loc[j] = k; paint(game.state); send();
    });
    const setPanic = v => { if (panicOn === v) return; panicOn = v; panicB.classList.toggle('on', !!v); if (v) KitTouch.buzz(20); send(); };
    panicB.addEventListener('pointerdown', e => { try { panicB.setPointerCapture(e.pointerId); } catch (err) { /* */ } setPanic(1); e.preventDefault(); });
    for (const ev of ['pointerup', 'pointercancel']) panicB.addEventListener(ev, () => setPanic(0));
    grid.style.touchAction = 'none';

    const game = KitAction.run({
      net, ...spec,
      clone: S => ({ ...S, in: S.in.slice(), type: S.type.slice(), name: S.name.slice(), cur: S.cur.slice(), panic: S.panic.slice(), ic: S.ic.slice(), iw: S.iw.slice(), ib: S.ib.slice(), it0: S.it0.slice(), idl: S.idl.slice(), igap: S.igap.slice(), ihold: S.ihold.slice(), ires: S.ires.slice(), iresAt: S.iresAt.slice() }),
      render(prev, S, alpha, T, syncing) {
        const m = game.me; if (m < 0) return;
        // nový panel (nová úroveň): přestavět a vynulovat místní stav
        const pk = `${S.level}|${Array.from(S.type).join('')}|${Array.from(S.name).join()}`;
        if (pk !== panelKey) { panelKey = pk; build(S, m); send(); }
        grid.classList.toggle('flip', wormhole(S) && S.phase === 1);
        // horní lišta
        const need = needOf(S.in.reduce((a, b) => a + b, 0));
        const hk = `${S.hull}|${S.level}|${S.done}|${need}|${S.score}`;
        if (hk !== hudKey) {
          hudKey = hk;
          hullEl.innerHTML = Array.from({ length: HULL }, (_, i) => `<i class="${i < S.hull ? 'on' : ''}"></i>`).join('') + `<b>${S.score}</b>`;
          lvEl.textContent = `${L('Úroveň', 'Level')} ${S.level}/${LEVELS}`; prog.style.width = `${Math.min(100, (S.done / need) * 100)}%`;
        }
        // úkol (výsledek se ukáže až po 8 tikách, ať se nikdy nevrací)
        const res = S.ires[m], resAt = S.iresAt[m];
        if (res && resAt !== resSeen && T - resAt >= 8) {
          resSeen = resAt; card.classList.remove('ok', 'bad'); void card.offsetWidth; card.classList.add(res === 1 ? 'ok' : 'bad');
          if (res === 2) { api.sound('error'); KitTouch.buzz([80, 40, 80]); }
        }
        if (S.astResAt !== astSeen && T - S.astResAt >= 8 && S.astResAt >= 0) { astSeen = S.astResAt; if (S.astRes === 2) { api.sound('error'); KitTouch.buzz([120, 60, 120]); } else api.sound('win'); }
        if (S.level !== lvSeen && T - S.levelAt >= 8) { lvSeen = S.level; api.sound('win'); }
        let ck;
        if (S.phase === 0) ck = `<span class="pn-big">${Math.ceil((COUNT - S.t0) / 30)}</span> ${L('Úkoly patří většinou k panelům ostatních. Křičte!', 'Orders are mostly for the others\u2019 panels. Shout!')}`;
        else if (S.phase === 2) ck = `<span class="pn-big">${L(`Úroveň ${S.level}`, `Level ${S.level}`)}</span> ${wormhole(S) ? L('Pozor, červí díra: panel bude vzhůru nohama!', 'Wormhole ahead: your panel goes upside down!') : L('Nový panel, nové názvy.', 'New panel, new names.')}`;
        else if (S.ast >= 0) ck = `<span class="pn-big">${L('ASTEROID!', 'ASTEROID!')}</span> ${L('Všichni naráz držte PANIKU!', 'Everyone hold PANIC at once!')}`;
        else ck = S.ic[m] >= 0 ? order(S, m) : '…';
        if (ck !== cardKey) { cardKey = ck; cardP.innerHTML = ck; }
        card.classList.toggle('alarm', S.ast >= 0);
        panicB.classList.toggle('alarm', S.ast >= 0);
        const left = S.ic[m] >= 0 ? Math.max(0, S.idl[m] - T) / timeOf(S.level) : S.ast >= 0 ? Math.max(0, AST_T - (T - S.ast)) / AST_T : 0;
        timer.style.width = `${left * 100}%`; timer.classList.toggle('hot', left < 0.3);
        if (S.over >= 0) over.innerHTML = S.won ? `<b>${L('Loď doletěla!', 'The ship made it!')}</b><span>${S.score} ${L('bodů', 'points')}</span>` : `<b>${L('Loď se rozpadla', 'The ship broke apart')}</b><span>${L(`úroveň ${S.level}`, `level ${S.level}`)} · ${S.score} ${L('bodů', 'points')}</span>`;
        over.classList.toggle('show', S.over >= 0);
        void syncing; void prev; void alpha;
      },
      onEnd(S) {
        if (ended) return; ended = true;
        const title = S.won ? L('Loď doletěla!', 'The ship made it!') : L(`Loď se rozpadla v úrovni ${S.level}`, `The ship broke apart on level ${S.level}`);
        if (S.won) api.solved({ score: S.score, title }); else api.failed({ score: S.score, title });
      },
    });
    return {
      getState: () => null,
      destroy() { game.stop(); KitTouch.destroy(); },
      _game: game,
      _consistent: () => { const t = game.tick, ref = KitAction.replay(spec, net.players, net.seed, Kit._test.online.acts, t); return JSON.stringify(_hash(ref)) === JSON.stringify(_hash(game.state)) ? t : -1; },
    };
  }

  function art(el) {
    el.innerHTML = `<svg class="pn-art" viewBox="0 0 120 120"><rect x="6" y="14" width="108" height="92" rx="14" fill="#140f3a" stroke="#ff4f6d" stroke-width="2"/><rect x="18" y="28" width="34" height="16" rx="8" fill="#7dff9b"/><circle cx="44" cy="36" r="6" fill="#fff"/><circle cx="84" cy="38" r="13" fill="#ffd166"/><path d="M84 38V27" stroke="#140f3a" stroke-width="3"/><rect x="18" y="58" width="84" height="12" rx="6" fill="#ffffff22"/><rect x="18" y="58" width="50" height="12" rx="6" fill="#55f6ff"/><rect x="18" y="80" width="84" height="16" rx="8" fill="#ff4f6d"/><text x="60" y="92" font-size="10" font-weight="800" text-anchor="middle" fill="#fff" font-family="sans-serif">PANIKA</text></svg>`;
  }
  const _hash = S => ({ hull: S.hull, level: S.level, done: S.done, score: S.score, over: S.over, ic: Array.from(S.ic), cur: Array.from(S.cur) });
  return { DIFFS, generate, create, art, _spec: spec, _hash, _inputs: r => Array.from({ length: 5 }, () => Math.floor(r() * 5)).join('') + (r() < 0.2 ? '1' : '0') };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'panika', title: 'PANIKA NA LODI', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Každý má jiný panel lodi, ale úkoly patří ostatním. Křičte na sebe a doleťte do cíle! Co-op pro 2–4, jen online.', 'Everyone has a different ship panel, but the orders belong to the others. Shout at each other and reach the goal! Co-op for 2–4, online only.'),
  diffs: Panika.DIFFS, generate: Panika.generate, create: Panika.create, art: Panika.art,
  online: { kind: 'live', min: 2, max: 4, fast: true, coop: true, unit: Kit.L('bodů', 'points') },
  rules: Kit.L(`<p>Panika na lodi je <b>kooperativní</b> hra jen online pro 2 až 4 hráče, nejlíp v jedné místnosti. Vyhrává nebo prohrává celá posádka.</p>
    <ul><li>Každý má na mobilu jiný ovládací panel: vypínače, přepínače, posuvníky, kolečka a tlačítka s bláznivými názvy.</li>
    <li>Nahoře máš úkol, třeba <i>„Nastav plazmový tlumič na 3“</i>. Většinou ale ten ovladač má někdo jiný. <b>Zakřič to!</b></li>
    <li>Úkol se splní, jakmile kdokoli nastaví správný ovladač. Nesplněný úkol poškodí trup.</li>
    <li>Když přiletí <b>asteroid</b>, musí všichni naráz držet tlačítko PANIKA.</li>
    <li>Každá úroveň má nový panel a kratší čas. Doleťte přes 8 úrovní, než se trup rozpadne.</li></ul>`,
    `<p>Ship panic is a <b>cooperative</b> online-only game for 2 to 4 players, best in one room. The whole crew wins or loses together.</p>
    <ul><li>Everyone's phone shows a different control panel: toggles, switches, sliders, dials and buttons with crazy names.</li>
    <li>On top is your order, like <i>"Set the plasma damper to 3"</i>. But usually someone else has that control. <b>Shout it!</b></li>
    <li>An order is done as soon as anyone sets the right control. A missed order damages the hull.</li>
    <li>When an <b>asteroid</b> comes, everyone has to hold PANIC at the same time.</li>
    <li>Each level has a new panel and less time. Get through 8 levels before the hull breaks.</li></ul>`),
});
