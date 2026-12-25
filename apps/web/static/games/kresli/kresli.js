'use strict';
// ── KRESLI A HÁDEJ · Windowling, jen online ──────────────────────────────────
// Jeden kreslí prstem slovo, ostatní ho co nejrychleji píšou. Pro 2–8 hráčů na mobilu.
// Stav je čistá funkce záznamu tahů (KitLive). Tahy (T = číslo kola v base36):
//   p<T>.<k>                       kreslíř vybral slovo k (0..2)
//   d<T>.<id>.<seq>.<c><w><body>   kus tahu štětcem: barva c, šířka w, body po 4 znacích (x, y 0..4095);
//                                  každý kus začíná posledním bodem předchozího, takže se dá kreslit sám
//                                  o sobě a duplicitní (znovu poslaný) kus se zahodí
//   u<T>.<id>                      zpět: schová tah id
//   c<T>.<id>                      smazat vše: schová tahy do id včetně
//   g<T>.<text>                    tip (malá písmena, diakritika kódovaná, viz enc)
const Kresli = (() => {
  const L = Kit.L;
  const PICK = 12000, REVEAL = 6000, SKIP = 1500, FIRST = 600, GRACE = 5000;
  const INK_MAX = 700, GUESS_MAX = 40, EDIT_MAX = 40;
  const DIFFS = [
    { id: 'easy', name: L('Lehká slova', 'Easy words'), note: L('kočka, dům, raketa…', 'cat, house, rocket…'), draw: 80000 },
    { id: 'normal', name: L('Střední', 'Medium'), note: L('maják, ježek, sanitka…', 'lighthouse, hedgehog…'), draw: 85000 },
    { id: 'hard', name: L('Těžká', 'Hard'), note: L('ozvěna, svatba, zívání…', 'echo, wedding, yawning…'), draw: 95000 },
  ];
  // Barva 0 je papír (guma).
  const PAPER = '#fffaf0';
  const COLORS = [PAPER, '#1f1d2b', '#8b8a99', '#e8434f', '#ff8a2b', '#ffd23f', '#3cb44b', '#21c7b5', '#3fa7f5', '#2f4fd8', '#8e44d9', '#ff6fb5', '#8b5a2b', '#f2c6a0'];
  const WIDTHS = [0.009, 0.02, 0.045, 0.085];
  const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const B64 = Object.fromEntries([...A64].map((c, i) => [c, i]));

  // ── Slova ──
  const norm = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const ALL = new Set(); for (const k of Object.keys(KresliWords)) for (const w of KresliWords[k]) { ALL.add(norm(w[0])); ALL.add(norm(w[1])); }
  // Tip jako tah: a-z, 0-9, mezera "_", čárka "=x", háček "#x", kroužek ":u", přehláska ".x".
  const ACUTE = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ý: 'y' }, CARON = { č: 'c', ď: 'd', ě: 'e', ň: 'n', ř: 'r', š: 's', ť: 't', ž: 'z' }, UML = { ä: 'a', ö: 'o', ü: 'u', ë: 'e' };
  const INV = {}; for (const [k, v] of Object.entries(ACUTE)) INV[`=${v}`] = k; for (const [k, v] of Object.entries(CARON)) INV[`#${v}`] = k; for (const [k, v] of Object.entries(UML)) INV[`.${v}`] = k; INV[':u'] = 'ů';
  function enc(text) {
    let out = '';
    for (const ch of String(text).toLowerCase().replace(/\s+/g, ' ').trim()) {
      if (/[a-z0-9]/.test(ch)) out += ch;
      else if (ch === ' ' || ch === '-') out += '_';
      else if (ACUTE[ch]) out += `=${ACUTE[ch]}`;
      else if (CARON[ch]) out += `#${CARON[ch]}`;
      else if (UML[ch]) out += `.${UML[ch]}`;
      else if (ch === 'ů') out += ':u';
    }
    return out.slice(0, 100).replace(/[=#.:]$/, '');
  }
  function dec(s) {
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '_') out += ' ';
      else if ('=#.:'.includes(c) && INV[c + s[i + 1]]) { out += INV[c + s[i + 1]]; i++; }
      else if (/[a-z0-9]/.test(c)) out += c;
    }
    return out;
  }
  function lev(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const row = [i];
      for (let j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row;
    }
    return prev[b.length];
  }
  // 'ok' = uhodl, 'close' = skoro (o písmeno vedle a není to jiné slovo ze seznamu), jinak null
  function judge(word, text) {
    const g = norm(text); if (!g) return null;
    const forms = [norm(word[0]), norm(word[1])];
    if (forms.includes(g)) return 'ok';
    if (ALL.has(g)) return null;
    for (const f of forms) if (f.length >= 4 && lev(f, g) <= (f.length >= 8 ? 2 : 1)) return 'close';
    return null;
  }

  // Zadání: zamíchaná slova obtížnosti, po třech na kolo, a pozice nápověd. Stejné pro všechny (seed).
  function generate(seed, diffId) {
    const D = DIFFS.find(d => d.id === diffId) || DIFFS[0];
    const rnd = Kit.rng(Kit.hash(`kresli:${seed}:${D.id}`));
    const words = Kit.shuffle(KresliWords[D.id].slice(), rnd).slice(0, 48);
    return { diff: D.id, draw: D.draw, seed, words };
  }
  const options = (P, T) => [0, 1, 2].map(k => P.words[(T * 3 + k) % P.words.length]);
  const laps = n => (n <= 2 ? 3 : n <= 4 ? 2 : 1);

  // Maska slova: písmena "_", mezery a pomlčky zůstanou; nápovědy odhalí až 2 písmena (nejvýš 40 %).
  function hintCount(word, frac) {
    const n = [...word].filter(c => /\p{L}|\d/u.test(c)).length;
    const max = Math.floor(n * 0.4);
    return Math.min(max, frac >= 0.75 ? 2 : frac >= 0.5 ? 1 : 0);
  }
  function mask(word, shown, seed) {
    const chars = [...word], idx = chars.map((c, i) => (/\p{L}|\d/u.test(c) ? i : -1)).filter(i => i >= 0);
    const order = Kit.shuffle(idx.slice(), Kit.rng(Kit.hash(`kresli-hint:${seed}:${word}`)));
    const open = new Set(order.slice(0, shown));
    return chars.map((c, i) => (idx.includes(i) ? (open.has(i) ? c : '_') : c === ' ' ? ' ' : c));
  }

  // ── Pravidla nad záznamem tahů ──
  function init(P, players) {
    const ids = players.map(p => p.id).sort();
    const order = Kit.shuffle(ids.slice(), Kit.rng(Kit.hash(`kresli-order:${P.seed}`)));
    const turns = []; for (let l = 0; l < laps(ids.length); l++) turns.push(...order);
    const S = {
      P, pres: KitLive.presence(players), turns, score: Object.fromEntries(ids.map(id => [id, 0])), gallery: [], over: null,
    };
    startTurn(S, 0, FIRST);
    return S;
  }
  function startTurn(S, T, at) {
    Object.assign(S, {
      t: T, start: at, pick: null, pickAt: null, end: null, reason: null, drawer: S.turns[T], guessed: {}, gained: {},
      ink: [], inkKeys: new Set(), hidden: new Set(), clearedTo: -1, ver: (S.ver || 0) + 1, feed: [], counts: {}, edits: 0, drawerOff: null,
    });
    // Kreslíř tu není: kolo se přeskočí.
    if (!S.pres.has(S.drawer)) { S.end = at; S.reason = 'gone'; }
  }
  const drawEnd = S => (S.pickAt == null ? null : S.pickAt + S.P.draw);
  const guessers = S => S.pres.active().filter(id => id !== S.drawer);
  function finish(S, at, reason) {
    S.end = at; S.reason = reason;
    if (S.pick != null) S.gallery.push({ drawer: S.drawer, word: options(S.P, S.t)[S.pick], ink: visibleInk(S), gained: { ...S.gained } });
  }
  function visibleInk(S) { return S.ink.filter(k => k.id > S.clearedTo && !S.hidden.has(k.id)); }
  // Posune hru do času t (vypršelá volba, konec kreslení, odchod kreslíře, další kola).
  function advance(S, t) {
    for (;;) {
      if (S.over != null) return;
      if (S.end == null) {
        if (S.drawerOff != null && t >= S.drawerOff + GRACE) { finish(S, S.drawerOff + GRACE, 'gone'); continue; }
        if (S.pick == null && t >= S.start + PICK) { S.pick = 0; S.pickAt = S.start + PICK; continue; }
        if (S.pick != null && t >= drawEnd(S)) { finish(S, drawEnd(S), 'time'); continue; }
        return;
      }
      const next = S.end + (S.reason === 'gone' && S.pick == null ? SKIP : REVEAL);
      if (t < next) return;
      if (S.t + 1 >= S.turns.length) { S.over = next; return; }
      startTurn(S, S.t + 1, next);
    }
  }
  const round5 = x => Math.max(5, Math.round(x / 5) * 5);
  function apply(S, act) {
    S.last = null;
    advance(S, act.at);
    if (S.over != null) return;
    if (act.a[0] === '~') {
      S.pres.apply(act);
      if (act.id === S.drawer && S.end == null) S.drawerOff = act.a === '~off' ? act.at : null;
      if (S.end == null && S.pick != null && Object.keys(S.guessed).length && guessers(S).every(id => S.guessed[id])) finish(S, act.at, 'all');
      return;
    }
    const m = /^([pducg])([0-9a-z]+)(?:\.(.*))?$/.exec(act.a); if (!m) return;
    const [, k, Ts, rest = ''] = m;
    if (parseInt(Ts, 36) !== S.t || S.end != null || !(act.id in S.score)) return;
    const isDrawer = act.id === S.drawer;
    if (k === 'p') {
      const i = +rest;
      if (!isDrawer || S.pick != null || !(i >= 0 && i <= 2)) return;
      S.pick = i; S.pickAt = act.at; S.last = { pick: true };
      return;
    }
    if (k === 'g') {
      if (isDrawer || S.pick == null || S.guessed[act.id]) return;
      const n = (S.counts[act.id] = (S.counts[act.id] || 0) + 1); if (n > GUESS_MAX) return;
      const text = dec(rest); if (!text.trim()) return;
      const word = options(S.P, S.t)[S.pick], j = judge(word, text);
      if (j === 'ok') {
        const left = Math.max(0, drawEnd(S) - act.at) / S.P.draw;
        const pts = round5(30 + 70 * left), dp = round5(pts / 2);
        S.guessed[act.id] = pts; S.score[act.id] += pts; S.score[S.drawer] += dp;
        S.gained[act.id] = pts; S.gained[S.drawer] = (S.gained[S.drawer] || 0) + dp;
        S.feed.push({ id: act.id, ok: true, pts, at: act.at });
        S.last = { ok: act.id };
        if (guessers(S).every(id => S.guessed[id])) finish(S, act.at, 'all');
      } else {
        S.feed.push({ id: act.id, text, close: j === 'close', at: act.at });
        S.last = { guess: act.id, close: j === 'close' };
      }
      if (S.feed.length > 60) S.feed.splice(0, S.feed.length - 60);
      return;
    }
    if (!isDrawer || S.pick == null) return;
    if (k === 'd') {
      const d = /^([0-9a-z]+)\.([0-9a-z]+)\.([A-Za-z0-9_-])([0-3])((?:[A-Za-z0-9_-]{4}){1,40})$/.exec(rest); if (!d) return;
      const key = `${d[1]}.${d[2]}`; if (S.inkKeys.has(key) || S.ink.length >= INK_MAX) return;
      const c = B64[d[3]]; if (c >= COLORS.length) return;
      const pts = []; for (let i = 0; i < d[5].length; i += 2) pts.push(B64[d[5][i]] * 64 + B64[d[5][i + 1]]);
      S.inkKeys.add(key); S.ink.push({ id: parseInt(d[1], 36), c, w: +d[4], pts });
      return;
    }
    if (++S.edits > EDIT_MAX) return;
    const id = parseInt(rest, 36); if (!(id >= 0)) return;
    if (k === 'u') S.hidden.add(id); else S.clearedTo = Math.max(S.clearedTo, id);
    S.ver++;
  }
  // Pohled v čase t bez změny stavu (jen když už by ho čas posunul).
  function due(S, t) {
    if (S.over != null) return false;
    if (S.end == null) return (S.drawerOff != null && t >= S.drawerOff + GRACE) || (S.pick == null ? t >= S.start + PICK : t >= drawEnd(S));
    return t >= S.end + (S.reason === 'gone' && S.pick == null ? SKIP : REVEAL);
  }
  function view(S, t) {
    if (!due(S, t)) return S;
    const V = { ...S, score: { ...S.score }, gallery: S.gallery.slice(), pres: S.pres };
    advance(V, t);
    return V;
  }

  // ── Kreslení na plátno (souřadnice 0..4095 na čtverci) ──
  function strokeChunk(ctx, k, size) {
    const s = size / 4095, p = k.pts;
    ctx.strokeStyle = COLORS[k.c]; ctx.fillStyle = COLORS[k.c];
    ctx.lineWidth = Math.max(1.5, WIDTHS[k.w] * size);
    if (p.length === 2) { ctx.beginPath(); ctx.arc(p[0] * s, p[1] * s, ctx.lineWidth / 2, 0, Math.PI * 2); ctx.fill(); return; }
    ctx.beginPath(); ctx.moveTo(p[0] * s, p[1] * s);
    for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i] * s, p[i + 1] * s);
    ctx.stroke();
  }
  function paint(ctx, ink, size, from = 0) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (!from) { ctx.fillStyle = PAPER; ctx.fillRect(0, 0, size, size); }
    for (let i = from; i < ink.length; i++) strokeChunk(ctx, ink[i], size);
  }
  const b64pt = (x, y) => A64[x >> 6] + A64[x & 63] + A64[y >> 6] + A64[y & 63];

  const ICON = {
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19z"/><path d="M14 6l4 4"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    eraser: '<path d="M4 16l8-8 8 8-4 4H8z"/><path d="M8 12l8 8"/>',
    send: '<path d="M4 12l16-8-6 16-3-6z"/>',
    check: '<path d="M5 12l5 5 9-10"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',
  };
  const ic = n => `<svg viewBox="0 0 24 24">${ICON[n]}</svg>`;

  function create(el, P, saved, api, opts) {
    const net = opts.net;
    if (!net) { el.innerHTML = `<p class="k-muted">${L('Kresli a hádej se hraje jen online.', 'Draw & Guess is online only.')}</p>`; return { getState: () => null }; }
    const esc = KitLive.esc, nick = id => esc(KitLive.nickOf(net, id)), col = id => KitLive.colorOf(net, id);
    const wordOf = w => (Kit.LANG === 'en' ? w[1] : w[0]);
    el.innerHTML = `<div class="kr-wrap">
      <div class="kr-top" id="krTop"></div>
      <div class="kr-head"><b class="kr-turn" id="krTurn"></b><div class="kr-word" id="krWord"></div><span class="kr-clock" id="krClock">${ic('clock')}<b></b></span></div>
      <div class="kr-stage" id="krStage"><canvas id="krCv"></canvas><canvas id="krLive"></canvas><div class="kr-over" id="krOver"></div></div>
      <div class="kr-tools" id="krTools" hidden>
        <div class="kr-colors" id="krColors">${COLORS.slice(1).map((c, i) => `<button class="kr-col" data-c="${i + 1}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <div class="kr-row">
          <div class="kr-sizes">${[0, 1, 2].map(w => `<button class="kr-size" data-w="${w}"><i style="--s:${4 + w * 6}px"></i></button>`).join('')}<button class="kr-size kr-eraser" data-w="e" aria-label="${L('Guma', 'Eraser')}">${ic('eraser')}</button></div>
          <button class="kr-act" id="krUndo" aria-label="${L('Zpět', 'Undo')}">${ic('undo')}</button>
          <button class="kr-act" id="krClear" aria-label="${L('Smazat vše', 'Clear all')}">${ic('trash')}</button>
        </div>
      </div>
      <div class="kr-guess" id="krGuess" hidden>
        <div class="kr-feed" id="krFeed"></div>
        <form class="kr-form" id="krForm" autocomplete="off"><input id="krIn" type="text" maxlength="32" enterkeyhint="send" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${L('Napiš tip…', 'Type a guess…')}"><button type="submit" aria-label="${L('Poslat', 'Send')}">${ic('send')}</button></form>
      </div>
    </div>`;
    const $ = s => el.querySelector(s);
    const top = $('#krTop'), turnEl = $('#krTurn'), wordEl = $('#krWord'), clock = $('#krClock'), stage = $('#krStage'), cv = $('#krCv'), live = $('#krLive'), over = $('#krOver');
    const tools = $('#krTools'), guessBox = $('#krGuess'), feedEl = $('#krFeed'), form = $('#krForm'), input = $('#krIn');
    const ctx = cv.getContext('2d'), lctx = live.getContext('2d');
    let size = 0, dpr = 1, drawnVer = -1, drawnN = 0, drawnTurn = -1, shown = '', feedShown = '', overShown = '';
    let tool = { c: 1, w: 1 }, eraser = false;

    // ── Odesílání: jedna fronta pro všechny tahy (místnost zahodí tahy hráče rychleji než po 25 ms) ──
    const queue = [], pending = new Map();
    let lastSend = 0;
    function send(a) { queue.push(a); pump(); }
    function pump() {
      const now = performance.now();
      if (!queue.length || now - lastSend < 45) return;
      const a = queue.shift(); lastSend = now;
      pending.set(a, now); net.send(a);
    }
    const pumpT = setInterval(() => {
      pump();
      // Nepotvrzený kus kresby (výpadek spojení) pošli znovu, místnost duplicity zahodí.
      const now = performance.now(), S = game && game.state;
      for (const [a, at] of pending) {
        if (now - at < 2500) continue;
        pending.delete(a);
        if (S && a[0] !== 'g' && parseInt(a.slice(1), 36) === S.t && S.end == null) queue.push(a);
      }
    }, 50);

    // ── Velikost plátna: čtverec, aby se vešel i s ovládáním (a s klávesnicí na iPhonu) ──
    function layout() {
      const vv = window.visualViewport, vh = vv ? vv.height : innerHeight;
      const r = stage.getBoundingClientRect(), below = (tools.hidden ? 0 : tools.offsetHeight) + (guessBox.hidden ? 0 : guessBox.offsetHeight);
      const topOff = Math.max(0, r.top - (vv ? vv.offsetTop : 0));
      const avail = Math.max(200, vh - Math.min(topOff, vh * 0.45) - below - 34);
      const w = Math.floor(Math.min(el.clientWidth || 360, 560, avail));
      if (Math.abs(w - size) < 2) return;
      size = w; dpr = Math.min(2.5, window.devicePixelRatio || 1);
      for (const c of [cv, live]) { c.width = Math.round(size * dpr); c.height = Math.round(size * dpr); }
      stage.style.width = stage.style.height = `${size}px`;
      drawnVer = -1;
    }
    const onResize = () => { layout(); };
    addEventListener('resize', onResize);
    if (window.visualViewport) visualViewport.addEventListener('resize', onResize);

    // ── Vykreslení ──
    function drawCanvas(S) {
      if (S.t !== drawnTurn || S.ver !== drawnVer) {
        drawnTurn = S.t; drawnVer = S.ver; drawnN = 0;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        paint(ctx, [], size);
      }
      if (drawnN < S.ink.length) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (let i = drawnN; i < S.ink.length; i++) { const k = S.ink[i]; if (k.id > S.clearedTo && !S.hidden.has(k.id)) strokeChunk(ctx, k, size); }
        drawnN = S.ink.length;
      }
      // Vlastní nepotvrzené tahy kreslíře hned (bez čekání na server).
      lctx.setTransform(dpr, 0, 0, dpr, 0, 0); lctx.clearRect(0, 0, size, size);
      if (S.drawer === net.me && S.end == null) {
        lctx.lineCap = 'round'; lctx.lineJoin = 'round';
        for (const k of mine) if (!S.inkKeys.has(k.key) && k.id > localClear && !localHidden.has(k.id)) strokeChunk(lctx, k, size);
        if (cur && cur.buf.length >= 2) strokeChunk(lctx, { c: cur.c, w: cur.w, pts: cur.buf }, size);
      }
    }
    function scoreboard(V) {
      return `<div class="lv-score">${net.players.map(p => `<span class="${p.id === net.me ? 'me' : ''} ${!V.pres.has(p.id) ? 'off' : ''} ${V.drawer === p.id && V.over == null ? 'drawing' : ''} ${V.guessed && V.guessed[p.id] ? 'got' : ''}" style="--pc:${col(p.id)}"><i></i><b>${esc(p.nick)}</b><em>${V.score[p.id] || 0}</em></span>`).join('')}</div>`;
    }
    let frames = 0;
    function render(S, t) {
      if (!size || ++frames % 30 === 0) layout();
      const V = view(S, t), me = net.me, drawer = V.drawer === me, word = V.pick != null ? options(P, V.t)[V.pick] : null;
      const end = drawEnd(V), left = V.over != null ? 0 : V.end != null ? 0 : V.pick == null ? V.start + PICK - t : end - t;
      const frac = end ? Math.min(1, Math.max(0, 1 - (end - t) / P.draw)) : 0;
      const secs = Math.max(0, Math.ceil(left / 1000));
      clock.querySelector('b').textContent = V.over != null ? '–' : secs;
      clock.classList.toggle('hot', V.end == null && V.pick != null && secs <= 10);
      drawCanvas(V);
      const hints = word && V.end == null && !drawer && !V.guessed[me] ? hintCount(wordOf(word), frac) : 0;
      const key = `${V.t}|${V.pick}|${V.end}|${V.over}|${hints}|${JSON.stringify(V.score)}|${Object.keys(V.guessed).length}|${V.pres.active().length}`;
      if (key !== shown) {
        shown = key;
        top.innerHTML = scoreboard(V);
        turnEl.textContent = `${Math.min(V.t + 1, V.turns.length)}/${V.turns.length}`;
        if (V.over != null) wordEl.innerHTML = `<span class="kr-label">${L('Konec hry', 'Game over')}</span>`;
        else if (!word) wordEl.innerHTML = `<span class="kr-label">${drawer ? L('Vyber slovo', 'Pick a word') : `<b style="color:${col(V.drawer)}">${nick(V.drawer)}</b> ${L('vybírá', 'is picking')}`}</span>`;
        else if (drawer || V.guessed[me] || V.end != null) wordEl.innerHTML = `<span class="kr-the">${esc(wordOf(word))}</span>`;
        else wordEl.innerHTML = `<span class="kr-mask">${mask(wordOf(word), hints, P.seed).map(c => (c === ' ' ? '<i class="sp"></i>' : c === '_' ? '<i></i>' : `<i class="on">${esc(c)}</i>`)).join('')}</span><small>${[...wordOf(word)].filter(c => /\p{L}|\d/u.test(c)).length}</small>`;
        const drawing = drawer && V.end == null && V.pick != null && V.over == null;
        const guessing = !drawer && V.over == null;
        if (tools.hidden === drawing || guessBox.hidden === guessing) { tools.hidden = !drawing; guessBox.hidden = !guessing; size = 0; layout(); drawnVer = -1; drawCanvas(V); }
        stage.classList.toggle('can', drawing);
        const canGuess = guessing && V.pick != null && V.end == null && !V.guessed[me];
        input.disabled = !canGuess;
        input.placeholder = V.guessed[me] && V.end == null ? L('Uhodl jsi! Počkej na ostatní…', 'You got it! Wait for the others…') : V.pick == null || V.end != null ? L('Za chvíli se hádá…', 'Guessing starts soon…') : L('Napiš tip…', 'Type a guess…');
        overlay(V, word);
      }
      const fk = `${V.t}|${V.feed.length}|${V.end}`;
      if (fk !== feedShown) { feedShown = fk; feed(V, word); }
    }
    function overlay(V, word) {
      let html = '';
      if (V.over != null) {
        const best = Math.max(...Object.values(V.score)), win = Object.keys(V.score).filter(id => V.score[id] === best);
        html = `<div class="kr-card kr-end"><span class="kr-eyebrow">${L('Vítěz', 'Winner')}</span><h3>${win.map(id => `<b style="color:${col(id)}">${nick(id)}</b>`).join(', ')}</h3><p>${best} ${L('bodů', 'points')}</p><div class="kr-gallery">${V.gallery.map((g, i) => `<figure><canvas data-g="${i}"></canvas><figcaption><b>${esc(wordOf(g.word))}</b><span style="color:${col(g.drawer)}">${nick(g.drawer)}</span></figcaption></figure>`).join('')}</div></div>`;
      } else if (V.pick == null && V.end == null) {
        if (V.drawer === net.me) html = `<div class="kr-card"><span class="kr-eyebrow">${L('Kreslíš ty! Vyber slovo', 'You draw! Pick a word')}</span><div class="kr-picks">${options(P, V.t).map((w, i) => `<button class="kr-pick" data-k="${i}">${esc(wordOf(w))}</button>`).join('')}</div></div>`;
        else html = `<div class="kr-card"><span class="kr-pencil" style="--pc:${col(V.drawer)}">${ic('pen')}</span><p><b style="color:${col(V.drawer)}">${nick(V.drawer)}</b> ${L('vybírá slovo…', 'is picking a word…')}</p></div>`;
      } else if (V.end != null) {
        const ppl = Object.entries(V.gained).sort((a, b) => b[1] - a[1]);
        const why = V.reason === 'gone' ? L('Kreslíř odešel.', 'The drawer left.') : V.reason === 'all' ? L('Všichni uhodli!', 'Everybody got it!') : Object.keys(V.guessed).length ? L('Čas vypršel.', 'Time is up.') : L('Nikdo neuhodl.', 'Nobody got it.');
        html = word ? `<div class="kr-card kr-reveal"><span class="kr-eyebrow">${why}</span><p>${L('Bylo to', 'It was')}</p><h3>${esc(wordOf(word))}</h3><ul>${ppl.map(([id, p]) => `<li style="--pc:${col(id)}"><i></i>${nick(id)}<b>+${p}</b></li>`).join('')}</ul></div>` : `<div class="kr-card"><p>${why}</p></div>`;
      }
      if (html !== overShown) {
        overShown = html; over.innerHTML = html; over.hidden = !html;
        if (V.over != null) for (const c of over.querySelectorAll('[data-g]')) {
          const g = V.gallery[+c.dataset.g], s = 150, d = Math.min(2, window.devicePixelRatio || 1);
          c.width = c.height = s * d; const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); paint(x, g.ink, s);
        }
      }
    }
    function feed(V) {
      const me = net.me, items = V.feed.slice(-5);
      feedEl.innerHTML = items.map(f => {
        const who = `<b style="color:${col(f.id)}">${nick(f.id)}</b>`;
        if (f.ok) return `<p class="ok">${ic('check')}${who} ${L('uhodl', 'got it')} <em>+${f.pts}</em></p>`;
        // Blízký tip vidí celý jen ten, kdo ho napsal (ostatním by napověděl).
        if (f.close) return f.id === me ? `<p class="close">${who} ${esc(f.text)} <em>${L('skoro!', 'so close!')}</em></p>` : `<p class="close">${who} ${L('je blízko!', 'is close!')}</p>`;
        return `<p>${who} ${esc(f.text)}</p>`;
      }).join('');
    }

    // ── Kreslení prstem ──
    const mine = []; const localHidden = new Set(); let localClear = -1, nextId = 0, cur = null, flushT = 0;
    function toPt(e) {
      const r = live.getBoundingClientRect();
      const x = Math.round(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * 4095), y = Math.round(Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * 4095);
      return [x, y];
    }
    function canDraw() { const S = view(game.state, net.now()); return S.drawer === net.me && S.pick != null && S.end == null && S.over == null ? S : null; }
    function flush(final) {
      if (!cur || cur.buf.length < 2) return;
      if (!final && cur.buf.length < 4) return;
      const body = []; for (let i = 0; i < cur.buf.length; i += 2) body.push(b64pt(cur.buf[i], cur.buf[i + 1]));
      const seq = cur.seq++;
      const a = `d${cur.T.toString(36)}.${cur.id.toString(36)}.${seq.toString(36)}.${A64[cur.c]}${cur.w}${body.join('')}`;
      mine.push({ key: `${cur.id.toString(36)}.${seq.toString(36)}`, id: cur.id, c: cur.c, w: cur.w, pts: cur.buf.slice() });
      if (mine.length > 300) mine.splice(0, mine.length - 300);
      send(a);
      cur.buf = cur.buf.slice(-2); cur.sent = performance.now();
    }
    live.addEventListener('pointerdown', e => {
      const S = canDraw(); if (!S || cur) return;
      e.preventDefault(); live.setPointerCapture(e.pointerId);
      const [x, y] = toPt(e);
      // Po znovunačtení stránky navaž na tahy, které už v kole jsou.
      for (const k of S.ink) nextId = Math.max(nextId, k.id + 1);
      nextId = Math.max(nextId, S.clearedTo + 1, ...[...S.hidden].map(h => h + 1));
      const id = nextId++;
      cur = { pid: e.pointerId, T: S.t, id, seq: 0, c: eraser ? 0 : tool.c, w: eraser ? 3 : tool.w, buf: [x, y], sent: performance.now() };
    });
    live.addEventListener('pointermove', e => {
      if (!cur || e.pointerId !== cur.pid) return;
      if (!canDraw()) { cur = null; return; }
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      for (const ev of evs.length ? evs : [e]) {
        const [x, y] = toPt(ev), n = cur.buf.length;
        if (Math.hypot(x - cur.buf[n - 2], y - cur.buf[n - 1]) < 14) continue;
        cur.buf.push(x, y);
        if (cur.buf.length >= 52) flush(false);
      }
      if (performance.now() - cur.sent > 140) flush(false);
    });
    const up = e => {
      if (!cur || e.pointerId !== cur.pid) return;
      if (cur.seq === 0 || cur.buf.length > 2) flush(true);
      cur = null;
    };
    live.addEventListener('pointerup', up); live.addEventListener('pointercancel', up);
    flushT = setInterval(() => { if (cur && performance.now() - cur.sent > 140) flush(false); }, 60);

    for (const b of el.querySelectorAll('.kr-col')) b.onclick = () => { tool.c = +b.dataset.c; eraser = false; api.sound('ui'); toolsUi(); };
    for (const b of el.querySelectorAll('.kr-size')) b.onclick = () => { if (b.dataset.w === 'e') eraser = true; else { tool.w = +b.dataset.w; eraser = false; } api.sound('ui'); toolsUi(); };
    function toolsUi() {
      for (const b of el.querySelectorAll('.kr-col')) b.classList.toggle('on', !eraser && +b.dataset.c === tool.c);
      for (const b of el.querySelectorAll('.kr-size')) b.classList.toggle('on', b.dataset.w === 'e' ? eraser : !eraser && +b.dataset.w === tool.w);
      el.style.setProperty('--ink', COLORS[tool.c]);
    }
    toolsUi();
    $('#krUndo').onclick = () => {
      const S = canDraw(); if (!S) return;
      // poslední viditelný tah (i z doby před znovunačtením stránky)
      let id = -1;
      for (const k of [...S.ink, ...mine]) if (k.id > id && k.id > Math.max(localClear, S.clearedTo) && !localHidden.has(k.id) && !S.hidden.has(k.id)) id = k.id;
      if (id < 0) return;
      localHidden.add(id); send(`u${S.t.toString(36)}.${id.toString(36)}`); api.sound('erase');
    };
    let clearArm = 0;
    $('#krClear').onclick = () => {
      const S = canDraw(); if (!S) return;
      const maxId = Math.max(-1, ...S.ink.map(k => k.id), ...mine.map(k => k.id)); if (maxId <= Math.max(localClear, S.clearedTo)) return;
      const b = $('#krClear');
      if (Date.now() - clearArm > 2500) { clearArm = Date.now(); b.classList.add('arm'); api.toast(L('Klepni znovu a obrázek se smaže', 'Tap again to clear the picture')); setTimeout(() => b.classList.remove('arm'), 2500); return; }
      clearArm = 0; b.classList.remove('arm');
      localClear = maxId; send(`c${S.t.toString(36)}.${localClear.toString(36)}`); api.sound('erase');
    };

    // ── Tipy ──
    form.addEventListener('submit', e => {
      e.preventDefault();
      const S = view(game.state, net.now());
      const text = input.value.trim(); if (!text || S.drawer === net.me || S.pick == null || S.end != null || S.guessed[net.me]) return;
      const a = enc(text); if (!a) return;
      send(`g${S.t.toString(36)}.${a}`); input.value = ''; api.sound('tap');
    });
    over.addEventListener('click', e => {
      const b = e.target.closest('.kr-pick'); if (!b) return;
      const S = view(game.state, net.now());
      if (S.drawer !== net.me || S.pick != null || S.end != null) return;
      send(`p${S.t.toString(36)}.${b.dataset.k}`); api.sound('ui');
      for (const x of over.querySelectorAll('.kr-pick')) x.disabled = true;
    });

    let lastTurn = -1;
    const game = KitLive.run({
      net, init: () => init(P, net.players), apply, render,
      onAct(S, a) {
        if (a.id === net.me) pending.delete(a.a);
        if (S.t !== lastTurn) {
          lastTurn = S.t; mine.length = 0; localHidden.clear(); localClear = -1; nextId = 0; cur = null;
        }
        const l = S.last; if (!l) return;
        if (l.ok) {
          if (l.ok === net.me) { api.sound('win'); const r = stage.getBoundingClientRect(); api.burst(r.left + r.width / 2, r.top + r.height / 2, 36); if (document.activeElement === input) input.blur(); }
          else api.sound(S.drawer === net.me ? 'line' : 'soft');
        } else if (l.close && l.guess === net.me) api.sound('place');
        else if (l.pick && S.drawer !== net.me) api.sound('star');
      },
      // Galerie obrázků má chvíli pro sebe, než přijdou výsledky.
      endAt: S => view(S, net.now()).over, grace: 10000,
      onEnd(S) {
        const V = view(S, net.now()), mineS = V.score[net.me] || 0, best = Math.max(...Object.values(V.score));
        api.solved({ score: mineS, title: mineS && mineS === best ? L('Mistr kreslení!', 'Master artist!') : L('Konec hry', 'Game over') });
      },
    });
    lastTurn = game.state.t;
    layout();
    return {
      getState: () => null,
      destroy() { game.stop(); clearInterval(pumpT); clearInterval(flushT); removeEventListener('resize', onResize); if (window.visualViewport) visualViewport.removeEventListener('resize', onResize); },
      _state: () => game.state,
      _word: () => { const V = view(game.state, net.now()); return V.pick != null && V.end == null ? options(P, V.t)[V.pick][0] : null; },
      _phase: () => { const V = view(game.state, net.now()); return { t: V.t, drawer: V.drawer === net.me, pick: V.pick, end: V.end, over: V.over }; },
    };
  }

  // Obálka v menu: čmáranice, která se sama kreslí.
  function art(el) {
    el.innerHTML = `<svg class="kr-art" viewBox="0 0 160 120"><rect x="6" y="6" width="148" height="108" rx="14" fill="${PAPER}"/>
      <path class="d1" pathLength="1" d="M40 88 L40 56 L66 34 L92 56 L92 88 Z M56 88 L56 70 L72 70 L72 88" fill="none" stroke="#1f1d2b" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <path class="d2" pathLength="1" d="M118 40 m-12 0 a12 12 0 1 0 24 0 a12 12 0 1 0 -24 0" fill="none" stroke="#ff8a2b" stroke-width="4" stroke-linecap="round"/>
      <path class="d3" pathLength="1" d="M20 96 C50 90 100 100 140 94" fill="none" stroke="#3cb44b" stroke-width="4" stroke-linecap="round"/></svg>`;
  }

  return { DIFFS, COLORS, generate, init, apply, view, create, art, enc, dec, judge, norm, mask, hintCount, options, laps };
})();

if (typeof window !== 'undefined' && !window.__KIT_TEST__) Kit.game({
  id: 'kresli', title: 'KRESLI A HÁDEJ', wording: 'win', onlineOnly: true,
  tagline: Kit.L('Jeden kreslí prstem, ostatní hádají. Kdo uhodne dřív, má víc bodů. Na mobilu, 2–8 hráčů.', 'One draws with a finger, the others guess. Guess sooner, score more. For phones, 2–8 players.'),
  diffs: Kresli.DIFFS, generate: Kresli.generate, create: Kresli.create, art: Kresli.art,
  online: { kind: 'live', min: 2, fast: true, unit: Kit.L('b.', 'pts') },
  rules: Kit.L(`<p>Kresli a hádej se hraje jen online, ve 2 až 8 hráčích (nejlíp ve 3 a víc). Založ hru, pošli kód kamarádům a odstartuj.</p>
    <ul><li>Hráči se střídají v kreslení. Kreslíř si vybere jedno ze <b>tří slov</b> a kreslí ho prstem. Psát písmena do obrázku se nesmí!</li>
    <li>Ostatní píšou tipy. Kdo uhodne <b>dřív</b>, dostane víc bodů (30 až 100). Velká písmena, mezery ani diakritika nevadí a platí i anglický název.</li>
    <li>Kreslíř dostane polovinu bodů každého, kdo uhodl, takže se vyplatí kreslit rychle a jasně.</li>
    <li>Když je tip o písmeno vedle, hra ti napoví <b>„skoro!“</b>. V půlce a ve čtvrtině zbývajícího času se odkryjí písmena.</li>
    <li>Kreslíř má barvy, tři tloušťky, gumu, krok zpět a smazání. Na konci se ukáže galerie všech obrázků.</li></ul>`,
    `<p>Draw &amp; Guess is online only, for 2 to 8 players (best with 3 or more). Create a game, send the code to friends and start.</p>
    <ul><li>Players take turns drawing. The drawer picks one of <b>three words</b> and draws it with a finger. No letters in the picture!</li>
    <li>The others type guesses. The <b>sooner</b> you guess, the more points (30 to 100). Case, spaces and accents don't matter, and the Czech word counts too.</li>
    <li>The drawer gets half the points of everybody who guessed, so draw fast and clear.</li>
    <li>A guess one letter off gets a <b>“so close!”</b>. Letters are revealed at half and at a quarter of the time left.</li>
    <li>The drawer has colours, three sizes, an eraser, undo and clear. A gallery of all drawings ends the game.</li></ul>`),
});
