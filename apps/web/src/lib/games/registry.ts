/**
 * The game catalogue. A game lives in `static/games/<id>/` (any static web game) and gets
 * an entry here. `cover(ctx, w, h, t)` paints its animated cover (t in seconds); `statsKey`
 * is the localStorage key the game writes `{ playTime, lastPlayed, progress, stats }` to,
 * labelled by `statLabels`. English texts live in `en`.
 */
import { PUZZLE_GAMES } from './puzzles';

export interface GameTexts {
	tagline: string;
	description: string;
	genres: string[];
	features?: string[];
}

/** `action`: the big featured games on top of the hub; `puzzle`: the puzzle-kit library. */
export type GameGroup = 'action' | 'puzzle';

/**
 * Genres in the library under the featured games, in order. A game names its category;
 * new genres get an entry here.
 */
export type GameCategory = 'party' | 'duo' | 'logic' | 'arcade' | 'strategy' | 'board' | 'relax';
export const CATEGORIES: { id: GameCategory; title: [string, string] }[] = [
	{ id: 'party', title: ['Jen online s partou', 'Online with friends'] },
	{ id: 'duo', title: ['Pro dva hráče', 'Two players'] },
	{ id: 'logic', title: ['Logické hlavolamy', 'Logic puzzles'] },
	{ id: 'arcade', title: ['Arkádové', 'Arcade'] },
	{ id: 'strategy', title: ['Strategie', 'Strategy'] },
	{ id: 'board', title: ['Karty a deskové', 'Cards & board'] },
	{ id: 'relax', title: ['Relax', 'Relax'] },
];

