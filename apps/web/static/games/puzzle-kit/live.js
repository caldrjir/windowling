'use strict';
// ── Windowling · živé hry jen online (Kit.game({ onlineOnly: true, online: { kind: 'live' } })) ──
// Místnost očísluje každý tah, orazítkuje ho svými hodinami a pošle všem. Hra je čistá
// funkce záznamu tahů: init() → apply(stav, tah) pro každý tah popořadě. Stav se mění
// jen tahy (ne místními hodinami), takže všichni hráči vidí totéž. Co závisí na čase
// (konec kola, konec hry), hra počítá z času tahu (act.at) a pro zobrazení z net.now().
const KitLive = (() => {
  const COLORS = ['#55f6ff', '#ff4fd8', '#ffd166', '#7dff9b', '#ff7a3d', '#b48cff', '#4fa3ff', '#ff5f7e'];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Hráči, kteří právě hrají: účastníci kola bez těch, kdo odešli (~off) a nevrátili se (~on).
  function presence(players) {
    const on = new Set(players.map(p => p.id));
    return {
      apply(act) { if (act.a === '~off') on.delete(act.id); else if (act.a === '~on') on.add(act.id); },
      active: () => players.map(p => p.id).filter(id => on.has(id)),
      has: id => on.has(id),
    };
  }

  // Spustí hru: přehraje dosavadní tahy, pak každý nový; vykresluje každý snímek a po konci
  // (endAt + grace, aby dorazily i poslední tahy) zavolá onEnd právě jednou.
  function run(o) {
    const net = o.net;
    const S = o.init();
    let stopped = false, ended = false, dirty = true, raf = 0;
    const apply = a => { o.apply(S, a); dirty = true; };
    for (const a of net.acts) apply(a);
    net.onAct = a => { apply(a); if (o.onAct) o.onAct(S, a); };
    function frame() {
      if (stopped) return;
      const t = net.now();
      o.render(S, t, dirty); dirty = false;
      const end = o.endAt(S, t);
      if (!ended && end != null && t >= end + (o.grace == null ? 1500 : o.grace)) { ended = true; o.onEnd(S); }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);
    return { state: S, stop() { stopped = true; cancelAnimationFrame(raf); } };
  }

  const colorOf = (net, id) => COLORS[Math.max(0, net.players.findIndex(p => p.id === id)) % COLORS.length];
  const nickOf = (net, id) => (net.players.find(p => p.id === id) || {}).nick || '?';

  // Lišta se skóre všech hráčů (ty zvýrazněný).
  function scoreboard(net, scores, opts = {}) {
    return `<div class="lv-score">${net.players.map(p => `<span class="${p.id === net.me ? 'me' : ''} ${opts.off && opts.off(p.id) ? 'off' : ''}" style="--pc:${colorOf(net, p.id)}"><i></i><b>${esc(p.nick)}</b>${scores ? `<em>${scores[p.id] || 0}</em>` : ''}</span>`).join('')}</div>`;
  }

  return { COLORS, esc, presence, run, colorOf, nickOf, scoreboard };
})();