export interface Game extends GameTexts {
	id: string;
	title: string;
	/** Which shelf the game sits on (default: action). */
	group?: GameGroup;
	/** Genre in the library (games outside the featured shelf). */
	category?: GameCategory;
	en: GameTexts;
	/** Label per stat key: [Czech, English]. */
	statLabels: Record<string, [string, string]>;
	/** Where the game starts (a static page). */
	path: string;
	/** Accent colours: the center takes on the selected game's look. */
	colors: [string, string, string];
	statsKey: string;
	/** Needs mouse + keyboard: phones and tablets cannot launch it. */
	desktopOnly?: boolean;
	/**
	 * Online play: live turn-based games, races on the same puzzle, shared worlds, or live
	 * games for 2-8 players (online only, real time, some cooperative).
	 */
	online?: 'turn' | 'race' | 'world' | 'live';
	/** The leaderboard the center shows (puzzles: today's daily puzzle). */
	record?: { board: string; label: [string, string] };
	cover(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void;
}

const ACTION_GAMES: Game[] = [
	{
		id: 'voidborn',
		record: { board: 'best:survive', label: ['Nejdelší přežití', 'Longest survival'] },
		title: 'VOIDBORN',
		tagline: 'Přežij nekonečný příval prázdnoty.',
		description:
			'Neonový roguelite bullet-heaven. Skládej ničivé kombinace zbraní, objevuj tajné evoluce, porážej bossy a probojuj se pěti sektory až do Srdce prázdnoty. Každá smrt tě posílí.',
		genres: ['Roguelite', 'Akce', 'Bullet heaven'],
		features: ['28 zbraní a evolucí', '9 pilotů', '12 sektorů × 10 Overdrive', '56 úspěchů'],
		en: {
			tagline: 'Survive the endless onslaught of the void.',
			description:
				'A neon roguelite bullet heaven. Build devastating weapon combos, uncover secret evolutions, defeat bosses and fight your way through five sectors to the Heart of the Void. Every death makes you stronger.',
			genres: ['Roguelite', 'Action', 'Bullet heaven'],
			features: [
				'28 weapons & evolutions',
				'9 pilots',
				'12 sectors × 10 Overdrive',
				'56 achievements',
			],
		},
		statLabels: {
			best: ['Nejdelší přežití', 'Longest survival'],
			kills: ['Zničeno nepřátel', 'Enemies destroyed'],
			sectors: ['Dobyté sektory', 'Sectors cleared'],
			achievements: ['Úspěchy', 'Achievements'],
		},
		path: '/games/voidborn/index.html',
		colors: ['#ff4fd8', '#55f6ff', '#7a2cff'],
		statsKey: 'gamecenter.stats.voidborn',
		cover(ctx, w, h, t) {
			const g = ctx.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, '#12052e');
			g.addColorStop(0.55, '#2a0a4a');
			g.addColorStop(1, '#05010f');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			const cx = w * 0.5,
				hz = h * 0.58,
				s = Math.min(w, h);
			// hvězdy
			for (let i = 0; i < 70; i++) {
				const x = ((i * 97.13) % 1) * w,
					y = ((i * 53.71) % 1) * hz,
					tw = 0.4 + 0.6 * Math.abs(Math.sin(t * 1.5 + i));
				ctx.fillStyle = `rgba(255,255,255,${0.15 + 0.5 * tw * ((i % 3) / 3)})`;
				ctx.fillRect(x, y, 1.6, 1.6);
			}
			// prázdnota – prstence
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			const vy = hz - s * 0.2;
			const rg = ctx.createRadialGradient(cx, vy, 0, cx, vy, s * 0.42);
			rg.addColorStop(0, 'rgba(255,79,216,0.55)');
			rg.addColorStop(0.35, 'rgba(122,44,255,0.25)');
			rg.addColorStop(1, 'rgba(85,246,255,0)');
			ctx.fillStyle = rg;
			ctx.fillRect(0, 0, w, h);
			for (let i = 0; i < 4; i++) {
				ctx.strokeStyle = i % 2 ? 'rgba(85,246,255,0.55)' : 'rgba(255,79,216,0.6)';
				ctx.lineWidth = Math.max(1, s * 0.006);
				ctx.beginPath();
				ctx.ellipse(
					cx,
					vy,
					s * (0.12 + i * 0.07),
					s * (0.12 + i * 0.07) * 0.35,
					Math.sin(t * 0.3) * 0.1,
					t * (0.6 + i * 0.2),
					t * (0.6 + i * 0.2) + Math.PI * 1.3,
				);
				ctx.stroke();
			}
			ctx.fillStyle = '#000';
			ctx.beginPath();
			ctx.arc(cx, vy, s * 0.07, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = 'rgba(255,255,255,0.9)';
			ctx.lineWidth = Math.max(1, s * 0.004);
			ctx.beginPath();
			ctx.arc(cx, vy, s * 0.07, 0, Math.PI * 2);
			ctx.stroke();
			// obíhající nepřátelé
			const cols = ['#ff4fd8', '#ffe14d', '#4dff9a', '#ff9a3c', '#9b6bff'];
			for (let i = 0; i < 12; i++) {
				const a = t * 0.4 + i * 0.52,
					r = s * (0.2 + (i % 4) * 0.06);
				const x = cx + Math.cos(a) * r,
					y = vy + Math.sin(a) * r * 0.38,
					z = s * 0.018 * (1 + (i % 3) * 0.4);
				ctx.strokeStyle = cols[i % cols.length] ?? '#ff4fd8';
				ctx.lineWidth = Math.max(1, s * 0.004);
				ctx.beginPath();
				const n = 3 + (i % 4);
				for (let k = 0; k <= n; k++) {
					const b = a * 2 + (k / n) * Math.PI * 2;
					ctx.lineTo(x + Math.cos(b) * z, y + Math.sin(b) * z);
				}
				ctx.stroke();
			}
			ctx.restore();
			// perspektivní mřížka
			ctx.save();
			ctx.beginPath();
			ctx.rect(0, hz, w, h - hz);
			ctx.clip();
			const fg = ctx.createLinearGradient(0, hz, 0, h);
			fg.addColorStop(0, 'rgba(255,79,216,0.0)');
			fg.addColorStop(1, 'rgba(122,44,255,0.25)');
			ctx.fillStyle = fg;
			ctx.fillRect(0, hz, w, h - hz);
			ctx.strokeStyle = 'rgba(255,79,216,0.55)';
			ctx.lineWidth = 1;
			for (let i = -14; i <= 14; i++) {
				ctx.beginPath();
				ctx.moveTo(cx + i * w * 0.02, hz);
				ctx.lineTo(cx + i * w * 0.18, h);
				ctx.stroke();
			}
			const off = (t * 0.6) % 1;
			for (let i = 0; i < 12; i++) {
				const z = (i + off) / 12,
					y = hz + Math.pow(z, 2.2) * (h - hz);
				ctx.strokeStyle = `rgba(85,246,255,${0.15 + z * 0.5})`;
				ctx.beginPath();
				ctx.moveTo(0, y);
				ctx.lineTo(w, y);
				ctx.stroke();
			}
			ctx.restore();
			ctx.fillStyle = 'rgba(255,79,216,0.8)';
			ctx.fillRect(0, hz - 1, w, 2);
			// loď
			const sx = cx + Math.sin(t * 0.9) * w * 0.06,
				sy = h * 0.8 + Math.sin(t * 1.7) * h * 0.012,
				k = s * 0.0042;
			ctx.save();
			ctx.translate(sx, sy);
			ctx.rotate(-Math.PI / 2 + Math.sin(t * 0.9) * 0.15);
			ctx.scale(k, k);
			ctx.globalCompositeOperation = 'lighter';
			const eg = ctx.createRadialGradient(-16, 0, 0, -16, 0, 30);
			eg.addColorStop(0, 'rgba(85,246,255,0.9)');
			eg.addColorStop(1, 'rgba(85,246,255,0)');
			ctx.fillStyle = eg;
			ctx.fillRect(-60, -30, 60, 60);
			ctx.globalCompositeOperation = 'source-over';
			ctx.shadowColor = '#55f6ff';
			ctx.shadowBlur = 20;
			ctx.beginPath();
			ctx.moveTo(20, 0);
			ctx.lineTo(-4, 6);
			ctx.lineTo(-13, 16);
			ctx.lineTo(-10, 4);
			ctx.lineTo(-14, 0);
			ctx.lineTo(-10, -4);
			ctx.lineTo(-13, -16);
			ctx.lineTo(-4, -6);
			ctx.closePath();
			ctx.fillStyle = 'rgba(85,246,255,0.25)';
			ctx.fill();
			ctx.lineWidth = 2.4;
			ctx.strokeStyle = '#55f6ff';
			ctx.stroke();
			ctx.restore();
			// střely
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			for (let i = 0; i < 5; i++) {
				const p = (t * 0.9 + i / 5) % 1;
				const bx = sx + Math.sin(i * 2.1) * p * w * 0.08,
					by = sy - p * (sy - vy);
				ctx.fillStyle = `rgba(85,246,255,${1 - p})`;
				ctx.fillRect(bx - 1.5, by - 6, 3, 12);
			}
			ctx.restore();
		},
	},
	{
		id: 'starspire',
		record: { board: 'best:floor', label: ['Nejvyšší patro', 'Highest floor'] },
		title: 'STARSPIRE',
		tagline: 'Vystoupej po věži souhvězdí.',
		description:
			'Taktický roguelike s balíčkem karet. Skládej si balíček během výstupu, sbírej relikvie, čti záměry nepřátel a porážej živá souhvězdí. Tři hrdinové, čtyři akty, Nekonečná věž za vrcholem, Sága s jedním balíčkem přes všechna Zatmění a Hvězdný atlas trvalých vylepšení.',
		genres: ['Deckbuilder', 'Roguelike', 'Strategie'],
		features: ['76 karet', '4 akty', 'Nekonečná věž', '10 stupňů Zatmění'],
		en: {
			tagline: 'Climb the tower of constellations.',
			description:
				'A tactical deck-building roguelike. Build your deck as you climb, collect relics, read enemy intents and defeat living constellations. Three heroes, four acts, the Endless Spire beyond the summit, a Saga with one deck through every Eclipse and a Star Atlas of permanent upgrades.',
			genres: ['Deckbuilder', 'Roguelike', 'Strategy'],
			features: ['76 cards', '4 acts', 'Endless Spire', '10 Eclipse levels'],
		},
		statLabels: {
			victories: ['Vítězství', 'Victories'],
			best: ['Nejvyšší patro', 'Highest floor'],
			eclipse: ['Nejvyšší Zatmění', 'Highest Eclipse'],
			loop: ['Okruhy Nekonečné věže', 'Endless Spire loops'],
			saga: ['Úrovně Ságy', 'Saga levels'],
			atlas: ['Hvězdný atlas', 'Star Atlas'],
			achievements: ['Úspěchy', 'Achievements'],
		},
		path: '/games/starspire/index.html',
		colors: ['#ffd98a', '#b99bff', '#4b2a8a'],
		statsKey: 'gamecenter.stats.starspire',
		cover(ctx, w, h, t) {
			const s = Math.min(w, h);
			const g = ctx.createRadialGradient(
				w * 0.6,
				h * 0.35,
				0,
				w * 0.5,
				h * 0.5,
				Math.hypot(w, h) * 0.7,
			);
			g.addColorStop(0, '#2a1a52');
			g.addColorStop(0.5, '#120b2a');
			g.addColorStop(1, '#05030c');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			for (let i = 0; i < 110; i++) {
				const x = ((i * 97.13) % 1) * w,
					y = ((i * 53.71) % 1) * h,
					tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 0.8 + i));
				ctx.fillStyle = `rgba(240,230,255,${0.12 + 0.45 * tw * ((i % 4) / 4)})`;
				ctx.fillRect(x, y, 1.5, 1.5);
			}
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			const star = (x: number, y: number, r: number, c: string) => {
				const sg = ctx.createRadialGradient(x, y, 0, x, y, r);
				sg.addColorStop(0, '#fff');
				sg.addColorStop(0.2, c);
				sg.addColorStop(1, 'rgba(0,0,0,0)');
				ctx.fillStyle = sg;
				ctx.fillRect(x - r, y - r, r * 2, r * 2);
			};
			// A tower of stars
			const cx = w * 0.62,
				base = h * 0.98,
				top = h * 0.12;
			const pts: [number, number][] = [];
			for (let i = 0; i <= 9; i++) {
				const k = i / 9,
					y = base - (base - top) * k,
					half = s * 0.16 * (1 - k * 0.85);
				pts.push([cx - half, y], [cx + half, y]);
			}
			ctx.strokeStyle = 'rgba(255,217,138,0.45)';
			ctx.lineWidth = Math.max(1, s * 0.004);
			ctx.beginPath();
			for (let i = 0; i < pts.length - 2; i += 2) {
				const [a, b, c, d] = [pts[i], pts[i + 1], pts[i + 2], pts[i + 3]];
				if (!a || !b || !c || !d) continue;
				ctx.moveTo(a[0], a[1]);
				ctx.lineTo(c[0], c[1]);
				ctx.moveTo(b[0], b[1]);
				ctx.lineTo(d[0], d[1]);
				if (i % 4 === 0) {
					ctx.moveTo(a[0], a[1]);
					ctx.lineTo(d[0], d[1]);
				}
			}
			ctx.stroke();
			pts.forEach(([x, y], i) => star(x, y, s * (0.018 + 0.008 * Math.sin(t * 2 + i)), '#ffd98a'));
			star(cx, top - s * 0.05, s * (0.09 + 0.015 * Math.sin(t * 1.5)), '#ffe7a8');
			// Orbiting constellations
			const cons: [number, number][][] = [
				[
					[0, 0],
					[0.5, -0.3],
					[1, -0.1],
					[1.4, -0.5],
					[1.2, 0.3],
				],
				[
					[0, 0],
					[0.4, 0.4],
					[0.9, 0.2],
					[1.3, 0.6],
				],
			];
			cons.forEach((c, j) => {
				const ox = w * (0.12 + j * 0.05) + Math.sin(t * 0.2 + j) * s * 0.03,
					oy = h * (0.3 + j * 0.35),
					sc = s * 0.13;
				ctx.strokeStyle = j ? 'rgba(185,155,255,0.5)' : 'rgba(127,180,255,0.5)';
				ctx.beginPath();
				c.forEach(([x, y], i) =>
					i ? ctx.lineTo(ox + x * sc, oy + y * sc) : ctx.moveTo(ox + x * sc, oy + y * sc),
				);
				ctx.stroke();
				c.forEach(([x, y], i) =>
					star(
						ox + x * sc,
						oy + y * sc,
						s * 0.016 * (1 + 0.3 * Math.sin(t * 3 + i + j)),
						j ? '#b99bff' : '#7fb4ff',
					),
				);
			});
			ctx.restore();
			// Cards
			for (let i = 0; i < 3; i++) {
				const a = -0.25 + i * 0.25 + Math.sin(t * 0.7 + i) * 0.03;
				ctx.save();
				ctx.translate(w * 0.24 + i * s * 0.07, h * 0.86);
				ctx.rotate(a);
				const cw = s * 0.13,
					ch = cw * 1.4;
				const cg = ctx.createLinearGradient(0, -ch, 0, 0);
				cg.addColorStop(0, '#3a2a6a');
				cg.addColorStop(1, '#140c2a');
				ctx.fillStyle = cg;
				ctx.strokeStyle = '#ffd98a';
				ctx.lineWidth = Math.max(1, s * 0.004);
				ctx.beginPath();
				ctx.rect(-cw / 2, -ch, cw, ch);
				ctx.fill();
				ctx.stroke();
				ctx.fillStyle = 'rgba(255,217,138,0.85)';
				ctx.beginPath();
				ctx.arc(0, -ch * 0.6, cw * 0.18, 0, Math.PI * 2);
				ctx.fill();
				ctx.restore();
			}
		},
	},
	{
		id: 'driftwood',
		record: { board: 'best:days', label: ['Nejvíc přežitých dní', 'Most days survived'] },
		title: 'DRIFTWOOD',
		tagline: 'Přežij na opuštěném ostrově.',
		description:
			'Survival z pohledu první osoby. Kácej, těž, ryb a lov lukem, postav si osadu se zahrádkou a truhlami a přečkej bouřky i noci plné vlků. Příběh ve čtyřech kapitolách tě vede ke třem ruinám a medvědovi z hor – jediná cesta domů vede přes moře.',
		genres: ['Survival', '3D', 'Crafting'],
		features: [
			'Příběh ve 4 kapitolách',
			'Rybaření a luk',
			'Počasí a bouřky',
			'Dovednosti a denní úkoly',
		],
		en: {
			tagline: 'Survive the forsaken island.',
			description:
				'First-person survival. Chop, mine, fish and hunt with a bow, build a settlement with a garden and chests, and weather storms and nights full of wolves. A story in four chapters leads you to three ruins and the mountain bear – and the only way home is across the sea.',
			genres: ['Survival', '3D', 'Crafting'],
			features: [
				'Story in 4 chapters',
				'Fishing & archery',
				'Weather & storms',
				'Skills & daily tasks',
			],
		},
		statLabels: {
			best: ['Nejvíc přežitých dní', 'Most days survived'],
			escapes: ['Útěky z ostrova', 'Escapes'],
			wolves: ['Zabití vlci', 'Wolves slain'],
			fish: ['Chycené ryby', 'Fish caught'],
			achievements: ['Úspěchy', 'Achievements'],
		},
		path: '/games/driftwood/index.html',
		colors: ['#ffb35c', '#7fe0d0', '#ff7a4a'],
		statsKey: 'gamecenter.stats.driftwood',
		desktopOnly: true,
		online: 'world',
		cover(ctx, w, h, t) {
			const s = Math.min(w, h),
				hz = h * 0.58;
			const g = ctx.createLinearGradient(0, 0, 0, hz);
			g.addColorStop(0, '#2b2a5e');
			g.addColorStop(0.55, '#d8607a');
			g.addColorStop(1, '#ffc56a');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, hz);
			// slunce
			const sx = w * 0.62,
				sy = hz - s * 0.06 + Math.sin(t * 0.2) * s * 0.01;
			const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, s * 0.35);
			sg.addColorStop(0, 'rgba(255,240,200,1)');
			sg.addColorStop(0.18, 'rgba(255,200,120,0.9)');
			sg.addColorStop(1, 'rgba(255,150,90,0)');
			ctx.fillStyle = sg;
			ctx.fillRect(0, 0, w, hz);
			ctx.fillStyle = '#fff3d6';
			ctx.beginPath();
			ctx.arc(sx, sy, s * 0.07, 0, Math.PI * 2);
			ctx.fill();
			// moře
			const sea = ctx.createLinearGradient(0, hz, 0, h);
			sea.addColorStop(0, '#e08a6a');
			sea.addColorStop(0.25, '#3a6a8a');
			sea.addColorStop(1, '#10283a');
			ctx.fillStyle = sea;
			ctx.fillRect(0, hz, w, h - hz);
			for (let i = 0; i < 26; i++) {
				const y = hz + Math.pow(i / 26, 1.6) * (h - hz),
					wv = Math.sin(t * 1.2 + i) * s * 0.02;
				ctx.fillStyle = `rgba(255,${200 - i * 3},${150 - i * 2},${0.5 - i * 0.017})`;
				ctx.fillRect(
					sx - s * (0.06 + i * 0.012) + wv,
					y,
					s * (0.12 + i * 0.024),
					Math.max(1, s * 0.004),
				);
			}
			// ostrov
			ctx.fillStyle = '#2a1f3a';
			ctx.beginPath();
			ctx.moveTo(w * 0.02, hz);
			ctx.lineTo(w * 0.12, hz - s * 0.08);
			ctx.lineTo(w * 0.2, hz - s * 0.16);
			ctx.lineTo(w * 0.26, hz - s * 0.11);
			ctx.lineTo(w * 0.33, hz - s * 0.2);
			ctx.lineTo(w * 0.42, hz - s * 0.06);
			ctx.lineTo(w * 0.5, hz);
			ctx.fill();
			// palmy
			const palm = (x: number, hh: number, lean: number) => {
				ctx.strokeStyle = '#1f1730';
				ctx.lineWidth = Math.max(2, s * 0.012);
				ctx.lineCap = 'round';
				const tx = x + lean * s * 0.05,
					ty = hz - hh;
				ctx.beginPath();
				ctx.moveTo(x, hz - s * 0.02);
				ctx.quadraticCurveTo(x + lean * s * 0.01, hz - hh * 0.5, tx, ty);
				ctx.stroke();
				ctx.lineWidth = Math.max(1.5, s * 0.008);
				for (let i = 0; i < 6; i++) {
					const a = -Math.PI / 2 + (i - 2.5) * 0.55 + Math.sin(t * 1.5 + i + x) * 0.05;
					ctx.beginPath();
					ctx.moveTo(tx, ty);
					ctx.quadraticCurveTo(
						tx + Math.cos(a) * s * 0.06,
						ty + Math.sin(a) * s * 0.05 - s * 0.01,
						tx + Math.cos(a) * s * 0.1,
						ty + Math.sin(a) * s * 0.04 + s * 0.035,
					);
					ctx.stroke();
				}
			};
			palm(w * 0.14, s * 0.2, 0.6);
			palm(w * 0.22, s * 0.26, -0.3);
			palm(w * 0.4, s * 0.17, 0.8);
			// vor
			const rx = w * 0.72 + Math.sin(t * 0.3) * s * 0.03,
				ry = hz + s * 0.12 + Math.sin(t * 1.4) * s * 0.006;
			ctx.fillStyle = '#1a1424';
			ctx.fillRect(rx - s * 0.06, ry, s * 0.12, s * 0.018);
			ctx.fillRect(rx - s * 0.002, ry - s * 0.11, s * 0.006, s * 0.11);
			ctx.beginPath();
			ctx.moveTo(rx + s * 0.004, ry - s * 0.105);
			ctx.lineTo(rx + s * 0.06, ry - s * 0.03);
			ctx.lineTo(rx + s * 0.004, ry - s * 0.02);
			ctx.fill();
			// ptáci
			ctx.strokeStyle = 'rgba(40,30,60,0.8)';
			ctx.lineWidth = Math.max(1, s * 0.004);
			for (let i = 0; i < 4; i++) {
				const bx = ((t * 0.02 * s + i * s * 0.18) % (w * 1.2)) - w * 0.1,
					by = h * (0.18 + i * 0.05),
					f = Math.sin(t * 6 + i) * s * 0.008;
				ctx.beginPath();
				ctx.moveTo(bx - s * 0.02, by - f);
				ctx.quadraticCurveTo(bx - s * 0.008, by - s * 0.01, bx, by);
				ctx.quadraticCurveTo(bx + s * 0.008, by - s * 0.01, bx + s * 0.02, by - f);
				ctx.stroke();
			}
		},
	},
	{
		id: 'hollowsun',
		title: 'HOLLOW SUN',
		tagline: 'Prototyp temného ARPG: Ash Knight proti hordám popela.',
		description:
			'Hratelný prototyp P0 izometrického dark fantasy ARPG Echoes of the Hollow Sun. Seký Cleave, spaluj Searing Slamem, prorážej se Ember Charge a uhýbej telegraphům. Šedý box bez finální grafiky, který ověřuje pocit ze souboje a výkon prohlížeče s 50 nepřáteli.',
		genres: ['ARPG', '3D', 'Prototyp'],
		features: [
			'3 schopnosti Ash Knighta',
			'Vlny nepřátel z Act I',
			'Benchmark 50 nepřátel',
			'Čísla z Game Design Bible',
		],
		en: {
			tagline: 'A dark ARPG prototype: an Ash Knight against hordes of ash.',
			description:
				'A playable P0 prototype of the isometric dark fantasy ARPG Echoes of the Hollow Sun. Cleave, burn with Searing Slam, break through with Ember Charge and dodge telegraphs. A grey box without final art that tests how combat feels and how the browser copes with 50 enemies.',
			genres: ['ARPG', '3D', 'Prototype'],
			features: [
				'3 Ash Knight skills',
				'Waves of Act I enemies',
				'50-enemy benchmark',
				'Numbers from the Game Design Bible',
			],
		},
		statLabels: {
			bestWave: ['Nejlepší vlna', 'Best wave'],
			kills: ['Zabití celkem', 'Total kills'],
			benchFps: ['Benchmark (FPS)', 'Benchmark (FPS)'],
		},
		path: '/games/hollowsun/index.html',
		colors: ['#e3b964', '#ec7a3a', '#c23b43'],
		statsKey: 'gamecenter.stats.hollowsun',
		desktopOnly: true,
		cover(ctx, w, h, t) {
			const s = Math.min(w, h);
			const bg = ctx.createRadialGradient(
				w * 0.5,
				h * 0.42,
				0,
				w * 0.5,
				h * 0.42,
				Math.max(w, h) * 0.8,
			);
			bg.addColorStop(0, '#3b2a14');
			bg.addColorStop(0.55, '#14100c');
			bg.addColorStop(1, '#07080c');
			ctx.fillStyle = bg;
			ctx.fillRect(0, 0, w, h);
			// duté slunce: zářící prstenec s tmavým středem
			const cx = w * 0.5,
				cy = h * 0.4,
				r = s * 0.2;
			const halo = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 2.2);
			halo.addColorStop(0, 'rgba(227,185,100,0.35)');
			halo.addColorStop(1, 'rgba(227,185,100,0)');
			ctx.fillStyle = halo;
			ctx.fillRect(0, 0, w, h);
			ctx.strokeStyle = '#e3b964';
			ctx.lineWidth = Math.max(2, s * 0.018);
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, Math.PI * 2);
			ctx.stroke();
			ctx.fillStyle = '#07080c';
			ctx.beginPath();
			ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
			ctx.fill();
			// popelavá pláň
			ctx.fillStyle = '#0d0b0a';
			ctx.beginPath();
			ctx.moveTo(0, h * 0.78);
			ctx.quadraticCurveTo(w * 0.3, h * 0.7, w * 0.55, h * 0.76);
			ctx.quadraticCurveTo(w * 0.8, h * 0.82, w, h * 0.74);
			ctx.lineTo(w, h);
			ctx.lineTo(0, h);
			ctx.fill();
			// rytíř s mečem
			const kx = w * 0.5,
				ky = h * 0.77;
			ctx.fillStyle = '#050506';
			ctx.beginPath();
			ctx.moveTo(kx - s * 0.035, ky);
			ctx.lineTo(kx - s * 0.025, ky - s * 0.13);
			ctx.lineTo(kx + s * 0.025, ky - s * 0.13);
			ctx.lineTo(kx + s * 0.035, ky);
			ctx.fill();
			ctx.beginPath();
			ctx.arc(kx, ky - s * 0.15, s * 0.022, 0, Math.PI * 2);
			ctx.fill();
			ctx.strokeStyle = '#ec7a3a';
			ctx.lineWidth = Math.max(1.5, s * 0.008);
			ctx.beginPath();
			ctx.moveTo(kx + s * 0.03, ky - s * 0.09);
			ctx.lineTo(kx + s * 0.13, ky - s * 0.2);
			ctx.stroke();
			// uhlíky stoupající vzhůru
			for (let i = 0; i < 28; i++) {
				const p = (t * (0.04 + (i % 5) * 0.012) + i * 0.137) % 1;
				const x = ((i * 97) % w) + Math.sin(t + i) * s * 0.02,
					y = h * (1 - p);
				ctx.fillStyle = `rgba(236,${110 + (i % 4) * 25},58,${0.8 * (1 - p)})`;
				ctx.fillRect(x, y, Math.max(1.5, s * 0.006), Math.max(1.5, s * 0.006));
			}
		},
	},
];

export const GAMES: Game[] = [...ACTION_GAMES, ...PUZZLE_GAMES];
export const groupOf = (g: Game): GameGroup => g.group ?? 'action';
