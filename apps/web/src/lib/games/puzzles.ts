/**
 * Puzzle games (static/games/<id>/ on the shared puzzle kit in static/games/puzzle-kit).
 * Each one keeps the same browser contract as the other games; the kit writes
 * `gamecenter.stats.<id>` with solved puzzles, the daily streak, Path level and rank.
 */
import type { Game } from './registry';

const TAU = Math.PI * 2;

// VLAK cover art: a scene rendered from the game's art.js (static/games/vlak/cover), loaded once
let vlScene: HTMLImageElement | null = null;
function vlakCover(): HTMLImageElement | null {
	if (!vlScene && typeof Image !== 'undefined') {
		vlScene = new Image();
		vlScene.src = '/games/vlak/cover/scene.webp';
	}
	return vlScene;
}

// BOMBARĎÁK cover art: an arena scene rendered from the game's art.js (static/games/bombardak/cover)
let bbScene: HTMLImageElement | null = null;
function bombardakCover(): HTMLImageElement | null {
	if (!bbScene && typeof Image !== 'undefined') {
		bbScene = new Image();
		bbScene.src = '/games/bombardak/cover/scene.webp';
	}
	return bbScene;
}

// DÁMA cover art: a board rendered from the game's own pieces (static/games/dama/cover)
let dmScene: HTMLImageElement | null = null;
function damaCover(): HTMLImageElement | null {
	if (!dmScene && typeof Image !== 'undefined') {
		dmScene = new Image();
		dmScene.src = '/games/dama/cover/scene.webp';
	}
	return dmScene;
}

// LODĚ cover art: a screenshot of a battle in the game (static/games/lode/cover)
let ldScene: HTMLImageElement | null = null;
function lodeCover(): HTMLImageElement | null {
	if (!ldScene && typeof Image !== 'undefined') {
		ldScene = new Image();
		ldScene.src = '/games/lode/cover/scene.webp';
	}
	return ldScene;
}

// ČLOVĚČE cover art: the game's own board mid-game (static/games/clovece/cover)
let clScene: HTMLImageElement | null = null;
function cloveceCover(): HTMLImageElement | null {
	if (!clScene && typeof Image !== 'undefined') {
		clScene = new Image();
		clScene.src = '/games/clovece/cover/scene.webp';
	}
	return clScene;
}

// OSADNÍCI cover art: the game's own island mid-game (static/games/osadnici/cover)
let osScene: HTMLImageElement | null = null;
function osadniciCover(): HTMLImageElement | null {
	if (!osScene && typeof Image !== 'undefined') {
		osScene = new Image();
		osScene.src = '/games/osadnici/cover/scene.webp';
	}
	return osScene;
}

// VESNIČKA cover art: the game's own village at the end of a summer day (static/games/vesnicka/cover)
let vsScene: HTMLImageElement | null = null;
function vesnickaCover(): HTMLImageElement | null {
	if (!vsScene && typeof Image !== 'undefined') {
		vsScene = new Image();
		vsScene.src = '/games/vesnicka/cover/scene.webp';
	}
	return vsScene;
}

// ŠACHY cover: the game's Staunton pieces (static/games/sachy/sachy.js) as canvas paths
const CHESS_BODY: Record<number, string[]> = {
	1: [
		'M22.5 7.5a4.6 4.6 0 0 0-3 8.1c-2 1.1-3.3 3-3.3 5 0 1.5.7 2.9 1.8 3.8-3.4 1.6-6.2 5-6.6 10.6h22.2c-.4-5.6-3.2-9-6.6-10.6 1.1-.9 1.8-2.3 1.8-3.8 0-2-1.3-3.9-3.3-5a4.6 4.6 0 0 0-3-8.1z',
		'M10.5 35h24v4h-24z',
	],
	2: [
		'M13 39h21.5c.3-8.3-1-14.6-4-19.4-1.3-2.1-2-3.9-2.3-5.9l1.2-4.4-3.6 2-1.3-3.8-2.1 3.7C16.6 12.4 13.2 15 11 19c-1.6 2.9-2.4 5.4-1.5 7 .9 1.4 2.8 1.3 4.6.2 1.6-1 3.4-1.8 5.4-1.6-.6 2.8-2.5 5-4.3 7.2-1.6 1.9-2.4 4.2-2.2 7.2z',
	],
	3: [
		'M10.5 39h24v-3.5h-24zM13.5 35.5c1.3-1.4 2.2-2.6 2.4-4.4h13.2c.2 1.8 1.1 3 2.4 4.4zM15.8 31.1c-3.2-3.9-3.2-10 6.7-17.4 9.9 7.4 9.9 13.5 6.7 17.4z',
		'M25.1 10.5a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 1 1 5.2 0z',
	],
	4: [
		'M9.5 39h26v-3.5h-26zM12 35.5l1.5-3.5h18l1.5 3.5zM14.5 32l1-14h14l1 14zM12.5 18l2-3h16l2 3zM12.5 15V8.5h4.2v2.8h3.5V8.5h4.6v2.8h3.5V8.5h4.2V15z',
	],
	5: [
		'M10.5 39h24v-3.5h-24zM12.5 35.5l2-4h16l2 4zM14.5 31.5c.1-4.6-2.4-10.6-5-16.2l6.6 6.4 2.4-10 4 9.6 4-9.6 2.4 10 6.6-6.4c-2.6 5.6-5.1 11.6-5 16.2z',
		'M11.5 14a2.3 2.3 0 1 1-4.6 0a2.3 2.3 0 1 1 4.6 0zM18.2 10.4a2.3 2.3 0 1 1-4.6 0a2.3 2.3 0 1 1 4.6 0zM24.8 9a2.3 2.3 0 1 1-4.6 0a2.3 2.3 0 1 1 4.6 0zM31.4 10.4a2.3 2.3 0 1 1-4.6 0a2.3 2.3 0 1 1 4.6 0zM38.1 14a2.3 2.3 0 1 1-4.6 0a2.3 2.3 0 1 1 4.6 0z',
	],
	6: [
		'M10.5 39h24v-3.5h-24zM12.5 35.5l2-4h16l2 4zM14.5 31.5c-1.4-3.6-4.6-6.4-4.6-10.6 0-3.6 3-5.8 6.4-5.8 2.6 0 4.6 1.4 6.2 3.6 1.6-2.2 3.6-3.6 6.2-3.6 3.4 0 6.4 2.2 6.4 5.8 0 4.2-3.2 7-4.6 10.6z',
	],
};
function coverChessPiece(
	ctx: CanvasRenderingContext2D,
	type: number,
	white: boolean,
	x: number,
	y: number,
	s: number,
): void {
	ctx.save();
	ctx.translate(x + s * 0.05, y + s * 0.05);
	ctx.scale((s * 0.9) / 45, (s * 0.9) / 45);
	ctx.shadowColor = 'rgba(0,0,0,.4)';
	ctx.shadowOffsetY = 2;
	ctx.shadowBlur = 2;
	ctx.fillStyle = white ? '#fbf7ee' : '#2e2724';
	ctx.strokeStyle = white ? '#2a1f14' : '#0d0907';
	ctx.lineWidth = 1.4;
	ctx.lineJoin = 'round';
	for (const d of CHESS_BODY[type] ?? []) {
		const p = new Path2D(d);
		ctx.fill(p);
		ctx.shadowColor = 'transparent';
		ctx.stroke(p);
	}
	ctx.lineCap = 'round';
	if (type === 6) {
		ctx.lineWidth = 2.6;
		ctx.stroke(new Path2D('M22.5 18.5V7M18.5 10.5h8'));
	}
	if (type === 2) {
		ctx.fillStyle = white ? '#2a1f14' : '#e8dccb';
		ctx.beginPath();
		ctx.arc(17.3, 16.6, 1.4, 0, TAU);
		ctx.fill();
	}
	if (type === 3) {
		ctx.strokeStyle = white ? '#2a1f14' : '#e8dccb';
		ctx.lineWidth = 1.8;
		ctx.stroke(new Path2D('M25.6 17.6l-4.6 5.6M17.5 28h10'));
	}
	ctx.restore();
}

// HAD cover: a shiny apple with a leaf
function coverApple(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
	ctx.fillStyle = 'rgba(0,0,0,.3)';
	ctx.beginPath();
	ctx.ellipse(x, y + r * 0.95, r * 0.8, r * 0.25, 0, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#ff4a5a';
	ctx.beginPath();
	ctx.arc(x - r * 0.32, y, r * 0.68, 0, TAU);
	ctx.arc(x + r * 0.32, y, r * 0.68, 0, TAU);
	ctx.fill();
	ctx.strokeStyle = '#6a4a2a';
	ctx.lineWidth = Math.max(1.5, r * 0.14);
	ctx.beginPath();
	ctx.moveTo(x, y - r * 0.5);
	ctx.lineTo(x + r * 0.1, y - r * 1.05);
	ctx.stroke();
	ctx.fillStyle = '#4fc85a';
	ctx.beginPath();
	ctx.ellipse(x + r * 0.38, y - r * 0.85, r * 0.38, r * 0.17, -0.5, 0, TAU);
	ctx.fill();
	ctx.fillStyle = 'rgba(255,255,255,.55)';
	ctx.beginPath();
	ctx.ellipse(x - r * 0.4, y - r * 0.25, r * 0.2, r * 0.14, -0.6, 0, TAU);
	ctx.fill();
}

// SOKOBAN cover sprites: a wooden crate and the robot keeper (one tile of size s at x, y)
function sokobanCrate(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	s: number,
	on: boolean,
	t: number,
): void {
	const p = s * 0.12,
		q = s - p * 2;
	ctx.save();
	if (on) {
		ctx.shadowColor = '#7cf0b6';
		ctx.shadowBlur = s * (0.45 + Math.sin(t * 6) * 0.15);
	}
	const g = ctx.createLinearGradient(0, y + p, 0, y + p + q);
	g.addColorStop(0, on ? '#7ff0b8' : '#e2a55a');
	g.addColorStop(1, on ? '#2fb37a' : '#b8752f');
	ctx.fillStyle = g;
	ctx.beginPath();
	ctx.roundRect(x + p, y + p, q, q, s * 0.09);
	ctx.fill();
	ctx.restore();
	ctx.strokeStyle = on ? '#1f8a5a' : '#9a5f24';
	ctx.lineWidth = s * 0.09;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(x + p + q * 0.12, y + p + q * 0.88);
	ctx.lineTo(x + p + q * 0.88, y + p + q * 0.12);
	ctx.stroke();
	ctx.strokeStyle = on ? '#126a44' : '#7a4518';
	ctx.lineWidth = s * 0.05;
	ctx.beginPath();
	ctx.roundRect(x + p, y + p, q, q, s * 0.09);
	ctx.stroke();
	ctx.fillStyle = '#9aa4c0';
	for (const [cx, cy] of [
		[0, 0],
		[1, 0],
		[0, 1],
		[1, 1],
	] as const) {
		ctx.beginPath();
		ctx.roundRect(
			x + p + cx * (q - s * 0.14),
			y + p + cy * (q - s * 0.14),
			s * 0.14,
			s * 0.14,
			s * 0.04,
		);
		ctx.fill();
	}
	if (on) {
		ctx.strokeStyle = '#fff';
		ctx.lineWidth = s * 0.07;
		ctx.lineJoin = 'round';
		ctx.beginPath();
		ctx.moveTo(x + s * 0.34, y + s * 0.5);
		ctx.lineTo(x + s * 0.45, y + s * 0.61);
		ctx.lineTo(x + s * 0.67, y + s * 0.38);
		ctx.stroke();
	}
	ctx.lineCap = 'butt';
}
function sokobanBot(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	s: number,
	t: number,
	pushing: boolean,
): void {
	const u = s / 100;
	ctx.save();
	ctx.translate(x, y);
	if (pushing) {
		ctx.translate(50 * u, 86 * u);
		ctx.rotate(0.14);
		ctx.translate(-50 * u, -86 * u);
	}
	ctx.scale(u, u);
	ctx.fillStyle = 'rgba(0,0,0,.35)';
	ctx.beginPath();
	ctx.ellipse(50, 88, 24, 6, 0, 0, TAU);
	ctx.fill();
	ctx.fillStyle = '#6a76a8';
	const bob = pushing ? Math.abs(Math.sin(t * 10)) * 3 : 0;
	ctx.fillRect(30, 70 - bob, 14, 16);
	ctx.fillRect(56, 70, 14, 16);
	ctx.strokeStyle = '#9fb4ff';
	ctx.lineWidth = 3;
	ctx.beginPath();
	ctx.moveTo(50, 22);
	ctx.lineTo(50, 12);
	ctx.stroke();
	ctx.fillStyle = '#7fd8ff';
	ctx.beginPath();
	ctx.arc(50, 11, 5, 0, TAU);
	ctx.fill();
	const g = ctx.createLinearGradient(24, 22, 76, 76);
	g.addColorStop(0, '#ffffff');
	g.addColorStop(1, '#b9c6ff');
	ctx.fillStyle = g;
	ctx.strokeStyle = '#7f94e8';
	ctx.beginPath();
	ctx.roundRect(24, 22, 52, 54, 20);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = '#10183a';
	ctx.beginPath();
	ctx.roundRect(32, 32, 36, 24, 10);
	ctx.fill();
	ctx.fillStyle = '#7fffe0';
	for (const ex of [48, 62]) {
		ctx.beginPath();
		ctx.arc(ex, 44, 4, 0, TAU);
		ctx.fill();
	}
	ctx.fillStyle = '#c7d2ff';
	ctx.beginPath();
	ctx.roundRect(pushing ? 80 : 74, 44, 12, 18, 6);
	ctx.fill();
	ctx.restore();
}

// OMALOVÁNKY cover: a 16 × 16 hot-air balloon and the order in which it gets painted
const BALLOON_PAL = ['#8fd3ff', '#ffffff', '#ff5a7a', '#ffd34d', '#8a5a34', '#5ccf6a'];
let balloon: { map: number[]; order: number[]; rank: number[] } | null = null;
function balloonCells(): { map: number[]; order: number[]; rank: number[] } {
	if (balloon) return balloon;
	const n = 16,
		map: number[] = [];
	for (let y = 0; y < n; y++)
		for (let x = 0; x < n; x++) {
			const dx = x + 0.5 - 8,
				dy = y + 0.5 - 6;
			let k = 0;
			if ((Math.hypot(x - 2.5, y - 3) < 1.8 || Math.hypot(x - 4, y - 2.6) < 1.5) && y < 4) k = 1;
			if (Math.hypot(x - 13, y - 9.2) < 1.4 || Math.hypot(x - 11.8, y - 9.6) < 1.1) k = 1;
			if (y >= 14) k = 5;
			const inBalloon =
				Math.hypot(dx, dy) < 5 || (dy >= 0 && dy < 6 && Math.abs(dx) < 5 - dy * 0.62);
			if (inBalloon) k = Math.floor((dx + 5) / 2) % 2 ? 3 : 2;
			if (y === 12 && Math.abs(dx) < 1.5) k = 4;
			if (y === 13 && Math.abs(dx) < 1.5) k = 4;
			map.push(k);
		}
	const order = map
		.map((_, i) => i)
		.sort(
			(a, b) =>
				(map[a] ?? 0) - (map[b] ?? 0) ||
				(a % n) + Math.floor(a / n) - ((b % n) + Math.floor(b / n)),
		);
	const rank: number[] = [];
	order.forEach((i, k) => (rank[i] = k));
	balloon = { map, order, rank };
	return balloon;
}

// SKLÁDAČKA cover: a jigsaw piece outline (fixed tab pattern) and a cached cosmic picture
const JIG_RIGHT = [
	[1, -1, 1],
	[-1, 1, -1],
	[1, 1, -1],
];
const JIG_DOWN = [
	[-1, 1, -1, 1],
	[1, -1, 1, -1],
];
function jigsawPath(
	x: number,
	y: number,
	cols: number,
	rows: number,
	px: number,
	py: number,
	cw: number,
	ch: number,
): Path2D {
	const p = new Path2D(),
		s = Math.min(cw, ch);
	const side = (ax: number, ay: number, bx: number, by: number, dir: number) => {
		const dx = bx - ax,
			dy = by - ay,
			l = Math.hypot(dx, dy),
			nx = dy / l,
			ny = -dx / l;
		const P = (u: number, v: number): [number, number] => [
			ax + dx * u + nx * v * s * dir,
			ay + dy * u + ny * v * s * dir,
		];
		if (!dir) {
			p.lineTo(bx, by);
			return;
		}
		p.lineTo(...P(0.35, 0));
		p.bezierCurveTo(...P(0.45, 0), ...P(0.38, 0.12), ...P(0.42, 0.14));
		p.bezierCurveTo(...P(0.34, 0.24), ...P(0.4, 0.31), ...P(0.5, 0.31));
		p.bezierCurveTo(...P(0.6, 0.31), ...P(0.66, 0.24), ...P(0.58, 0.14));
		p.bezierCurveTo(...P(0.62, 0.12), ...P(0.55, 0), ...P(0.65, 0));
		p.lineTo(bx, by);
	};
	const top = y ? -(JIG_DOWN[y - 1]?.[x] ?? 0) : 0,
		right = x < cols - 1 ? (JIG_RIGHT[y]?.[x] ?? 0) : 0,
		bottom = y < rows - 1 ? (JIG_DOWN[y]?.[x] ?? 0) : 0,
		left = x ? -(JIG_RIGHT[y]?.[x - 1] ?? 0) : 0;
	p.moveTo(px, py);
	side(px, py, px + cw, py, top);
	side(px + cw, py, px + cw, py + ch, right);
	side(px + cw, py + ch, px, py + ch, bottom);
	side(px, py + ch, px, py, left);
	p.closePath();
	return p;
}
let jigsawPic: HTMLCanvasElement | null = null;
function jigsawPicture(w: number, h: number): HTMLCanvasElement {
	if (jigsawPic && jigsawPic.width === w && jigsawPic.height === h) return jigsawPic;
	const c = document.createElement('canvas');
	c.width = Math.max(1, w);
	c.height = Math.max(1, h);
	const g = c.getContext('2d');
	if (!g) return c;
	// a painted lighthouse on a cliff at sunset, like the game's pictures
	const wy = h * 0.62;
	const sky = g.createLinearGradient(0, 0, 0, wy);
	sky.addColorStop(0, '#2a2a6a');
	sky.addColorStop(0.45, '#c8506a');
	sky.addColorStop(0.75, '#ff9a4a');
	sky.addColorStop(1, '#ffd88a');
	g.fillStyle = sky;
	g.fillRect(0, 0, w, h);
	const sx = w * 0.3,
		sy = wy - h * 0.16;
	const glow = g.createRadialGradient(sx, sy, h * 0.03, sx, sy, h * 0.45);
	glow.addColorStop(0, 'rgba(255,200,120,.7)');
	glow.addColorStop(1, 'rgba(255,200,120,0)');
	g.fillStyle = glow;
	g.fillRect(0, 0, w, h);
	g.fillStyle = '#fff0b0';
	g.beginPath();
	g.arc(sx, sy, h * 0.07, 0, TAU);
	g.fill();
	g.fillStyle = 'rgba(255,190,170,.75)';
	for (const [cx, cy, r] of [
		[0.12, 0.16, 0.06],
		[0.2, 0.14, 0.07],
		[0.28, 0.17, 0.05],
		[0.6, 0.1, 0.05],
		[0.68, 0.12, 0.06],
	] as const) {
		g.beginPath();
		g.ellipse(w * cx, h * cy, h * r * 1.5, h * r, 0, 0, TAU);
		g.fill();
	}
	g.fillStyle = '#8a5a7a';
	g.beginPath();
	g.moveTo(0, wy);
	for (let x = 0; x <= w; x += 4) g.lineTo(x, wy - h * 0.04 - Math.sin(x * 0.03) * h * 0.02);
	g.lineTo(w, wy);
	g.fill();
	const sea = g.createLinearGradient(0, wy, 0, h);
	sea.addColorStop(0, '#a85a7a');
	sea.addColorStop(1, '#4a2a5a');
	g.fillStyle = sea;
	g.fillRect(0, wy, w, h - wy);
	g.fillStyle = 'rgba(255,200,130,.55)';
	for (let y = wy + 2; y < h; y += 4) {
		const ww = 6 + (y - wy) * 0.4;
		g.fillRect(sx - ww / 2 + Math.sin(y) * 3, y, ww, 1.5);
	}
	// cliff, lighthouse and keeper's house
	const cx = w * 0.66;
	const cliff = g.createLinearGradient(cx, wy - h * 0.2, w, h);
	cliff.addColorStop(0, '#7a5a4a');
	cliff.addColorStop(1, '#2a1a18');
	g.fillStyle = cliff;
	g.beginPath();
	g.moveTo(cx - w * 0.04, h);
	g.lineTo(cx, wy - h * 0.1);
	g.lineTo(cx + w * 0.08, wy - h * 0.18);
	g.lineTo(w, wy - h * 0.2);
	g.lineTo(w, h);
	g.fill();
	g.fillStyle = '#5a8a3a';
	g.fillRect(cx + w * 0.02, wy - h * 0.205, w, h * 0.03);
	const lx = cx + w * 0.17,
		lb = wy - h * 0.19,
		lh = h * 0.34,
		lw = w * 0.035;
	g.fillStyle = '#f4f0e8';
	g.beginPath();
	g.moveTo(lx - lw, lb);
	g.lineTo(lx - lw * 0.65, lb - lh);
	g.lineTo(lx + lw * 0.65, lb - lh);
	g.lineTo(lx + lw, lb);
	g.fill();
	g.fillStyle = '#c83a3a';
	for (let k = 0; k < 3; k++) {
		const y = lb - lh * (0.15 + k * 0.3);
		g.fillRect(lx - lw * (0.95 - k * 0.1), y - lh * 0.12, lw * 2 * (0.95 - k * 0.1), lh * 0.12);
	}
	g.fillStyle = '#ffe9a0';
	g.fillRect(lx - lw * 0.5, lb - lh - h * 0.06, lw, h * 0.06);
	g.fillStyle = '#c83a3a';
	g.beginPath();
	g.moveTo(lx - lw * 0.8, lb - lh - h * 0.06);
	g.lineTo(lx, lb - lh - h * 0.11);
	g.lineTo(lx + lw * 0.8, lb - lh - h * 0.06);
	g.fill();
	g.fillStyle = '#e8e0d0';
	g.fillRect(lx - w * 0.1, lb - h * 0.07, w * 0.06, h * 0.07);
	g.fillStyle = '#7a3a2a';
	g.beginPath();
	g.moveTo(lx - w * 0.11, lb - h * 0.07);
	g.lineTo(lx - w * 0.07, lb - h * 0.11);
	g.lineTo(lx - w * 0.03, lb - h * 0.07);
	g.fill();
	// a sailboat and gulls
	const bx = w * 0.35,
		by = wy + h * 0.12;
	g.fillStyle = '#4a2a2a';
	g.beginPath();
	g.moveTo(bx - w * 0.05, by);
	g.lineTo(bx + w * 0.05, by);
	g.lineTo(bx + w * 0.035, by + h * 0.025);
	g.lineTo(bx - w * 0.035, by + h * 0.025);
	g.fill();
	g.fillStyle = '#f8f0e0';
	g.beginPath();
	g.moveTo(bx, by - h * 0.005);
	g.lineTo(bx, by - h * 0.14);
	g.lineTo(bx + w * 0.045, by - h * 0.01);
	g.fill();
	g.strokeStyle = '#2a1a2a';
	g.lineWidth = Math.max(1, h * 0.006);
	for (const [gx, gy] of [
		[0.45, 0.25],
		[0.52, 0.3],
		[0.4, 0.32],
	] as const) {
		g.beginPath();
		g.moveTo(w * gx - h * 0.02, h * gy);
		g.quadraticCurveTo(w * gx - h * 0.01, h * gy - h * 0.015, w * gx, h * gy);
		g.quadraticCurveTo(w * gx + h * 0.01, h * gy - h * 0.015, w * gx + h * 0.02, h * gy);
		g.stroke();
	}
	jigsawPic = c;
	return c;
}

// TANKY cover sprite (a simplified port of static/games/tanky/art.js)
function coverTank(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	s: number,
	col: string,
	ang: number,
	kick: number,
	t: number,
): void {
	const face = ang <= 90 ? 1 : -1,
		la = ((face > 0 ? ang : 180 - ang) * Math.PI) / 180;
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s * face, s);
	ctx.lineJoin = 'round';
	ctx.lineWidth = 1.1;
	ctx.strokeStyle = '#0c0f1e';
	ctx.beginPath();
	ctx.moveTo(-8, -20);
	ctx.lineTo(-10, -36);
	ctx.stroke();
	ctx.fillStyle = col;
	ctx.beginPath();
	ctx.moveTo(-10, -36);
	ctx.quadraticCurveTo(-6, -35 + Math.sin(t * 8), -3, -34);
	ctx.lineTo(-10, -31.6);
	ctx.fill();
	ctx.save();
	ctx.translate(1, -15);
	ctx.rotate(-la);
	ctx.translate(-kick * 4, 0);
	ctx.fillStyle = '#3a4058';
	ctx.fillRect(3, -1.8, 17, 3.6);
	ctx.fillRect(19, -2.7, 4, 5.4);
	if (kick > 0) {
		ctx.globalAlpha = kick;
		ctx.fillStyle = '#ffd34d';
		ctx.beginPath();
		ctx.arc(28, 0, 7, 0, TAU);
		ctx.fill();
		ctx.globalAlpha = 1;
	}
	ctx.restore();
	ctx.fillStyle = col;
	ctx.beginPath();
	ctx.moveTo(-10, -13);
	ctx.lineTo(-9, -19);
	ctx.quadraticCurveTo(-7, -22.5, -1, -22.5);
	ctx.lineTo(4, -22.5);
	ctx.quadraticCurveTo(9, -22, 10, -16);
	ctx.lineTo(9, -13);
	ctx.closePath();
	ctx.fill();
	ctx.stroke();
	ctx.beginPath();
	ctx.moveTo(-18, -7.5);
	ctx.lineTo(19, -7.5);
	ctx.lineTo(22, -10.5);
	ctx.lineTo(16, -14);
	ctx.lineTo(-15, -14);
	ctx.lineTo(-19, -11);
	ctx.closePath();
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = 'rgba(255,255,255,.35)';
	ctx.fillRect(-14, -13, 28, 1.4);
	ctx.fillRect(-6, -21, 8, 1.2);
	ctx.fillStyle = '#20253a';
	ctx.beginPath();
	ctx.roundRect(-20, -8, 40, 8, 4);
	ctx.fill();
	ctx.stroke();
	ctx.fillStyle = '#6a7090';
	for (const wx of [-14.5, -7.2, 0, 7.2, 14.5]) {
		ctx.beginPath();
		ctx.arc(wx, -4, 2.9, 0, TAU);
		ctx.fill();
	}
	ctx.restore();
}

// ČERVÍCI cover sprites (a port of the game's static/games/cervici/art.js worm, simplified)
function coverWorm(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	s: number,
	face: number,
	col: string,
	t: number,
	look: number,
	bazooka: boolean,
): void {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s * face, s);
	const bob = Math.sin(t * 2.2) * 0.45;
	const bz = (a: number, b: number, c: number, d: number, k: number) =>
		(1 - k) ** 3 * a + 3 * (1 - k) ** 2 * k * b + 3 * (1 - k) * k * k * c + k ** 3 * d;
	const pts: [number, number, number][] = [];
	for (let i = 0; i <= 14; i++) {
		const k = i / 14;
		pts.push([
			bz(-11, -2, 5.5, 2.6, k),
			bz(-2.3, -1.4, -5.5, -15.5 + bob, k),
			2.1 + 2.7 * k ** 0.8,
		]);
	}
	const hx = 2.6,
		hy = -17.1 + bob;
	for (const [fill, grow] of [
		['#5e1834', 1.15],
		['#ff9cc3', 0],
	] as const) {
		ctx.fillStyle = fill;
		ctx.beginPath();
		for (const [px, py, r] of pts) {
			ctx.moveTo(px + r + grow, py);
			ctx.arc(px, py, r + grow, 0, TAU);
		}
		ctx.moveTo(hx + 5.3 + grow, hy);
		ctx.arc(hx, hy, 5.3 + grow, 0, TAU);
		ctx.fill();
	}
	ctx.fillStyle = '#ffd3e4';
	for (const [px, py, r] of pts.filter((_, i) => i >= 4 && i % 3 === 1)) {
		ctx.beginPath();
		ctx.arc(px - r * 0.35, py - r * 0.3, r * 0.32, 0, TAU);
		ctx.fill();
	}
	ctx.strokeStyle = col;
	ctx.lineCap = 'round';
	ctx.lineWidth = 2.3;
	ctx.beginPath();
	ctx.moveTo(hx - 5.1, hy + 0.6);
	ctx.quadraticCurveTo(hx, hy - 1.2, hx + 5.1, hy - 0.2);
	ctx.stroke();
	ctx.lineWidth = 1.7;
	ctx.beginPath();
	ctx.moveTo(hx - 5, hy + 0.5);
	ctx.quadraticCurveTo(hx - 8, hy - 1 + Math.sin(t * 9), hx - 10.5, hy + 0.5);
	ctx.stroke();
	ctx.lineCap = 'butt';
	const la = (look * Math.PI) / 180;
	for (const [ex, ey] of [
		[hx - 0.6, hy - 4.3],
		[hx + 3.4, hy - 4],
	] as const) {
		ctx.fillStyle = '#fff';
		ctx.strokeStyle = '#5e1834';
		ctx.lineWidth = 0.9;
		ctx.beginPath();
		ctx.ellipse(ex, ey, 2.45, 3.2, 0, 0, TAU);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#0d0f1e';
		ctx.beginPath();
		ctx.arc(ex + Math.cos(la) * 1.05, ey - Math.sin(la) * 1.5 + 0.3, 1.2, 0, TAU);
		ctx.fill();
	}
	ctx.strokeStyle = '#5e1834';
	ctx.beginPath();
	ctx.arc(hx + 2.8, hy + 1.4, 1.6, 0.3, 2.2);
	ctx.stroke();
	if (bazooka) {
		ctx.translate(4.5, -8.5);
		ctx.rotate((-look * Math.PI) / 180);
		ctx.fillStyle = '#6d8043';
		ctx.strokeStyle = '#1b2014';
		ctx.beginPath();
		ctx.roundRect(-8, -2.7, 20, 5.4, 1.2);
		ctx.fill();
		ctx.stroke();
		ctx.fillStyle = '#2e3820';
		ctx.fillRect(-4.5, -2.7, 1.6, 5.4);
		ctx.fillRect(6, -2.7, 1.6, 5.4);
		ctx.fillStyle = '#272c22';
		ctx.fillRect(11.5, -3.4, 3.2, 6.8);
	}
	ctx.restore();
}

function coverPalm(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
	ctx.save();
	ctx.translate(x, y);
	ctx.scale(s, s);
	ctx.strokeStyle = '#6b4a2a';
	ctx.lineWidth = 4;
	ctx.lineCap = 'round';
	ctx.beginPath();
	ctx.moveTo(0, 2);
	ctx.quadraticCurveTo(1, -22, 5, -40);
	ctx.stroke();
	for (let i = 0; i < 7; i++) {
		const a = -Math.PI / 2 + (i - 3) * 0.55,
			l = 20;
		ctx.fillStyle = i % 2 ? '#3fae4a' : '#2f8a3c';
		ctx.beginPath();
		ctx.moveTo(5, -40);
		ctx.quadraticCurveTo(
			5 + Math.cos(a) * l * 0.6,
			-44 + Math.sin(a) * l * 0.6,
			5 + Math.cos(a) * l,
			-30 + Math.sin(a) * l * 0.55,
		);
		ctx.quadraticCurveTo(5 + Math.cos(a) * l * 0.5, -38 + Math.sin(a) * l * 0.5, 5, -38);
		ctx.fill();
	}
	ctx.restore();
}

/** Night sky with slow aurora blobs and twinkling stars - the common puzzle backdrop. */
function sky(
	ctx: CanvasRenderingContext2D,
	w: number,
	h: number,
	t: number,
	colors: [string, string, string],
	seed: number,
) {
	const g = ctx.createLinearGradient(0, 0, 0, h);
	g.addColorStop(0, '#0a0624');
	g.addColorStop(1, '#03020c');
	ctx.fillStyle = g;
	ctx.fillRect(0, 0, w, h);
	ctx.globalCompositeOperation = 'lighter';
	colors.forEach((c, i) => {
		const x = w * (0.5 + 0.4 * Math.sin(t * 0.13 + i * 2.1 + seed));
		const y = h * (0.35 + 0.25 * Math.cos(t * 0.11 + i * 1.7 + seed));
		const r = Math.max(w, h) * 0.6;
		const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
		rg.addColorStop(0, `${c}38`);
		rg.addColorStop(1, `${c}00`);
		ctx.fillStyle = rg;
		ctx.fillRect(0, 0, w, h);
	});
	ctx.globalCompositeOperation = 'source-over';
	for (let i = 0; i < 70; i++) {
		const x = (Math.sin(i * 91.7 + seed) * 0.5 + 0.5) * w;
		const y = (Math.sin(i * 47.3 + seed * 3) * 0.5 + 0.5) * h;
		const a = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2 + i));
		ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
		ctx.fillRect(x, y, 1.6, 1.6);
	}
}
function glowText(
	ctx: CanvasRenderingContext2D,
	text: string,
	x: number,
	y: number,
	size: number,
	color: string,
) {
	ctx.font = `700 ${size}px Unbounded, "Segoe UI", sans-serif`;
	ctx.textAlign = 'center';
	ctx.textBaseline = 'middle';
	ctx.shadowColor = color;
	ctx.shadowBlur = size * 0.6;
	ctx.fillStyle = color;
	ctx.fillText(text, x, y);
	ctx.shadowBlur = 0;
}

const SUDOKU_DIGITS = [
	5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6, 0,
];
const CREATURE = [
	'..X....X..',
	'...X..X...',
	'..XXXXXX..',
	'.XX.XX.XX.',
	'XXXXXXXXXX',
	'X.XXXXXX.X',
	'X.X....X.X',
	'...XX.XX..',
];

const labels = {
	solved: ['Vyřešeno', 'Solved'],
	streak: ['Série denních', 'Daily streak'],
	level: ['Cesta hvězd', 'Star Path'],
	rank: ['Hodnost', 'Rank'],
	achievements: ['Úspěchy', 'Achievements'],
} satisfies Record<string, [string, string]>;

/** Board, card and two-player games count wins; arcade and relax games count finished games. */
const winLabels = { ...labels, solved: ['Výhry', 'Wins'] } satisfies Record<
	string,
	[string, string]
>;
const doneLabels = { ...labels, solved: ['Dokončeno', 'Completed'] } satisfies Record<
	string,
	[string, string]
>;

/** Games with a who-beat-whom score instead of the daily puzzle and the Path (Lodě). */
const versusLabels = {
	solved: ['Výhry proti počítači', 'Wins vs computer'],
	online: ['Výhry online', 'Online wins'],
	rank: ['Hodnost', 'Rank'],
	achievements: ['Úspěchy', 'Achievements'],
} satisfies Record<string, [string, string]>;

/** Online-only live and action games: games played and online wins. */
const liveLabels = {
	solved: ['Odehrané hry', 'Games played'],
	online: ['Výhry online', 'Online wins'],
	rank: ['Hodnost', 'Rank'],
	achievements: ['Úspěchy', 'Achievements'],
} satisfies Record<string, [string, string]>;
const liveRecord = {
	board: 'online:wins',
	label: ['Výhry online', 'Online wins'] as [string, string],
};

const common = {
	cs: [
		'Denní výzva + série',
		'Cesta hvězd: 120 úrovní',
		'Nekonečno nových zadání',
		'Týdenní úkoly a vzhledy',
	],
	en: [
		'Daily puzzle + streaks',
		'Star Path: 120 levels',
		'Endless new puzzles',
		'Weekly quests & themes',
	],
};

export const PUZZLE_GAMES: Game[] = [
	{
		id: 'sudoku',
		online: 'race',
		title: 'SUDOKU',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Devět čísel, devět souhvězdí.',
		description:
			'Klasické sudoku ve čtyřech obtížnostech. Každá mřížka má jediné řešení, poznámky, kandidáty a nápovědu. Denní výzva je stejná pro všechny hráče.',
		genres: ['Hlavolam', 'Logika', 'Čísla'],
		features: common.cs,
		en: {
			tagline: 'Nine numbers, nine constellations.',
			description:
				'Classic sudoku in four difficulties. Every grid has exactly one solution, with notes, candidates and hints. The daily puzzle is the same for every player.',
			genres: ['Puzzle', 'Logic', 'Numbers'],
			features: common.en,
		},
		statLabels: labels,
		path: '/games/sudoku/index.html',
		colors: ['#55f6ff', '#7a8cff', '#2a3bff'],
		statsKey: 'gamecenter.stats.sudoku',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#55f6ff', '#7a8cff', '#2a3bff'], 1);
			const s = Math.min(w, h) * 0.62;
			ctx.save();
			ctx.translate(w / 2, h * 0.42);
			ctx.rotate(-0.12 + Math.sin(t * 0.3) * 0.03);
			const c = s / 9;
			for (let i = 0; i <= 9; i++) {
				ctx.strokeStyle = i % 3 === 0 ? 'rgba(85,246,255,.75)' : 'rgba(85,246,255,.22)';
				ctx.lineWidth = i % 3 === 0 ? 2.4 : 1;
				ctx.beginPath();
				ctx.moveTo(-s / 2 + i * c, -s / 2);
				ctx.lineTo(-s / 2 + i * c, s / 2);
				ctx.moveTo(-s / 2, -s / 2 + i * c);
				ctx.lineTo(s / 2, -s / 2 + i * c);
				ctx.stroke();
			}
			SUDOKU_DIGITS.forEach((d, i) => {
				if (!d) return;
				const x = -s / 2 + (i % 9) * c + c / 2;
				const y = -s / 2 + Math.floor(i / 9) * c + c / 2 + c * 3;
				glowText(ctx, String(d), x, y, c * 0.55, i % 4 ? '#e9fbff' : '#55f6ff');
			});
			const pulse = Math.floor(t * 0.8) % 81;
			ctx.fillStyle = 'rgba(85,246,255,.25)';
			ctx.fillRect(-s / 2 + (pulse % 9) * c, -s / 2 + Math.floor(pulse / 9) * c, c, c);
			ctx.restore();
		},
	},
	{
		id: 'nonogram',
		online: 'race',
		title: 'NONOGRAMY',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Malované křížovky, ze kterých se líhnou hvězdné bytosti.',
		description:
			'Vybarvuj políčka podle čísel u řádků a sloupců a odhal obrázek. Každý vyřešený nonogram přidá do tvé sbírky novou hvězdnou bytost. Od 8×8 po 20×20.',
		genres: ['Hlavolam', 'Logika', 'Obrázky'],
		features: [...common.cs.slice(0, 3), 'Sbírka bytostí'],
		en: {
			tagline: 'Picture puzzles that hatch star creatures.',
			description:
				'Fill cells according to the numbers beside rows and columns to reveal a picture. Every solved nonogram adds a new star creature to your collection. From 8×8 to 20×20.',
			genres: ['Puzzle', 'Logic', 'Pictures'],
			features: [...common.en.slice(0, 3), 'Creature collection'],
		},
		statLabels: labels,
		path: '/games/nonogram/index.html',
		colors: ['#ff4fd8', '#ffb86b', '#b14cff'],
		statsKey: 'gamecenter.stats.nonogram',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ff4fd8', '#ffb86b', '#b14cff'], 2);
			const rows = CREATURE.length;
			const cols = CREATURE[0]?.length ?? 10;
			const c = Math.min(w / (cols + 3), h / (rows + 6));
			const x0 = (w - cols * c) / 2;
			const y0 = h * 0.18;
			const shown = Math.floor((t * 6) % (rows * cols + 30));
			CREATURE.forEach((line, y) => {
				[...line].forEach((ch, x) => {
					ctx.strokeStyle = 'rgba(255,255,255,.08)';
					ctx.strokeRect(x0 + x * c, y0 + y * c, c, c);
					if (ch === 'X' && y * cols + x < shown) {
						ctx.fillStyle = `hsl(${310 + y * 8}, 90%, ${60 + 8 * Math.sin(x)}%)`;
						ctx.shadowColor = '#ff4fd8';
						ctx.shadowBlur = c * 0.6;
						ctx.fillRect(x0 + x * c + 1, y0 + y * c + 1, c - 2, c - 2);
						ctx.shadowBlur = 0;
					}
				});
			});
		},
	},
	{
		id: 'kakuro',
		online: 'race',
		title: 'KAKURO',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Číselná křížovka pro ty, kdo rádi počítají.',
		description:
			'Doplň číslice 1–9 tak, aby úseky dávaly zadané součty a nic se neopakovalo. Hra ti ukáže možné kombinace součtů. Mřížky od 6×6 po 11×11.',
		genres: ['Hlavolam', 'Logika', 'Čísla'],
		features: [...common.cs.slice(0, 3), 'Nápověda kombinací'],
		en: {
			tagline: 'The number crossword for people who love sums.',
			description:
				'Fill in digits 1–9 so each run adds up to its clue with no repeats. The game shows the possible combinations for each sum. Grids from 6×6 to 11×11.',
			genres: ['Puzzle', 'Logic', 'Numbers'],
			features: [...common.en.slice(0, 3), 'Combination helper'],
		},
		statLabels: labels,
		path: '/games/kakuro/index.html',
		colors: ['#ffcf5a', '#ff7a3d', '#ff4f6d'],
		statsKey: 'gamecenter.stats.kakuro',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffcf5a', '#ff7a3d', '#ff4f6d'], 3);
			const n = 5;
			const c = Math.min(w, h) * 0.15;
			const x0 = (w - n * c) / 2;
			const y0 = h * 0.14;
			const black = [0, 1, 2, 5, 10, 15, 20, 21];
			const sums: Record<number, [number, number]> = {
				1: [0, 17],
				2: [0, 9],
				5: [16, 0],
				10: [24, 0],
				15: [11, 0],
				20: [3, 0],
				21: [0, 4],
			};
			const digits = [0, 0, 0, 9, 8, 0, 7, 9, 0, 0, 0, 8, 6, 9, 1, 0, 1, 2, 0, 0, 0, 0, 1, 3, 0];
			for (let i = 0; i < n * n; i++) {
				const x = x0 + (i % n) * c;
				const y = y0 + Math.floor(i / n) * c;
				const isBlack = black.includes(i) || !digits[i];
				ctx.fillStyle = isBlack ? 'rgba(0,0,0,.45)' : 'rgba(255,255,255,.07)';
				ctx.strokeStyle = 'rgba(255,207,90,.35)';
				ctx.beginPath();
				ctx.roundRect(x + 2, y + 2, c - 4, c - 4, 6);
				ctx.fill();
				ctx.stroke();
				const clue = sums[i];
				if (clue) {
					ctx.strokeStyle = 'rgba(255,79,109,.6)';
					ctx.beginPath();
					ctx.moveTo(x + 4, y + 4);
					ctx.lineTo(x + c - 4, y + c - 4);
					ctx.stroke();
					ctx.font = `600 ${c * 0.24}px "Space Grotesk", sans-serif`;
					ctx.fillStyle = '#fff3d6';
					ctx.textAlign = 'center';
					if (clue[0]) ctx.fillText(String(clue[0]), x + c * 0.7, y + c * 0.36);
					if (clue[1]) ctx.fillText(String(clue[1]), x + c * 0.3, y + c * 0.82);
				} else if (!isBlack) {
					const on = Math.sin(t * 1.4 + i) > -0.3;
					if (on) glowText(ctx, String(digits[i]), x + c / 2, y + c / 2, c * 0.46, '#ffcf5a');
				}
			}
		},
	},
	{
		id: 'pulsar',
		online: 'race',
		title: 'PULSAR',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Padající bloky v rytmu pulsaru.',
		description:
			'Skládej padající dílky do plných řad. Maraton, Sprint 40, Ultra 2:00 a Kopání, T-spiny, kombo, odkládání dílků. Denní sprint má pro všechny stejné pořadí dílků.',
		genres: ['Hlavolam', 'Arkáda', 'Padající bloky'],
		features: [
			'Denní sprint pro všechny',
			'Cesta: 120 úkolů',
			'4 herní režimy',
			'Gesta i klávesnice',
		],
		en: {
			tagline: 'Falling blocks to the beat of a pulsar.',
			description:
				'Stack falling pieces into full rows. Marathon, Sprint 40, Ultra 2:00 and Dig, with T-spins, combos and hold. The daily sprint has the same piece order for everyone.',
			genres: ['Puzzle', 'Arcade', 'Falling blocks'],
			features: [
				'Daily sprint for everyone',
				'Path: 120 challenges',
				'4 game modes',
				'Gestures and keyboard',
			],
		},
		statLabels: doneLabels,
		path: '/games/pulsar/index.html',
		colors: ['#c77dff', '#55f6ff', '#ff5a7a'],
		statsKey: 'gamecenter.stats.pulsar',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#c77dff', '#55f6ff', '#ff5a7a'], 5);
			const c = Math.min(w / 12, h / 16);
			const x0 = (w - 10 * c) / 2;
			const y0 = h * 0.08;
			const stack = [
				'..........',
				'..........',
				'Z.........',
				'ZZ...OO..L',
				'JZ.TTOO.LL',
				'JJJ.T.SS.L',
				'IIIIGGSS.G',
			];
			const col: Record<string, string> = {
				I: '#55f6ff',
				O: '#ffe066',
				T: '#c77dff',
				S: '#6dff9e',
				Z: '#ff5a7a',
				J: '#5a8cff',
				L: '#ffa94d',
				G: '#5d5878',
			};
			const block = (x: number, y: number, k: string) => {
				ctx.fillStyle = col[k] ?? '#fff';
				ctx.shadowColor = col[k] ?? '#fff';
				ctx.shadowBlur = c * 0.4;
				ctx.fillRect(x0 + x * c + 1, y0 + y * c + 1, c - 2, c - 2);
				ctx.shadowBlur = 0;
			};
			stack.forEach((row, y) => [...row].forEach((k, x) => k !== '.' && block(x, y + 8, k)));
			const fall = ((t * 2) % 9) + 0;
			[
				[1, 0],
				[1, 1],
				[1, 2],
				[2, 2],
			].forEach(([x = 0, y = 0]) => block(x + 6, y + Math.floor(fall), 'L'));
		},
	},
	{
		id: 'fuze',
		online: 'race',
		title: 'FÚZE',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Z prachu planety, z planet hvězdy.',
		description:
			'Princip 2048 s vesmírnými tělesy: posouvej a slučuj prach, asteroidy, planety a hvězdy až k supernově a černé díře. Desky 3×3 až 5×5 a pás asteroidů jako překážky.',
		genres: ['Hlavolam', 'Slučování', '2048'],
		features: ['Denní výzva + série', 'Cesta: 120 úkolů', '4 desky', '16 vesmírných těles'],
		en: {
			tagline: 'Dust into planets, planets into stars.',
			description:
				'2048 with cosmic bodies: slide and merge dust, asteroids, planets and stars up to a supernova and a black hole. Boards from 3×3 to 5×5 and an asteroid belt of obstacles.',
			genres: ['Puzzle', 'Merge', '2048'],
			features: ['Daily puzzle + streaks', 'Path: 120 challenges', '4 boards', '16 cosmic bodies'],
		},
		statLabels: doneLabels,
		path: '/games/fuze/index.html',
		colors: ['#ffb347', '#ff4fd8', '#7a2cff'],
		statsKey: 'gamecenter.stats.fuze',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffb347', '#ff4fd8', '#7a2cff'], 6);
			const s = Math.min(w, h) * 0.17;
			const vals = [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4, 8, 2, 16, 4];
			const hues = [210, 190, 170, 140, 100, 60, 40, 20, 0, 330, 300, 190, 170, 210, 140, 190];
			const x0 = (w - 4 * s - 3 * 6) / 2;
			const y0 = h * 0.1;
			vals.forEach((v, i) => {
				const x = x0 + (i % 4) * (s + 6);
				const y = y0 + Math.floor(i / 4) * (s + 6);
				const pulse = i === Math.floor(t) % 16 ? 1.08 : 1;
				ctx.save();
				ctx.translate(x + s / 2, y + s / 2);
				ctx.scale(pulse, pulse);
				const g = ctx.createRadialGradient(-s * 0.15, -s * 0.2, 1, 0, 0, s * 0.7);
				g.addColorStop(0, `hsl(${hues[i]} 95% 72%)`);
				g.addColorStop(1, `hsl(${hues[i]} 80% 38%)`);
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.18);
				ctx.fill();
				ctx.restore();
				glowText(ctx, String(v), x + s / 2, y + s / 2, s * (v > 999 ? 0.24 : 0.32), '#ffffff');
			});
		},
	},
	{
		id: 'miny',
		online: 'race',
		title: 'MINY',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Hledání min bez hádání.',
		description:
			'Klasické hledání min, ale každé pole jde vyřešit čistou logikou z označeného startu. Tři štíty odpustí přehmat. Od 9×9 po 16×30 s 99 minami.',
		genres: ['Hlavolam', 'Logika', 'Miny'],
		features: [...common.cs.slice(0, 3), 'Žádné hádání'],
		en: {
			tagline: 'Minesweeper without guessing.',
			description:
				'Classic minesweeper, but every field can be solved by pure logic from the marked start. Three shields forgive a slip. From 9×9 up to 16×30 with 99 mines.',
			genres: ['Puzzle', 'Logic', 'Mines'],
			features: [...common.en.slice(0, 3), 'No guessing'],
		},
		statLabels: labels,
		path: '/games/miny/index.html',
		colors: ['#55c8ff', '#6dff9e', '#ff7a8a'],
		statsKey: 'gamecenter.stats.miny',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#55c8ff', '#6dff9e', '#ff7a8a'], 7);
			const n = 7;
			const c = Math.min(w, h) * 0.105;
			const x0 = (w - n * c) / 2;
			const y0 = h * 0.08;
			const nums = '1110000F2100001F21111223F1F1F2213111110000000';
			const colors = ['', '#55c8ff', '#6dff9e', '#ff7a8a', '#c77dff'];
			const opened = Math.floor(t * 4) % 60;
			for (let i = 0; i < n * n; i++) {
				const x = x0 + (i % n) * c;
				const y = y0 + Math.floor(i / n) * c;
				const ch = nums[i] ?? '0';
				const open = i < opened && ch !== 'F';
				ctx.fillStyle = open ? 'rgba(255,255,255,.05)' : 'rgba(85,200,255,.22)';
				ctx.beginPath();
				ctx.roundRect(x + 1.5, y + 1.5, c - 3, c - 3, c * 0.18);
				ctx.fill();
				if (open && ch !== '0')
					glowText(ctx, ch, x + c / 2, y + c / 2, c * 0.48, colors[Number(ch)] ?? '#fff');
				if (ch === 'F' && i < opened) glowText(ctx, '⚑', x + c / 2, y + c / 2, c * 0.5, '#ff4fd8');
			}
		},
	},
	{
		id: 'omalovanky',
		online: 'race',
		title: 'OMALOVÁNKY',
		group: 'puzzle',
		category: 'relax',
		tagline: 'Malování podle čísel pro chvíle klidu.',
		description:
			'Vybarvuj generované pixelové obrazy podle čísel: kytice, kočky, rybky, domky, houby, motýly, balóny, plachetnice, rakety, planety i mlhoviny. Štětec i kyblík na celé plochy, přibližování dvěma prsty, hotové obrazy se ukládají do galerie.',
		genres: ['Relax', 'Malování', 'Podle čísel'],
		features: ['Denní obraz', 'Cesta: 120 obrazů', '13 druhů motivů', 'Kyblík', 'Galerie'],
		en: {
			tagline: 'Colour by number for quiet moments.',
			description:
				'Paint generated pixel pictures by number: bouquets, cats, fish, cottages, mushrooms, butterflies, balloons, sailboats, rockets, planets and nebulae. A brush and a bucket for whole areas, pinch to zoom; finished pictures go to your gallery.',
			genres: ['Relax', 'Painting', 'By number'],
			features: [
				'Daily picture',
				'Path: 120 pictures',
				'13 kinds of motifs',
				'Bucket fill',
				'Gallery',
			],
		},
		statLabels: doneLabels,
		path: '/games/omalovanky/index.html',
		colors: ['#ff8ae0', '#7dff9b', '#4fd1ff'],
		statsKey: 'gamecenter.stats.omalovanky',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ff8ae0', '#7dff9b', '#4fd1ff'], 8);
			// a hot-air balloon painted colour by colour, numbers on the cells still to paint
			const n = 16,
				c = Math.min(w * 0.8, h * 0.62) / n,
				x0 = (w - n * c) / 2,
				y0 = h * 0.06,
				cells = balloonCells(),
				cyc = (t / 9) % 1,
				shown = Math.min(1, cyc / 0.8) * cells.order.length,
				cur = cells.map[cells.order[Math.min(cells.order.length - 1, Math.floor(shown))] ?? 0] ?? 0;
			ctx.fillStyle = 'rgba(0,0,0,.35)';
			ctx.fillRect(x0 - 3, y0 - 3, n * c + 6, n * c + 6);
			ctx.font = `600 ${c * 0.55}px "Space Grotesk", sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			for (let i = 0; i < n * n; i++) {
				const k = cells.map[i] ?? 0,
					x = x0 + (i % n) * c,
					y = y0 + Math.floor(i / n) * c,
					rank = cells.rank[i] ?? 0;
				if (rank < shown) {
					ctx.fillStyle = BALLOON_PAL[k] ?? '#000';
					ctx.fillRect(x, y, c + 0.5, c + 0.5);
					continue;
				}
				ctx.fillStyle = k === cur ? '#d9d2ff' : '#f2f0f8';
				ctx.fillRect(x + 0.5, y + 0.5, c - 1, c - 1);
				ctx.fillStyle = k === cur ? '#1b1048' : 'rgba(60,56,90,.6)';
				ctx.fillText(String(k + 1), x + c / 2, y + c / 2 + 0.5);
			}
			if (cyc > 0.8) {
				const k = (cyc - 0.8) / 0.2,
					gx = x0 - n * c * 0.3 + k * n * c * 1.6,
					g = ctx.createLinearGradient(gx - c * 3, y0, gx + c * 3, y0 + n * c);
				g.addColorStop(0, 'rgba(255,255,255,0)');
				g.addColorStop(0.5, 'rgba(255,255,255,.5)');
				g.addColorStop(1, 'rgba(255,255,255,0)');
				ctx.fillStyle = g;
				ctx.fillRect(x0, y0, n * c, n * c);
			}
			// the palette under the picture, current colour raised
			const r = c * 0.62,
				py = y0 + n * c + r * 2;
			BALLOON_PAL.forEach((col, k) => {
				const px = w / 2 + (k - (BALLOON_PAL.length - 1) / 2) * r * 2.5,
					on = k === cur && cyc <= 0.8;
				ctx.fillStyle = col;
				ctx.beginPath();
				ctx.arc(px, py - (on ? r * 0.3 : 0), on ? r * 1.15 : r, 0, TAU);
				ctx.fill();
				if (on) {
					ctx.strokeStyle = '#fff';
					ctx.lineWidth = 2;
					ctx.stroke();
				}
			});
		},
	},
	{
		id: 'mahjong',
		online: 'race',
		title: 'MAHJONG',
		group: 'puzzle',
		category: 'board',
		tagline: 'Dvojice nebeských kamenů.',
		description:
			'Mahjong solitaire: odebírej dvojice stejných volných kamenů s hvězdami, planetami, kometami a souhvězdími. Kámen, na který klepneš, odletí do přihrádky se čtyřmi místy a dva stejné v ní zmizí. Některé kameny leží lícem dolů. Želva, Pyramida, Pevnost, Věž a generovaná rozložení, která jdou vždy dohrát.',
		genres: ['Hlavolam', 'Kameny', 'Mahjong'],
		features: ['Denní Želva', 'Cesta: 120 rozložení', 'Přihrádka na 4 kameny', 'Skryté kameny'],
		en: {
			tagline: 'Pairs of celestial tiles.',
			description:
				'Mahjong solitaire: remove pairs of matching free tiles with stars, planets, comets and zodiacs. Tapped tiles fly to a four-place tray where two matching tiles vanish. Some tiles lie face down. Turtle, Pyramid, Fortress, Tower and generated layouts that can always be cleared.',
			genres: ['Puzzle', 'Tiles', 'Mahjong'],
			features: ['Daily Turtle', 'Path: 120 layouts', '4-tile tray', 'Hidden tiles'],
		},
		statLabels: labels,
		path: '/games/mahjong/index.html',
		colors: ['#ffd166', '#18a37a', '#e0446a'],
		statsKey: 'gamecenter.stats.mahjong',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffd166', '#18a37a', '#e0446a'], 10);
			const tw = Math.min(w / 5.6, h / 5.8);
			const th = tw * 1.34;
			const d = tw * 0.1;
			// ivory face, gold frame, jade body; kind -1 is a face-down tile
			const tile = (px: number, py: number, s: number, kind: number, glow = 0) => {
				const ww = tw * s;
				const hh = th * s;
				const dd = d * s;
				ctx.fillStyle = '#0b5f52';
				ctx.beginPath();
				ctx.roundRect(px + dd * 1.4, py + dd * 1.4, ww, hh, ww * 0.16);
				ctx.fill();
				ctx.fillStyle = '#1fae94';
				ctx.beginPath();
				ctx.roundRect(px + dd, py + dd, ww, hh, ww * 0.16);
				ctx.fill();
				if (glow) {
					ctx.shadowColor = '#6dff9e';
					ctx.shadowBlur = 24 * glow;
				}
				const g = ctx.createLinearGradient(px, py, px + ww, py + hh);
				if (kind < 0) {
					g.addColorStop(0, '#2b5d9a');
					g.addColorStop(1, '#0b1a3a');
				} else {
					g.addColorStop(0, '#fffdf7');
					g.addColorStop(1, '#efe2c6');
				}
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.roundRect(px, py, ww, hh, ww * 0.16);
				ctx.fill();
				ctx.shadowBlur = 0;
				ctx.strokeStyle = kind < 0 ? 'rgba(232,197,116,.5)' : 'rgba(190,150,80,.45)';
				ctx.lineWidth = 1;
				ctx.beginPath();
				ctx.roundRect(px + ww * 0.08, py + ww * 0.08, ww * 0.84, hh - ww * 0.16, ww * 0.1);
				ctx.stroke();
				const cx = px + ww / 2;
				const cy = py + hh / 2;
				if (kind < 0) {
					ctx.fillStyle = '#f4d68a';
					ctx.beginPath();
					for (let k = 0; k < 8; k++) {
						const r = k % 2 ? ww * 0.07 : ww * 0.26;
						const a = (k * Math.PI) / 4 - Math.PI / 2;
						ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
					}
					ctx.fill();
					return;
				}
				const cols = ['#1f4fd8', '#e0446a', '#14b08a', '#ff9a1f', '#9b3dff'];
				const col = cols[kind % cols.length] ?? '#1f4fd8';
				if (kind === 3) {
					ctx.strokeStyle = '#ff9a1f';
					ctx.lineWidth = ww * 0.04;
					for (let k = 0; k < 12; k++) {
						const a = (k * Math.PI) / 6;
						ctx.beginPath();
						ctx.moveTo(cx + Math.cos(a) * ww * 0.26, cy + Math.sin(a) * ww * 0.26);
						ctx.lineTo(cx + Math.cos(a) * ww * 0.36, cy + Math.sin(a) * ww * 0.36);
						ctx.stroke();
					}
				}
				const rg = ctx.createRadialGradient(cx - ww * 0.06, cy - ww * 0.06, 0, cx, cy, ww * 0.24);
				rg.addColorStop(0, '#ffffff');
				rg.addColorStop(0.35, col);
				rg.addColorStop(1, '#1b1240');
				ctx.fillStyle = rg;
				ctx.beginPath();
				ctx.arc(cx, cy, ww * 0.2, 0, TAU);
				ctx.fill();
				if (kind === 1 || kind === 4) {
					ctx.strokeStyle = col;
					ctx.lineWidth = ww * 0.045;
					ctx.beginPath();
					ctx.ellipse(cx, cy, ww * 0.36, ww * 0.1, -0.35, 0, TAU);
					ctx.stroke();
				}
			};
			// a small stack: base row, second layer, one face-down tile on top
			const x0 = w / 2 - tw * 2.1;
			const y0 = h * 0.15;
			const base = [0, 2, 1, 4, 1, 3, 0, 2];
			base.forEach((k, i) => tile(x0 + (i % 4) * tw, y0 + Math.floor(i / 4) * th, 1, k));
			tile(x0 + tw * 0.5 - d, y0 + th * 0.5 - d, 1, 3);
			tile(x0 + tw * 1.5 - d, y0 + th * 0.5 - d, 1, -1);
			tile(x0 + tw * 2.5 - d, y0 + th * 0.5 - d, 1, 4);
			// the tray: two matching tiles pop, then the cycle repeats
			const ts = 0.62;
			const sw = tw * ts + 8;
			const trayW = sw * 4 + 18;
			const tx = w / 2 - trayW / 2;
			const ty = y0 + th * 2 + tw * 0.35;
			ctx.fillStyle = 'rgba(0,0,0,.45)';
			ctx.beginPath();
			ctx.roundRect(tx, ty, trayW, th * ts + 16, 12);
			ctx.fill();
			const phase = (t * 0.6) % 1;
			const pop = phase > 0.7 ? (phase - 0.7) / 0.3 : 0;
			[2, 2, 0].forEach((k, i) => {
				const gone = i < 2 && pop > 0;
				const s = gone ? ts * (1 - pop) : ts;
				if (s <= 0.02) return;
				const sx = tx + 9 + i * sw + (sw - tw * s) / 2;
				const sy = ty + 8 + (th * ts - th * s) / 2;
				tile(sx, sy, s, k, gone ? 1 - pop : 0);
			});
			if (pop > 0) {
				for (let k = 0; k < 14; k++) {
					const a = (k / 14) * TAU;
					ctx.fillStyle = k % 2 ? '#6dff9e' : '#ffd166';
					ctx.globalAlpha = 1 - pop;
					ctx.beginPath();
					ctx.arc(
						tx + 9 + sw + Math.cos(a) * pop * tw,
						ty + th * ts * 0.5 + Math.sin(a) * pop * tw,
						2.5,
						0,
						TAU,
					);
					ctx.fill();
				}
				ctx.globalAlpha = 1;
			}
		},
	},
	{
		id: 'skladacka',
		online: 'race',
		title: 'SKLÁDAČKA',
		group: 'puzzle',
		category: 'relax',
		tagline: 'Co skládáš, poznáš až na konci.',
		description:
			'Skládej malované obrazy: maják nad mořem, horské jezero, balóny nad údolím, korálový útes, pohádkový hrad, sakurová zahrada, noční město, polární záře, pyramidy i planeta s prstenci, každý v jiné denní době. Po složení se obraz odhalí i se jménem a skončí v galerii. Od 24 do 150 dílků.',
		genres: ['Relax', 'Skládačka', 'Jigsaw'],
		features: ['Denní obraz', 'Cesta: 120 obrazů', '24–150 dílků', 'Galerie'],
		en: {
			tagline: 'You only find out what you built at the end.',
			description:
				'Assemble painted pictures: a lighthouse by the sea, a mountain lake, balloons over a valley, a coral reef, a fairytale castle, a cherry blossom garden, a city at night, the northern lights, pyramids and a ringed planet, each at a different time of day. When done, the picture is revealed with its name and joins your gallery. From 24 to 150 pieces.',
			genres: ['Relax', 'Jigsaw', 'Puzzle'],
			features: ['Daily picture', 'Path: 120 pictures', '24–150 pieces', 'Gallery'],
		},
		statLabels: doneLabels,
		path: '/games/skladacka/index.html',
		colors: ['#3dd6ff', '#ff8ae0', '#7a2cff'],
		statsKey: 'gamecenter.stats.skladacka',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#3dd6ff', '#ff8ae0', '#7a2cff'], 11);
			// a painted picture cut into 4 × 3 real jigsaw pieces; a joined pair flies in and snaps home
			const cols = 4,
				rows = 3,
				pw = Math.min(w * 0.82, (h * 0.62 * 4) / 3),
				ph = (pw * 3) / 4,
				cw = pw / cols,
				ch = ph / rows,
				x0 = (w - pw) / 2,
				y0 = h * 0.1;
			const pic = jigsawPicture(Math.round(pw), Math.round(ph));
			ctx.fillStyle = 'rgba(0,0,0,.35)';
			ctx.fillRect(x0, y0, pw, ph);
			ctx.strokeStyle = 'rgba(255,255,255,.25)';
			ctx.lineWidth = 1.5;
			ctx.strokeRect(x0, y0, pw, ph);
			const cyc = (t / 3.4) % 1,
				k = Math.min(1, cyc / 0.5),
				ease = 1 - (1 - k) ** 3,
				snap = cyc > 0.5 && cyc < 0.68 ? 1 - (cyc - 0.5) / 0.18 : 0,
				fade = cyc > 0.92 ? 1 - (cyc - 0.92) / 0.08 : 1;
			const moving = (x: number, y: number) => y === 1 && (x === 2 || x === 3);
			const piece = (x: number, y: number, dx: number, dy: number, rot: number, lift: number) => {
				const px = x0 + x * cw,
					py = y0 + y * ch;
				ctx.save();
				ctx.translate(px + cw / 2 + dx, py + ch / 2 + dy);
				ctx.rotate(rot);
				ctx.translate(-px - cw / 2, -py - ch / 2);
				const path = jigsawPath(x, y, cols, rows, px, py, cw, ch);
				if (lift) {
					ctx.shadowColor = 'rgba(0,0,0,.6)';
					ctx.shadowBlur = 14 * lift;
					ctx.shadowOffsetY = 8 * lift;
					ctx.fillStyle = '#000';
					ctx.fill(path);
					ctx.shadowColor = 'transparent';
				}
				ctx.save();
				ctx.clip(path);
				ctx.drawImage(pic, x0, y0, pw, ph);
				ctx.restore();
				ctx.strokeStyle = 'rgba(0,0,0,.5)';
				ctx.lineWidth = 2.2;
				ctx.stroke(path);
				ctx.strokeStyle = 'rgba(255,255,255,.35)';
				ctx.lineWidth = 1;
				ctx.stroke(path);
				ctx.restore();
			};
			for (let y = 0; y < rows; y++)
				for (let x = 0; x < cols; x++)
					if (!moving(x, y) && !(x === 0 && y === 2)) piece(x, y, 0, 0, 0, 0);
			// one loose piece waits beside the board
			piece(0, 2, -cw * 0.25, ch * 0.75, -0.25, 0.6);
			ctx.globalAlpha = fade;
			const ox = (1 - ease) * cw * 0.9,
				oy = (1 - ease) * ch * 1.7,
				rot = (1 - ease) * 0.3;
			// the joined pair rotates as one around its shared seam
			const sx = Math.cos(rot) * cw * 0.5,
				sy = Math.sin(rot) * cw * 0.5;
			piece(2, 1, ox + cw * 0.5 - sx, oy - sy, rot, 1 - ease);
			piece(3, 1, ox - cw * 0.5 + sx, oy + sy, rot, 1 - ease);
			ctx.globalAlpha = 1;
			if (snap > 0) {
				ctx.strokeStyle = `rgba(255,255,255,${snap * 0.9})`;
				ctx.lineWidth = 3;
				ctx.shadowColor = '#ff8ae0';
				ctx.shadowBlur = 16 * snap;
				ctx.stroke(jigsawPath(2, 1, cols, rows, x0 + 2 * cw, y0 + ch, cw, ch));
				ctx.stroke(jigsawPath(3, 1, cols, rows, x0 + 3 * cw, y0 + ch, cw, ch));
				ctx.shadowBlur = 0;
				ctx.shadowColor = 'transparent';
			}
		},
	},
	{
		id: 'sachy',
		online: 'turn',
		title: 'ŠACHY',
		group: 'puzzle',
		category: 'board',
		tagline: 'Šachy pod hvězdami.',
		description:
			'Šachy proti počítači v šesti silách od nováčka po mistra, denní úloha mat v 1–2 tazích, Cesta hvězd střídající úlohy a partie a hra ve dvou na jednom zařízení i online.',
		genres: ['Strategie', 'Šachy', 'Úlohy'],
		features: [
			'Denní úloha: mat v 1–2',
			'Cesta: 120 úloh a partií',
			'6 sil soupeře',
			'Ve dvou i online',
		],
		en: {
			tagline: 'Chess under the stars.',
			description:
				'Chess against the computer at six strengths from novice to master, a daily mate-in-1–2 puzzle, a Star Path that alternates puzzles and games, and two players on one device or online.',
			genres: ['Strategy', 'Chess', 'Puzzles'],
			features: [
				'Daily mate-in-1–2',
				'Path: 120 puzzles & games',
				'6 opponent strengths',
				'Two players, also online',
			],
		},
		statLabels: winLabels,
		path: '/games/sachy/index.html',
		colors: ['#ffd166', '#5b6cff', '#b14cff'],
		statsKey: 'gamecenter.stats.sachy',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffd166', '#5b6cff', '#b14cff'], 12);
			// a corner of a wooden board: the white knight jumps and checks the black king
			const n = 5,
				s = Math.min((w * 0.84) / n, (h * 0.6) / n),
				x0 = (w - n * s) / 2,
				y0 = h * 0.08;
			ctx.fillStyle = '#4a2e1a';
			ctx.beginPath();
			ctx.roundRect(x0 - s * 0.12, y0 - s * 0.12, n * s + s * 0.24, n * s + s * 0.24, s * 0.12);
			ctx.fill();
			const cyc = (t / 3.6) % 1,
				k = Math.min(1, Math.max(0, (cyc - 0.25) / 0.3)),
				check = cyc > 0.55 && cyc < 0.95;
			for (let y = 0; y < n; y++)
				for (let x = 0; x < n; x++) {
					ctx.fillStyle = (x + y) % 2 ? '#b98a5e' : '#f0dbb4';
					ctx.fillRect(x0 + x * s, y0 + y * s, s, s);
				}
			if (check) {
				const g = ctx.createRadialGradient(
					x0 + 3.5 * s,
					y0 + 0.5 * s,
					0,
					x0 + 3.5 * s,
					y0 + 0.5 * s,
					s * 0.7,
				);
				g.addColorStop(0, 'rgba(255,60,60,.9)');
				g.addColorStop(1, 'rgba(255,60,60,0)');
				ctx.fillStyle = g;
				ctx.fillRect(x0 + 3 * s, y0, s, s);
			}
			ctx.fillStyle = 'rgba(205,210,60,.42)';
			if (k >= 1) {
				ctx.fillRect(x0, y0 + 3 * s, s, s);
				ctx.fillRect(x0 + s, y0 + s, s, s);
			}
			const put = (type: number, white: boolean, x: number, y: number, lift = 0) =>
				coverChessPiece(ctx, type, white, x0 + x * s, y0 + y * s - lift, s);
			put(4, false, 0, 0);
			put(6, false, 3, 0);
			put(1, false, 2, 1);
			put(1, false, 4, 1);
			put(3, false, 4, 0);
			put(1, true, 3, 3);
			put(5, true, 4, 4);
			put(6, true, 2, 4);
			// the knight's L-jump: a shadow on the board and the piece arcing above it
			const kx = k,
				ky = 3 - 2 * k,
				lift = Math.sin(k * Math.PI) * s * 0.7;
			if (lift > 0) {
				ctx.fillStyle = 'rgba(0,0,0,.25)';
				ctx.beginPath();
				ctx.ellipse(x0 + (kx + 0.5) * s, y0 + (ky + 0.85) * s, s * 0.3, s * 0.08, 0, 0, TAU);
				ctx.fill();
			}
			put(2, true, kx, ky, lift);
		},
	},
	{
		id: 'piskvorky',
		online: 'turn',
		title: 'PIŠKVORKY',
		group: 'puzzle',
		category: 'board',
		tagline: 'Pět hvězd v řadě.',
		description:
			'Piškvorky na 15×15: hvězdy proti planetám. Soupeř ve čtyřech silách, který hlídá hrozby a počítá vynucené výhry, denní zahájení, Cesta hvězd a hra ve dvou na jednom zařízení i online.',
		genres: ['Strategie', 'Piškvorky', 'Gomoku'],
		features: ['Denní zahájení', 'Cesta: 120 partií', '4 síly soupeře', 'Ve dvou i online'],
		en: {
			tagline: 'Five stars in a row.',
			description:
				'Gomoku on 15×15: stars against planets. An opponent at four strengths that watches threats and calculates forced wins, a daily opening, the Star Path and two players on one device or online.',
			genres: ['Strategy', 'Gomoku', 'Five in a row'],
			features: [
				'Daily opening',
				'Path: 120 games',
				'4 opponent strengths',
				'Two players, also online',
			],
		},
		statLabels: winLabels,
		path: '/games/piskvorky/index.html',
		colors: ['#3dd6ff', '#ff9a1f', '#e0446a'],
		statsKey: 'gamecenter.stats.piskvorky',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#3dd6ff', '#ff9a1f', '#e0446a'], 13);
			const n = 7;
			const s = Math.min(w * 0.62, h * 0.66) / n;
			const x0 = w / 2 - (s * n) / 2;
			const y0 = h * 0.08;
			ctx.strokeStyle = 'rgba(255,255,255,.18)';
			ctx.lineWidth = 1;
			for (let i = 0; i <= n; i++) {
				ctx.beginPath();
				ctx.moveTo(x0 + i * s, y0);
				ctx.lineTo(x0 + i * s, y0 + n * s);
				ctx.moveTo(x0, y0 + i * s);
				ctx.lineTo(x0 + n * s, y0 + i * s);
				ctx.stroke();
			}
			const lit = Math.floor(t * 1.2) % 6;
			for (let i = 0; i < 5; i++) {
				if (i > lit) break;
				glowText(ctx, '★', x0 + (i + 1) * s + s / 2, y0 + (i + 1) * s + s / 2, s * 0.8, '#3dd6ff');
			}
			const planets: [number, number][] = [
				[2, 1],
				[4, 2],
				[1, 4],
				[5, 4],
			];
			planets.forEach(([x, y]) => {
				ctx.fillStyle = '#ff9a1f';
				ctx.beginPath();
				ctx.arc(x0 + x * s + s / 2, y0 + y * s + s / 2, s * 0.3, 0, TAU);
				ctx.fill();
			});
		},
	},
	{
		id: 'sokoban',
		online: 'race',
		title: 'SOKOBAN',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Skladník ve vesmírném skladu.',
		description:
			'Klasický Sokoban: dotlač všechny bedny na zářící cíle a nezasekni se v rohu. Každý sklad je vygenerovaný a zaručeně řešitelný, s limitem posunů na tři hvězdy, neomezeným vracením tahů a nápovědou.',
		genres: ['Logika', 'Sokoban', 'Hlavolam'],
		features: ['Denní sklad', 'Cesta: 120 skladů', '2–5 beden', 'Limit posunů'],
		en: {
			tagline: 'A warehouse keeper in a space depot.',
			description:
				'Classic Sokoban: push every crate onto a glowing goal without getting stuck in a corner. Every depot is generated and guaranteed solvable, with a push par for three stars, unlimited undo and hints.',
			genres: ['Logic', 'Sokoban', 'Puzzle'],
			features: ['Daily depot', 'Path: 120 depots', '2–5 crates', 'Push par'],
		},
		statLabels: labels,
		path: '/games/sokoban/index.html',
		colors: ['#ffb547', '#7fd8ff', '#6b4cff'],
		statsKey: 'gamecenter.stats.sokoban',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffb547', '#7fd8ff', '#6b4cff'], 17);
			// a little depot: the robot keeper pushes a crate along the row onto the glowing pad
			const map = ['#######', '#  #  #', '#     #', '#    .#', '#######'];
			const s = Math.min((w * 0.84) / 7, (h * 0.6) / 5),
				x0 = w / 2 - s * 3.5,
				y0 = h * 0.08;
			map.forEach((row, y) =>
				[...row].forEach((c, x) => {
					const X = x0 + x * s,
						Y = y0 + y * s;
					if (c === '#') {
						ctx.fillStyle = '#41467c';
						ctx.fillRect(X - 0.5, Y - 0.5, s + 1, s + 1);
						ctx.strokeStyle = 'rgba(10,10,40,.35)';
						ctx.lineWidth = Math.max(1, s * 0.025);
						ctx.beginPath();
						ctx.moveTo(X, Y + s / 2);
						ctx.lineTo(X + s, Y + s / 2);
						ctx.moveTo(X + (y % 2 ? s / 2 : 0), Y);
						ctx.lineTo(X + (y % 2 ? s / 2 : 0), Y + s / 2);
						ctx.stroke();
						if (map[y + 1]?.[x] && map[y + 1]?.[x] !== '#') {
							ctx.fillStyle = '#1d2046';
							ctx.fillRect(X - 0.5, Y + s * 0.72, s + 1, s * 0.28 + 0.5);
							ctx.fillStyle = 'rgba(127,216,255,.5)';
							ctx.fillRect(X + s * 0.1, Y + s * 0.84, s * 0.8, Math.max(1, s * 0.04));
						}
						return;
					}
					ctx.fillStyle = '#26244a';
					ctx.fillRect(X, Y, s, s);
					ctx.strokeStyle = 'rgba(255,255,255,.06)';
					ctx.lineWidth = 1;
					ctx.strokeRect(X + s * 0.07, Y + s * 0.07, s * 0.86, s * 0.86);
					if (c === '.') {
						ctx.save();
						ctx.shadowColor = '#7fd8ff';
						ctx.shadowBlur = s * 0.4;
						ctx.strokeStyle = '#7fd8ff';
						ctx.lineWidth = s * 0.05;
						ctx.setLineDash([s * 0.12, s * 0.08]);
						ctx.lineDashOffset = -t * s * 0.4;
						ctx.strokeRect(X + s * 0.18, Y + s * 0.18, s * 0.64, s * 0.64);
						ctx.restore();
					}
				}),
			);
			// three pushes, one tile each, then the crate glows on the pad
			const cyc = (t / 4.5) % 1,
				k = Math.max(0, Math.min(3, (cyc - 0.1) / 0.18)),
				stepK = Math.floor(k) + Math.min(1, ((k % 1) * 1.6) ** 2),
				cx = 2 + Math.min(3, stepK),
				on = cyc > 0.66,
				fade = cyc > 0.94 ? 1 - (cyc - 0.94) / 0.06 : 1;
			ctx.globalAlpha = fade;
			sokobanCrate(ctx, x0 + cx * s, y0 + 3 * s, s, on, t);
			sokobanBot(ctx, x0 + (cx - 1) * s, y0 + 3 * s, s, t, k < 3 && cyc > 0.1);
			ctx.globalAlpha = 1;
		},
	},
	{
		id: 'clickomania',
		online: 'race',
		title: 'CLICKOMANIA',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Nech prasknout skupiny krystalů.',
		description:
			'Klasická Clickomania: klepni na skupinu aspoň dvou stejných krystalů, zbytek spadne dolů a prázdné sloupce se přisunou. Vyčisti celou plochu. Každá deska je ověřená řešitelem, takže jde vždy vyčistit.',
		genres: ['Logika', 'Clickomania', 'Hlavolam'],
		features: ['Denní deska', 'Cesta: 120 desek', '3–5 barev', 'Vždy řešitelná'],
		en: {
			tagline: 'Let groups of crystals burst.',
			description:
				'Classic Clickomania: tap a group of two or more matching crystals, the rest falls down and empty columns slide in. Clear the whole board. Every board is checked by a solver, so it can always be cleared.',
			genres: ['Logic', 'Clickomania', 'Puzzle'],
			features: ['Daily board', 'Path: 120 boards', '3–5 colours', 'Always solvable'],
		},
		statLabels: labels,
		path: '/games/clickomania/index.html',
		colors: ['#ff5f7e', '#ffc04d', '#5d9bff'],
		statsKey: 'gamecenter.stats.clickomania',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ff5f7e', '#ffc04d', '#5d9bff'], 19);
			const cols = 7;
			const rows = 5;
			const s = Math.min((w * 0.66) / cols, (h * 0.6) / rows);
			const x0 = w / 2 - (s * cols) / 2;
			const y0 = h * 0.1;
			const colors = ['#ff5f7e', '#ffc04d', '#3ddc97', '#5d9bff', '#c06bff'];
			// a group of three bursts and rebuilds in a loop
			const phase = (t * 0.6) % 1;
			for (let x = 0; x < cols; x++)
				for (let y = 0; y < rows; y++) {
					const c = (x * 7 + y * 3 + ((x * y) % 4)) % colors.length;
					const burst = y === rows - 1 && x >= 2 && x <= 4;
					const k = burst ? Math.max(0, 1 - Math.max(0, phase - 0.5) * 4) : 1;
					if (k <= 0) continue;
					const cx = x0 + x * s + s / 2;
					const cy = y0 + y * s + s / 2;
					const r = (s / 2 - 3) * k;
					ctx.save();
					ctx.fillStyle = burst ? '#3ddc97' : (colors[c] ?? '#fff');
					if (burst) {
						ctx.shadowColor = '#3ddc97';
						ctx.shadowBlur = s * 0.6 * (0.5 + 0.5 * Math.sin(t * 6));
					}
					ctx.beginPath();
					ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.45);
					ctx.fill();
					ctx.restore();
					ctx.fillStyle = 'rgba(255,255,255,.35)';
					ctx.fillRect(cx - r * 0.5, cy - r * 0.75, r, r * 0.22);
				}
		},
	},
	{
		id: 'mlsoun',
		online: 'race',
		title: 'MLSOUN',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Spořádej tečky, utíkej přízrakům.',
		description:
			'Honička v neonovém bludišti na motivy Pac-Mana: sněz všechny tečky a nenech se chytit čtyřmi přízraky, z nichž každý honí jinak. Velká tečka je vyleká a pak je můžeš sníst. Každé bludiště je nové, denní je pro všechny stejné.',
		genres: ['Arkáda', 'Bludiště', 'Honička'],
		features: ['Denní bludiště', 'Cesta: 120 bludišť', 'Arkáda na skóre', 'Tah prstem i šipky'],
		en: {
			tagline: 'Eat the dots, run from the ghosts.',
			description:
				"A chase through a neon maze in the spirit of Pac-Man: eat every dot and don't get caught by four ghosts that each hunt differently. A big dot scares them and then you can eat them. Every maze is new; the daily one is the same for everyone.",
			genres: ['Arcade', 'Maze', 'Chase'],
			features: ['Daily maze', 'Path: 120 mazes', 'Arcade for score', 'Swipe or arrows'],
		},
		statLabels: doneLabels,
		path: '/games/mlsoun/index.html',
		colors: ['#ffe066', '#5d7bff', '#ff5a7a'],
		statsKey: 'gamecenter.stats.mlsoun',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffe066', '#5d7bff', '#ff5a7a'], 23);
			const s = Math.min(w / 9, h / 12);
			const y = h * 0.36;
			// maze walls above and below the corridor
			ctx.strokeStyle = '#5d7bff';
			ctx.lineWidth = Math.max(2, s * 0.12);
			ctx.shadowColor = '#5d7bff';
			ctx.shadowBlur = s * 0.5;
			ctx.beginPath();
			ctx.roundRect(w * 0.06, y - s * 1.1, w * 0.88, s * 0.5, s * 0.25);
			ctx.roundRect(w * 0.06, y + s * 0.6, w * 0.88, s * 0.5, s * 0.25);
			ctx.stroke();
			ctx.shadowBlur = 0;
			// the muncher runs right, eating dots; a ghost follows
			const span = w * 0.88;
			const px = w * 0.06 + ((t * s * 2.2) % (span + s * 3)) - s;
			ctx.fillStyle = '#ffd9a8';
			for (let x = w * 0.1; x < w * 0.94; x += s * 0.8)
				if (x > px + s * 0.2) ctx.fillRect(x - s * 0.07, y - s * 0.07, s * 0.14, s * 0.14);
			const open = 0.1 + 0.5 * Math.abs(Math.sin(t * 9));
			ctx.fillStyle = '#ffe066';
			ctx.shadowColor = '#ffe066';
			ctx.shadowBlur = s * 0.6;
			ctx.beginPath();
			ctx.moveTo(px, y);
			ctx.arc(px, y, s * 0.42, open, TAU - open);
			ctx.closePath();
			ctx.fill();
			const gx = px - s * 1.8;
			const r = s * 0.42;
			ctx.fillStyle = '#ff5a7a';
			ctx.shadowColor = '#ff5a7a';
			ctx.beginPath();
			ctx.arc(gx, y - r * 0.1, r, Math.PI, 0);
			ctx.lineTo(gx + r, y + r * 0.85);
			for (let k = 0; k < 3; k++)
				ctx.quadraticCurveTo(
					gx + r - (k + 0.5) * ((2 * r) / 3),
					y + r * 0.55,
					gx + r - (k + 1) * ((2 * r) / 3),
					y + r * 0.85,
				);
			ctx.closePath();
			ctx.fill();
			ctx.shadowBlur = 0;
			ctx.fillStyle = '#fff';
			ctx.beginPath();
			ctx.arc(gx - r * 0.35, y - r * 0.2, r * 0.24, 0, TAU);
			ctx.moveTo(gx + r * 0.59, y - r * 0.2);
			ctx.arc(gx + r * 0.35, y - r * 0.2, r * 0.24, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#1b1a52';
			ctx.beginPath();
			ctx.arc(gx - r * 0.25, y - r * 0.2, r * 0.12, 0, TAU);
			ctx.moveTo(gx + r * 0.57, y - r * 0.2);
			ctx.arc(gx + r * 0.45, y - r * 0.2, r * 0.12, 0, TAU);
			ctx.fill();
		},
	},
	{
		id: 'had',
		online: 'race',
		title: 'HAD',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Sbírej plody, rosti, nenaraz.',
		description:
			'Klasický had v neonu: veď ho pro plody, každý ho prodlouží a zrychlí, a nesmíš narazit do zdi ani do vlastního ocasu. Sprint na mapě s překážkami, nekonečná Klasika a režim bez stěn, kde okrajem projdeš na druhou stranu.',
		genres: ['Arkáda', 'Had', 'Postřeh'],
		features: ['Denní sprint', 'Cesta: 120 map', 'Skóre i bez stěn', 'Tah prstem i šipky'],
		en: {
			tagline: 'Eat the fruit, grow, don’t crash.',
			description:
				'The classic snake in neon: guide it to the fruit, every one makes it longer and faster, and don’t hit a wall or your own tail. A sprint on a map with obstacles, endless Classic and a no-walls mode where you pass through the edges.',
			genres: ['Arcade', 'Snake', 'Reflexes'],
			features: ['Daily sprint', 'Path: 120 maps', 'Score and no walls', 'Swipe or arrows'],
		},
		statLabels: doneLabels,
		path: '/games/had/index.html',
		colors: ['#6dff9e', '#55f6ff', '#ff5a7a'],
		statsKey: 'gamecenter.stats.had',
		cover(ctx, w, h, t) {
			// a night garden: the striped snake slithers along a wave and snaps up an apple
			const c = Math.min(w, h) / 9;
			for (let y = 0; y * c < h; y++)
				for (let x = 0; x * c < w; x++) {
					ctx.fillStyle = (x + y) % 2 ? '#13301f' : '#16372a';
					ctx.fillRect(x * c, y * c, c + 0.5, c + 0.5);
				}
			const cyc = (t / 5) % 1,
				headX = -w * 0.1 + cyc * w * 1.3,
				path = (x: number) => h * 0.42 + Math.sin(x / (w * 0.22) - t * 1.5) * h * 0.12,
				len = w * 0.75,
				appleX = w * 0.78,
				eaten = headX > appleX - c * 0.4;
			if (!eaten) coverApple(ctx, appleX, path(appleX) + Math.sin(t * 4) * c * 0.05, c * 0.42);
			for (let pass = 0; pass < 2; pass++)
				for (let d = len; d >= 0; d -= c * 0.15) {
					const x = headX - d,
						k = d / len,
						bulge = eaten && Math.abs(d - (headX - appleX) * 1.1) < c * 0.6 ? c * 0.12 : 0,
						r = c * (0.4 - 0.22 * k ** 1.4) + bulge;
					ctx.fillStyle = pass
						? `hsl(${(d / c) % 1 < 0.5 ? 110 : 135} 70% ${(d / c) % 1 < 0.5 ? 40 : 60}%)`
						: '#14401f';
					ctx.beginPath();
					ctx.arc(x, path(x), r + (pass ? 0 : 1.5), 0, TAU);
					ctx.fill();
				}
			const hy = path(headX),
				ang = Math.atan2(path(headX + 1) - hy, 1);
			ctx.save();
			ctx.translate(headX, hy);
			ctx.rotate(ang);
			if (t % 1.6 < 0.4) {
				ctx.strokeStyle = '#ff3a5a';
				ctx.lineWidth = Math.max(1.5, c * 0.06);
				ctx.lineCap = 'round';
				ctx.beginPath();
				ctx.moveTo(c * 0.4, 0);
				ctx.lineTo(c * 0.85, 0);
				ctx.lineTo(c * 0.97, -c * 0.09);
				ctx.moveTo(c * 0.85, 0);
				ctx.lineTo(c * 0.97, c * 0.09);
				ctx.stroke();
			}
			ctx.fillStyle = '#14401f';
			ctx.beginPath();
			ctx.ellipse(c * 0.05, 0, c * 0.5, c * 0.42, 0, 0, TAU);
			ctx.fill();
			ctx.fillStyle = 'hsl(120 70% 56%)';
			ctx.beginPath();
			ctx.ellipse(c * 0.05, 0, c * 0.45, c * 0.37, 0, 0, TAU);
			ctx.fill();
			for (const sd of [-1, 1]) {
				ctx.fillStyle = '#fff';
				ctx.beginPath();
				ctx.arc(c * 0.12, sd * c * 0.19, c * 0.13, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#10102e';
				ctx.beginPath();
				ctx.arc(c * 0.17, sd * c * 0.19, c * 0.065, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'tanky',
		online: 'turn',
		title: 'TANKY',
		group: 'puzzle',
		category: 'duo',
		tagline: 'Úhel, síla, vítr. Pal!',
		description:
			'Dělostřelecký souboj dvou tanků na tahy: nastav úhel a sílu, počítej s větrem a trefuj soupeře přes kopec. Výbuchy hloubí terén, k dispozici je těžká a trojitá střela, kopáč i hlína. Proti počítači, ve dvou na jednom zařízení i online.',
		genres: ['Pro dva', 'Dělostřelectvo', 'Tahy'],
		features: ['Online souboje', 'Dva hráči na jednom zařízení', '3 síly počítače', '5 zbraní'],
		en: {
			tagline: 'Angle, power, wind. Fire!',
			description:
				'A turn-based artillery duel of two tanks: set the angle and power, mind the wind and hit the opponent over the hill. Explosions dig into the terrain; heavy and triple shells, a digger and dirt are at hand. Against the computer, two players on one device or online.',
			genres: ['Two players', 'Artillery', 'Turn-based'],
			features: ['Online duels', 'Two players, one device', '3 computer strengths', '5 weapons'],
		},
		statLabels: winLabels,
		path: '/games/tanky/index.html',
		colors: ['#55f6ff', '#ff6fb5', '#ff8a3d'],
		statsKey: 'gamecenter.stats.tanky',
		cover(ctx, w, h, t) {
			const sky = ctx.createLinearGradient(0, 0, 0, h);
			sky.addColorStop(0, '#1a1240');
			sky.addColorStop(0.55, '#5a2a6e');
			sky.addColorStop(1, '#ff8a5c');
			ctx.fillStyle = sky;
			ctx.fillRect(0, 0, w, h);
			const sx = w * 0.55,
				sy = h * 0.4,
				sr = Math.min(w, h) * 0.1;
			const glow = ctx.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 4);
			glow.addColorStop(0, 'rgba(255,210,122,.55)');
			glow.addColorStop(1, 'rgba(255,210,122,0)');
			ctx.fillStyle = glow;
			ctx.fillRect(0, 0, w, h);
			ctx.fillStyle = '#ffd27a';
			ctx.beginPath();
			ctx.arc(sx, sy, sr, 0, TAU);
			ctx.fill();
			// hills with a row of pine silhouettes
			const hill = (x: number) => h * 0.52 + Math.sin((x / w) * 7 + 2) * h * 0.035;
			ctx.fillStyle = '#2e1c4a';
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w; x += 6) ctx.lineTo(x, hill(x));
			ctx.lineTo(w, h);
			ctx.fill();
			for (let x = 4; x < w; x += w * 0.06) {
				const th = h * (0.04 + ((x * 7) % 3) * 0.012);
				ctx.beginPath();
				ctx.moveTo(x - th * 0.35, hill(x) + 2);
				ctx.lineTo(x, hill(x) - th);
				ctx.lineTo(x + th * 0.35, hill(x) + 2);
				ctx.fill();
			}
			const ground = (x: number) =>
				h * 0.64 + Math.sin((x / w) * 5 + 1) * h * 0.04 - Math.sin((x / w) * 3.1) * h * 0.05;
			const soil = ctx.createLinearGradient(0, h * 0.55, 0, h);
			soil.addColorStop(0, '#8c603e');
			soil.addColorStop(1, '#3e261e');
			ctx.fillStyle = soil;
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w; x += 4) ctx.lineTo(x, ground(x));
			ctx.lineTo(w, h);
			ctx.fill();
			ctx.strokeStyle = '#8ae06a';
			ctx.lineWidth = Math.max(3, h * 0.025);
			ctx.beginPath();
			for (let x = 0; x <= w; x += 4) ctx.lineTo(x, ground(x) + h * 0.008);
			ctx.stroke();
			// the blue tank fires, the shell arcs over and hits the pink one
			const s = Math.min(w, h * 0.85) / 140,
				ax = w * 0.22,
				bx = w * 0.78,
				cyc = (t * 0.42) % 1,
				fly = Math.min(1, cyc / 0.6),
				boom = cyc > 0.6 ? (cyc - 0.6) / 0.4 : -1;
			const start = { x: ax + 14 * s, y: ground(ax) - 26 * s },
				end = { x: bx, y: ground(bx) - 10 * s };
			const arc = (k: number) => ({
				x: start.x + (end.x - start.x) * k,
				y: start.y + (end.y - start.y) * k - Math.sin(k * Math.PI) * h * 0.36,
			});
			const kick = Math.max(0, 1 - cyc * 8);
			coverTank(ctx, ax, ground(ax), s, '#55f6ff', 50, kick, t);
			coverTank(ctx, bx, ground(bx), s, '#ff6fb5', 135, 0, t + 1);
			if (boom < 0) {
				for (let i = 1; i < 6; i++) {
					const p = arc(Math.max(0, fly - i * 0.045));
					ctx.fillStyle = `rgba(235,235,245,${0.45 - i * 0.07})`;
					ctx.beginPath();
					ctx.arc(p.x, p.y, s * (1 + i * 0.45), 0, TAU);
					ctx.fill();
				}
				const p = arc(fly),
					q = arc(Math.min(1, fly + 0.01));
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
				ctx.scale(s * 1.2, s * 1.2);
				ctx.fillStyle = '#ffb02e';
				ctx.beginPath();
				ctx.moveTo(-5, -1.6);
				ctx.lineTo(-10 - Math.sin(t * 40) * 2, 0);
				ctx.lineTo(-5, 1.6);
				ctx.fill();
				ctx.fillStyle = '#d8bc72';
				ctx.beginPath();
				ctx.moveTo(-5, -2.4);
				ctx.lineTo(2, -2.4);
				ctx.quadraticCurveTo(8, 0, 2, 2.4);
				ctx.lineTo(-5, 2.4);
				ctx.fill();
				ctx.restore();
			} else {
				const r = h * (0.1 + boom * 0.14),
					a = Math.max(0, 1 - boom * 1.3);
				const g = ctx.createRadialGradient(end.x, end.y, 0, end.x, end.y, r);
				g.addColorStop(0, `rgba(255,255,230,${a})`);
				g.addColorStop(0.4, `rgba(255,210,90,${a})`);
				g.addColorStop(0.75, `rgba(255,110,40,${a * 0.8})`);
				g.addColorStop(1, 'rgba(200,40,30,0)');
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.arc(end.x, end.y, r, 0, TAU);
				ctx.fill();
				ctx.globalAlpha = Math.min(1, a * 2);
				ctx.font = `900 ${Math.round(h * 0.1)}px Unbounded, sans-serif`;
				ctx.textAlign = 'center';
				ctx.lineWidth = Math.max(2, h * 0.02);
				ctx.strokeStyle = 'rgba(20,8,30,.8)';
				const ty = ground(bx) - h * 0.28 - boom * h * 0.08;
				ctx.strokeText('-34', bx, ty);
				ctx.fillStyle = '#ff5a7a';
				ctx.fillText('-34', bx, ty);
				ctx.globalAlpha = 1;
			}
		},
	},
	{
		id: 'cervici',
		online: 'turn',
		title: 'ČERVÍCI',
		group: 'puzzle',
		category: 'duo',
		tagline: 'Bazuka, granát, nálet. Tvůj tah!',
		description:
			'Tahová válka dvou týmů červů na zničitelném ostrově na motivy Worms: chodíš, skáčeš, míříš a pálíš z bazuky, granátu, brokovnice, dynamitu nebo náletu. Výbuchy hloubí jeskyně a odhazují červy, voda je smrtelná. Proti počítači, ve dvou na jednom zařízení i online.',
		genres: ['Pro dva', 'Válka červů', 'Tahy'],
		features: ['Online souboje', 'Dva hráči na jednom zařízení', 'Zničitelný ostrov', '5 zbraní'],
		en: {
			tagline: 'Bazooka, grenade, air strike. Your turn!',
			description:
				'A turn-based war of two worm teams on a destructible island in the spirit of Worms: walk, jump, aim and fire a bazooka, grenade, shotgun, dynamite or an air strike. Explosions dig caves and throw worms around; the water is deadly. Against the computer, two players on one device or online.',
			genres: ['Two players', 'Worm war', 'Turn-based'],
			features: ['Online duels', 'Two players, one device', 'Destructible island', '5 weapons'],
		},
		statLabels: winLabels,
		path: '/games/cervici/index.html',
		colors: ['#ff9db8', '#55f6ff', '#ff8a3d'],
		statsKey: 'gamecenter.stats.cervici',
		cover(ctx, w, h, t) {
			const sky = ctx.createLinearGradient(0, 0, 0, h);
			sky.addColorStop(0, '#1b1550');
			sky.addColorStop(0.6, '#6a3a8a');
			sky.addColorStop(1, '#ff9a6a');
			ctx.fillStyle = sky;
			ctx.fillRect(0, 0, w, h);
			const glow = ctx.createRadialGradient(w * 0.7, h * 0.55, 0, w * 0.7, h * 0.55, h * 0.5);
			glow.addColorStop(0, 'rgba(255,230,160,.5)');
			glow.addColorStop(1, 'rgba(255,230,160,0)');
			ctx.fillStyle = glow;
			ctx.fillRect(0, 0, w, h);
			ctx.fillStyle = '#ffd27a';
			ctx.beginPath();
			ctx.arc(w * 0.7, h * 0.55, h * 0.12, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#5a3a86';
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w; x += 6)
				ctx.lineTo(x, h * 0.62 - Math.abs(Math.sin((x / w) * 5 + 0.5)) * h * 0.14);
			ctx.lineTo(w, h);
			ctx.fill();
			// the island with grass, a palm and the sea
			const ground = (x: number) =>
				h * 0.6 - Math.sin((x / w) * 6.2 + 0.4) * h * 0.04 - Math.sin((x / w) * 2.4 + 1) * h * 0.05;
			const soil = ctx.createLinearGradient(0, h * 0.5, 0, h);
			soil.addColorStop(0, '#96643e');
			soil.addColorStop(1, '#4a2c1c');
			ctx.fillStyle = soil;
			ctx.beginPath();
			ctx.moveTo(w * 0.03, h);
			for (let x = w * 0.03; x <= w * 0.97; x += 3) ctx.lineTo(x, ground(x));
			ctx.lineTo(w * 0.97, h);
			ctx.fill();
			ctx.strokeStyle = '#76d656';
			ctx.lineWidth = Math.max(3, h * 0.035);
			ctx.beginPath();
			for (let x = w * 0.03; x <= w * 0.97; x += 3) ctx.lineTo(x, ground(x) + h * 0.012);
			ctx.stroke();
			const s = Math.min(w, h * 0.8) / 84;
			coverPalm(ctx, w * 0.5, ground(w * 0.5) + 2, s * 0.9);
			ctx.fillStyle = '#1e5a92';
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w; x += 6)
				ctx.lineTo(x, h * 0.9 + Math.sin(x * 0.05 + t * 2) * h * 0.012);
			ctx.lineTo(w, h);
			ctx.fill();
			// a bazooka shot arcs over the palm and hits the pink worm
			const ax = w * 0.24,
				bx = w * 0.76,
				cyc = (t * 0.45) % 1,
				fly = Math.min(1, cyc / 0.62),
				boom = cyc > 0.62 ? (cyc - 0.62) / 0.38 : -1;
			const arc = (k: number) => ({
				x: ax + w * 0.06 + (bx - ax - w * 0.06) * k,
				y:
					ground(ax) -
					h * 0.2 +
					(ground(bx) - h * 0.1 - ground(ax) + h * 0.2) * k -
					Math.sin(k * Math.PI) * h * 0.38,
			});
			const hop = boom >= 0 ? Math.sin(Math.min(1, boom * 1.6) * Math.PI) * h * 0.12 : 0;
			coverWorm(ctx, ax, ground(ax) + 1, s, 1, '#55f6ff', t, 40, true);
			coverWorm(ctx, bx, ground(bx) + 1 - hop, s, -1, '#ff6fb5', t + 1, boom >= 0 ? 60 : 0, false);
			if (boom < 0) {
				for (let i = 1; i < 6; i++) {
					const p = arc(Math.max(0, fly - i * 0.05));
					ctx.fillStyle = `rgba(235,235,245,${0.45 - i * 0.07})`;
					ctx.beginPath();
					ctx.arc(p.x, p.y, s * (1.2 + i * 0.5), 0, TAU);
					ctx.fill();
				}
				const p = arc(fly),
					q = arc(Math.min(1, fly + 0.01));
				ctx.save();
				ctx.translate(p.x, p.y);
				ctx.rotate(Math.atan2(q.y - p.y, q.x - p.x));
				ctx.scale(s, s);
				ctx.fillStyle = '#ffb02e';
				ctx.beginPath();
				ctx.moveTo(-6, -1.6);
				ctx.lineTo(-11 - Math.sin(t * 40) * 2, 0);
				ctx.lineTo(-6, 1.6);
				ctx.fill();
				ctx.fillStyle = '#dfe3f0';
				ctx.fillRect(-6, -2.2, 10, 4.4);
				ctx.fillStyle = '#e8344a';
				ctx.beginPath();
				ctx.moveTo(4, -2.2);
				ctx.quadraticCurveTo(9, 0, 4, 2.2);
				ctx.fill();
				ctx.restore();
			} else {
				const e = arc(1),
					r = h * (0.1 + boom * 0.14),
					a = Math.max(0, 1 - boom * 1.3);
				const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
				g.addColorStop(0, `rgba(255,255,230,${a})`);
				g.addColorStop(0.4, `rgba(255,210,90,${a})`);
				g.addColorStop(0.75, `rgba(255,110,40,${a * 0.8})`);
				g.addColorStop(1, 'rgba(200,40,30,0)');
				ctx.fillStyle = g;
				ctx.beginPath();
				ctx.arc(e.x, e.y, r, 0, TAU);
				ctx.fill();
				ctx.globalAlpha = Math.min(1, a * 2);
				ctx.font = `900 ${Math.round(h * 0.11)}px Unbounded, sans-serif`;
				ctx.textAlign = 'center';
				ctx.lineWidth = Math.max(2, h * 0.02);
				ctx.strokeStyle = 'rgba(20,8,30,.8)';
				ctx.strokeText('-48', bx, ground(bx) - h * 0.3 - boom * h * 0.08);
				ctx.fillStyle = '#ff6fb5';
				ctx.fillText('-48', bx, ground(bx) - h * 0.3 - boom * h * 0.08);
				ctx.globalAlpha = 1;
			}
		},
	},
	{
		id: 'rybky',
		online: 'race',
		title: 'RYBKY',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Dvě rybky, jedna cesta ven.',
		description:
			'Logická hra pod vodou na motivy Fish Fillets: malá a velká rybka musí uplavat z jeskyně. Malá pohne jen lehkými věcmi, velká i ocelí, předměty padají a na rybku nesmí nic spadnout. Stovky ověřených jeskyní od mělčiny po propast.',
		genres: ['Logika', 'Fyzika', 'Hlavolam'],
		features: ['Denní jeskyně', 'Cesta: 120 jeskyní', '2 rybky', 'Vrácení tahů'],
		en: {
			tagline: 'Two fish, one way out.',
			description:
				'An underwater logic game in the spirit of Fish Fillets: a small and a big fish must swim out of a cave. The small one moves only light things, the big one steel too, objects fall and nothing may land on a fish. Hundreds of verified caves from shallows to the abyss.',
			genres: ['Logic', 'Physics', 'Puzzle'],
			features: ['Daily cave', 'Path: 120 caves', '2 fish', 'Undo'],
		},
		statLabels: labels,
		path: '/games/rybky/index.html',
		colors: ['#4d8bff', '#ffb547', '#2ad6c4'],
		statsKey: 'gamecenter.stats.rybky',
		cover(ctx, w, h, t) {
			const g = ctx.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, '#0d4d6e');
			g.addColorStop(1, '#03101f');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			ctx.fillStyle = 'rgba(170,230,255,.06)';
			for (let i = 0; i < 3; i++) {
				const x = w * (0.15 + i * 0.3) + Math.sin(t * 0.3 + i) * 20;
				ctx.beginPath();
				ctx.moveTo(x, 0);
				ctx.lineTo(x + w * 0.08, 0);
				ctx.lineTo(x - w * 0.1, h);
				ctx.lineTo(x - w * 0.18, h);
				ctx.fill();
			}
			// bubbles
			for (let i = 0; i < 14; i++) {
				const bx = ((i * 73) % 100) / 100;
				const by = 1 - ((t * 0.08 + i * 0.13) % 1);
				ctx.strokeStyle = 'rgba(200,240,255,.35)';
				ctx.lineWidth = 1.2;
				ctx.beginPath();
				ctx.arc(w * bx, h * by, 2 + (i % 3), 0, TAU);
				ctx.stroke();
			}
			const fish = (x: number, y: number, s: number, body: string, fin: string, dir: number) => {
				ctx.save();
				ctx.translate(x, y);
				ctx.scale(dir, 1);
				ctx.fillStyle = fin;
				ctx.beginPath();
				ctx.moveTo(-s * 0.55, 0);
				ctx.lineTo(-s, -s * 0.35);
				ctx.lineTo(-s, s * 0.35);
				ctx.fill();
				ctx.fillStyle = body;
				ctx.beginPath();
				ctx.ellipse(0, 0, s * 0.62, s * 0.38, 0, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#fff';
				ctx.beginPath();
				ctx.arc(s * 0.3, -s * 0.08, s * 0.1, 0, TAU);
				ctx.fill();
				ctx.fillStyle = '#0b1630';
				ctx.beginPath();
				ctx.arc(s * 0.33, -s * 0.08, s * 0.05, 0, TAU);
				ctx.fill();
				ctx.restore();
			};
			const m = Math.min(w, h);
			// a steel block and a crate on rock, the fish swim by
			ctx.fillStyle = '#24434f';
			ctx.fillRect(0, h * 0.82, w, h * 0.18);
			ctx.fillStyle = '#8e9aab';
			ctx.fillRect(w * 0.62, h * 0.64, m * 0.18, m * 0.18);
			ctx.fillStyle = '#d98f4a';
			ctx.fillRect(w * 0.3, h * 0.7, m * 0.12, m * 0.12);
			fish(w * 0.35 + Math.sin(t * 0.7) * w * 0.08, h * 0.35, m * 0.22, '#4d8bff', '#2f62c9', 1);
			fish(w * 0.7 - Math.sin(t * 0.9) * w * 0.06, h * 0.5, m * 0.13, '#ffb547', '#e8862a', -1);
		},
	},
	{
		id: 'skokan',
		title: 'SKOKAN',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Skákej pořád výš!',
		description:
			'Na motivy Doodle Jumpu: zelený panáček z čtverečkovaného sešitu sám skáče po plošinkách a ty ho posíláš doleva a doprava. Pohyblivé, lámavé a mizející plošinky, pružiny, vrtulka, raketový batoh, příšery a černé díry. Sešit nebo vesmír, denní skok a Cesta se zlatými hvězdami.',
		genres: ['Arkáda', 'Skákačka', 'Nekonečná'],
		features: ['Sešit a Vesmír', 'Denní skok', 'Cesta: 120 skoků', 'Žebříčky výšky'],
		en: {
			tagline: 'Jump higher and higher!',
			description:
				'In the spirit of Doodle Jump: a green doodle from a squared notebook bounces up the platforms by itself and you steer it left and right. Moving, breaking and vanishing platforms, springs, a propeller, a jetpack, monsters and black holes. Notebook or space, a daily jump and a Path with gold stars.',
			genres: ['Arcade', 'Jumper', 'Endless'],
			features: ['Notebook and Space', 'Daily jump', 'Path: 120 jumps', 'Height leaderboards'],
		},
		statLabels: doneLabels,
		path: '/games/skokan/index.html',
		colors: ['#7fd34a', '#5ab8ff', '#f8f3e3'],
		statsKey: 'gamecenter.stats.skokan',
		cover(ctx, w, h, t) {
			// squared notebook paper; the doodle bounces up while the platforms scroll down
			const INK = '#2b2b3a',
				s = Math.max(12, w / 20),
				scroll = (t * 40) % (h * 0.25);
			ctx.fillStyle = '#f8f3e3';
			ctx.fillRect(0, 0, w, h);
			ctx.strokeStyle = 'rgba(120,160,210,.4)';
			ctx.lineWidth = 1;
			ctx.beginPath();
			for (let x = 0; x <= w; x += s) {
				ctx.moveTo(x + 0.5, 0);
				ctx.lineTo(x + 0.5, h);
			}
			for (let y = (scroll % s) - s; y <= h; y += s) {
				ctx.moveTo(0, y + 0.5);
				ctx.lineTo(w, y + 0.5);
			}
			ctx.stroke();
			ctx.strokeStyle = 'rgba(230,90,90,.4)';
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.moveTo(w * 0.08, 0);
			ctx.lineTo(w * 0.08, h);
			ctx.stroke();
			const pw = w * 0.2,
				ph = Math.max(8, h * 0.028);
			const plat = (x: number, y: number, c1: string, c2: string) => {
				ctx.fillStyle = c1;
				ctx.beginPath();
				ctx.roundRect(x - pw / 2, y, pw, ph, ph / 2);
				ctx.fill();
				ctx.fillStyle = c2;
				ctx.beginPath();
				ctx.roundRect(x - pw / 2 + 2, y + ph * 0.55, pw - 4, ph * 0.38, ph / 3);
				ctx.fill();
				ctx.strokeStyle = INK;
				ctx.lineWidth = 2;
				ctx.beginPath();
				ctx.roundRect(x - pw / 2, y, pw, ph, ph / 2);
				ctx.stroke();
			};
			const rows = [0.18, 0.28, 0.43, 0.53, 0.68, 0.78, 0.93, 1.03];
			rows.forEach((ry, i) => {
				const y = ((ry * h + scroll) % (h * 1.0)) - ph,
					x = w * (0.2 + ((i * 0.37 + 0.13) % 1) * 0.6);
				if (i % 4 === 1) plat(x + Math.sin(t * 1.5 + i) * w * 0.12, y, '#5ab8ff', '#2a74c8');
				else plat(x, y, '#7fd34a', '#4e9a2a');
			});
			// the doodle: bean body, striped trousers, snout and legs
			const bounce = Math.abs(Math.sin(t * 2.6)),
				dx = w * 0.5 + Math.sin(t * 0.9) * w * 0.12,
				dy = h * 0.56 - bounce * h * 0.2,
				ds = h / 9 / 45,
				face = Math.cos(t * 0.9) >= 0 ? 1 : -1;
			ctx.save();
			ctx.translate(dx, dy);
			ctx.scale(ds * face, ds * (1 - (1 - bounce) * 0.08));
			ctx.lineCap = 'round';
			ctx.strokeStyle = INK;
			ctx.lineWidth = 3;
			for (const lx of [-12, -4, 4, 12]) {
				ctx.beginPath();
				ctx.moveTo(lx, -10);
				ctx.lineTo(lx + 1.5, -1);
				ctx.lineTo(lx + 5, -1);
				ctx.stroke();
			}
			const body = () => {
				ctx.beginPath();
				ctx.moveTo(-16, -10);
				ctx.bezierCurveTo(-19, -26, -16, -44, 0, -45);
				ctx.bezierCurveTo(14, -45, 18, -32, 17, -20);
				ctx.lineTo(17, -10);
				ctx.closePath();
			};
			body();
			ctx.fillStyle = '#a8d84a';
			ctx.fill();
			ctx.save();
			body();
			ctx.clip();
			ctx.fillStyle = '#6f9e2c';
			ctx.fillRect(-20, -19, 40, 10);
			ctx.fillStyle = '#4a7a1a';
			for (let i = 0; i < 3; i++) ctx.fillRect(-20, -18 + i * 3.4, 40, 1.6);
			ctx.restore();
			body();
			ctx.lineWidth = 2.4;
			ctx.stroke();
			ctx.fillStyle = '#a8d84a';
			ctx.beginPath();
			ctx.moveTo(10, -37);
			ctx.lineTo(24, -36);
			ctx.lineTo(24, -28);
			ctx.lineTo(10, -27);
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = '#d9f09a';
			ctx.beginPath();
			ctx.ellipse(25, -32, 3, 5.5, 0, 0, TAU);
			ctx.fill();
			ctx.stroke();
			ctx.fillStyle = INK;
			for (const ex of [3, 9]) {
				ctx.beginPath();
				ctx.ellipse(ex, -36, 1.8, 2.6, 0, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'vlak',
		title: 'VLAK',
		group: 'puzzle',
		category: 'logic',
		tagline: 'Posbírej vše a vjeď do brány!',
		description:
			'Česká klasika Vlak Miroslava Němečka z roku 1993 se všemi 50 původními scénami a původní grafikou: mašinka jezdí sama a ty jí určuješ, kam zatočí. Posbírej všechny krystaly, koruny, stromy, kravičky, slony i letadla, každý předmět přidá vagón, a vjeď otevřenou bránou ven. Nenaraz do zdi ani do vlastních vagonů! Po každé scéně heslo jako kdysi, po 50 scénách pokračují nové, denní výzva a žebříčky.',
		genres: ['Logika', 'Retro', 'Plánování'],
		features: ['50 původních scén', 'Původní grafika', 'Denní výzva', 'Žebříčky časů'],
		en: {
			tagline: 'Collect it all and leave through the gate!',
			description:
				'The Czech classic Vlak by Miroslav Němeček from 1993 with all 50 original scenes and the original graphics: the engine rolls on its own and you decide where it turns. Collect every crystal, crown, tree, cow, elephant and plane, each item adds a wagon, then drive out through the open gate. Do not crash into a wall or your own wagons! A password after every scene as in the old days, new scenes after the first 50, a daily puzzle and leaderboards.',
			genres: ['Logic', 'Retro', 'Planning'],
			features: ['50 original scenes', 'Original graphics', 'Daily puzzle', 'Time leaderboards'],
		},
		statLabels: labels,
		path: '/games/vlak/index.html',
		colors: ['#7cc768', '#e5463b', '#5fe3ff'],
		statsKey: 'gamecenter.stats.vlak',
		cover(ctx, w, h, t) {
			// scene 20 of the original game in its own pixel graphics (rendered from the game's
			// sprites, 1280×768); the gate glows
			ctx.fillStyle = '#000';
			ctx.fillRect(0, 0, w, h);
			const img = vlakCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1280, h / 768),
				bx = Math.min(0, Math.max(w - 1280 * s, w / 2 - 560 * s)),
				by = Math.min(0, Math.max(h - 768 * s, h / 2 - 384 * s));
			ctx.imageSmoothingEnabled = false;
			ctx.drawImage(img, bx, by, 1280 * s, 768 * s);
			ctx.imageSmoothingEnabled = true;
			const p = (Math.sin(t * 4) + 1) / 2;
			ctx.strokeStyle = `rgba(255,255,85,${0.35 + p * 0.5})`;
			ctx.lineWidth = Math.max(1.5, 3 * s);
			ctx.beginPath();
			ctx.arc(bx + 1120 * s, by + 544 * s, (34 + p * 14) * s, 0, TAU);
			ctx.stroke();
		},
	},
	{
		id: 'bombardak',
		online: 'race',
		title: 'BOMBARĎÁK',
		group: 'puzzle',
		category: 'arcade',
		tagline: 'Polož bombu a uteč za roh!',
		description:
			'Na motivy Bombermana: v aréně plné beden pokládáš bomby, plameny boří bedny a pod nimi čekají vylepšení, delší plamen, víc bomb a rychlost. Ve Výpravě zneškodníš příšery a najdeš skrytý východ, v Souboji se utkáš se třemi počítačovými bombarďáky, kteří umí utíkat i útočit. Šest světů, 120 úrovní Cesty, denní výprava a arkáda na skóre.',
		genres: ['Arkáda', 'Akce', 'Souboj'],
		features: ['Souboj proti počítači', '6 světů', 'Denní výprava', 'Arkáda na skóre'],
		en: {
			tagline: 'Drop a bomb and run around the corner!',
			description:
				'In the spirit of Bomberman: drop bombs in an arena full of crates, blast them open and grab the power-ups underneath, a longer blast, more bombs and speed. In Quest defeat the monsters and find the hidden exit; in Battle take on three computer bombers that know how to dodge and attack. Six worlds, 120 Path levels, a daily quest and an arcade for score.',
			genres: ['Arcade', 'Action', 'Battle'],
			features: ['Battle against the computer', '6 worlds', 'Daily quest', 'Arcade for score'],
		},
		statLabels: doneLabels,
		path: '/games/bombardak/index.html',
		colors: ['#ffb22e', '#3d7bff', '#ff4d5e'],
		statsKey: 'gamecenter.stats.bombardak',
		cover(ctx, w, h, t) {
			// the game's own arena (rendered from its art.js); the blast pulses and the fuse sparks
			ctx.fillStyle = '#5fae4a';
			ctx.fillRect(0, 0, w, h);
			const img = bombardakCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 960, h / 960),
				bx = Math.min(0, Math.max(w - 960 * s, w / 2 - 520 * s)),
				by = Math.min(0, Math.max(h - 960 * s, h / 2 - 520 * s));
			ctx.drawImage(img, bx, by, 960 * s, 960 * s);
			const p = (Math.sin(t * 5) + 1) / 2,
				cx = bx + 540 * s,
				cy = by + 540 * s,
				glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, (150 + p * 60) * s);
			glow.addColorStop(0, `rgba(255,240,160,${0.35 + p * 0.3})`);
			glow.addColorStop(1, 'rgba(255,140,40,0)');
			ctx.fillStyle = glow;
			ctx.fillRect(cx - 220 * s, cy - 220 * s, 440 * s, 440 * s);
			// spark on the fuse of the lit bomb
			const fx = bx + 325 * s,
				fy = by + 248 * s;
			for (let i = 0; i < 4; i++) {
				const a = t * 9 + i * 1.7;
				ctx.fillStyle = i % 2 ? '#ff8a2a' : '#fff6b0';
				ctx.beginPath();
				ctx.arc(fx + Math.cos(a) * 9 * s, fy + Math.sin(a) * 9 * s, (4 + (i % 2) * 2) * s, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'dama',
		online: 'turn',
		title: 'DÁMA',
		group: 'puzzle',
		category: 'board',
		tagline: 'Skákat se musí!',
		description:
			'Česká dáma na desce 8×8: kameny táhnou šikmo dopředu, skákání je povinné a pokračuje, dokud to jde, a dáma létá přes celou úhlopříčku. Hraj proti počítači ve třech silách, ve dvou na jednom zařízení nebo online s kamarádem přes kód nebo odkaz. Denní partie a 120 úrovní Cesty.',
		genres: ['Desková', 'Česká klasika', 'Dáma'],
		features: ['Online ve dvou', 'Soupeř ve 3 silách', 'Hra ve dvou', 'Nápověda tahu'],
		en: {
			tagline: 'Capturing is compulsory!',
			description:
				'Czech draughts on an 8×8 board: men move diagonally forward, capturing is compulsory and continues while possible, and a king flies across the whole diagonal. Play the computer at three strengths, two players on one device or a friend online via a code or link. A daily game and 120 Path levels.',
			genres: ['Board', 'Czech classic', 'Draughts'],
			features: ['Two-player online', 'Opponent at 3 strengths', 'Two players', 'Move hints'],
		},
		statLabels: winLabels,
		path: '/games/dama/index.html',
		colors: ['#9a242a', '#f7eedd', '#f2c230'],
		statsKey: 'gamecenter.stats.dama',
		cover(ctx, w, h, t) {
			// the board in perspective, rendered from the game's pieces (1200×800); the kings glow
			ctx.fillStyle = '#1a1226';
			ctx.fillRect(0, 0, w, h);
			const img = damaCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1200, h / 800),
				bx = (w - 1200 * s) / 2,
				by = Math.min(0, Math.max(h - 800 * s, h / 2 - 400 * s));
			ctx.drawImage(img, bx, by, 1200 * s, 800 * s);
			const p = (Math.sin(t * 3) + 1) / 2;
			ctx.fillStyle = `rgba(242,194,48,${0.12 + p * 0.18})`;
			for (const [x, y] of [
				[370, 285],
				[340, 635],
			] as const) {
				ctx.beginPath();
				ctx.ellipse(bx + x * s, by + y * s, 52 * s, 34 * s, 0, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'lode',
		online: 'turn',
		record: { board: 'online:wins', label: ['Online výhry', 'Online wins'] },
		title: 'LODĚ',
		group: 'puzzle',
		category: 'board',
		tagline: 'Zásah, potopena!',
		description:
			'Námořní bitva na moři 10×10: přetáhni z přístavu letadlovou loď, bitevní loď, dva křižníky a torpédoborec, nebo je rozmísti náhodně, pak se se soupeřem střídej v ranách. Kdo dřív potopí celou nepřátelskou flotilu, vyhrává. Hraj proti kadetovi, kapitánovi nebo admirálovi, nebo online s kamarádem, kde tvoje rozmístění zůstane skryté. Skóre ukazuje, nad kým jsi vyhrál a kdo nad tebou.',
		genres: ['Desková', 'Strategie', 'Námořní bitva'],
		features: [
			'Online ve dvou',
			'Soupeř ve 3 silách',
			'Rozmístění přetažením',
			'Skóre: kdo koho porazil',
		],
		en: {
			tagline: 'Hit, sunk!',
			description:
				'Naval battle on a 10×10 sea: drag a carrier, a battleship, two cruisers and a destroyer out of the harbour, or place them at random, then take turns firing with your opponent. The first to sink the whole enemy fleet wins. Play a cadet, a captain or an admiral, or a friend online with your layout kept secret. The score shows whom you beat and who beat you.',
			genres: ['Board', 'Strategy', 'Battleship'],
			features: [
				'Two-player online',
				'Opponent at 3 strengths',
				'Drag-and-drop placement',
				'Score: who beat whom',
			],
		},
		statLabels: versusLabels,
		path: '/games/lode/index.html',
		colors: ['#0b3150', '#e4572e', '#e9b44c'],
		statsKey: 'gamecenter.stats.lode',
		cover(ctx, w, h, t) {
			// a battle in progress, a screenshot of the game (1200×800); a new shot splashes now and then
			ctx.fillStyle = '#06182a';
			ctx.fillRect(0, 0, w, h);
			const img = lodeCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1200, h / 800),
				bx = (w - 1200 * s) / 2,
				by = Math.min(0, Math.max(h - 800 * s, h / 2 - 400 * s));
			ctx.drawImage(img, bx, by, 1200 * s, 800 * s);
			const k = (t * 0.7) % 1;
			ctx.strokeStyle = `rgba(255,170,60,${1 - k})`;
			ctx.lineWidth = Math.max(1.5, 4 * s);
			ctx.beginPath();
			ctx.ellipse(bx + 362 * s, by + 374 * s, (8 + k * 34) * s, (8 + k * 34) * s, 0, 0, TAU);
			ctx.stroke();
		},
	},
	{
		id: 'clovece',
		online: 'turn',
		title: 'ČLOVĚČE, NEZLOB SE',
		group: 'puzzle',
		category: 'board',
		tagline: 'Šestka nasazuje, soupeř letí domů!',
		description:
			'Klasická desková hra pro dva až čtyři: hoď kostkou, nasaď figurky šestkou, vyhazuj soupeře a dostaň všechny čtyři figurky do domečku jako první. Hraj proti jednomu nebo třem počítačovým hráčům, denní partii se stejnými hody pro všechny, nebo online s kamarádem.',
		genres: ['Desková', 'Česká klasika', 'Kostky'],
		features: ['Online ve dvou', 'Až 4 hráči', 'Denní partie', 'Poctivá kostka'],
		en: {
			tagline: 'A six brings you out, rivals go home!',
			description:
				'The classic board game for two to four (Mensch ärgere dich nicht): roll the die, bring pieces out with a six, knock opponents back and be the first to get all four pieces home. Play one or three computer players, a daily game with the same rolls for everyone, or a friend online.',
			genres: ['Board', 'Classic', 'Dice'],
			features: ['Two-player online', 'Up to 4 players', 'Daily game', 'A fair die'],
		},
		statLabels: winLabels,
		path: '/games/clovece/index.html',
		colors: ['#e23b3b', '#2f6fe0', '#f2c230'],
		statsKey: 'gamecenter.stats.clovece',
		cover(ctx, w, h, t) {
			// the game's own board (1200×800); a die tumbles in the corner
			ctx.fillStyle = '#21183a';
			ctx.fillRect(0, 0, w, h);
			const img = cloveceCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1200, h / 800),
				bx = (w - 1200 * s) / 2,
				by = Math.min(0, Math.max(h - 800 * s, h / 2 - 400 * s));
			ctx.drawImage(img, bx, by, 1200 * s, 800 * s);
			const z = Math.max(18, Math.min(w, h) * 0.16),
				x = w - z * 1.2,
				y = h - z * 1.25;
			ctx.save();
			ctx.translate(x, y);
			ctx.rotate(Math.sin(t * 2) * 0.25);
			ctx.fillStyle = '#fff';
			ctx.beginPath();
			ctx.roundRect(-z / 2, -z / 2, z, z, z * 0.2);
			ctx.fill();
			ctx.fillStyle = '#222';
			const face = 1 + (Math.floor(t * 1.5) % 6),
				pips: Record<number, number[][]> = {
					1: [[0, 0]],
					2: [
						[-1, -1],
						[1, 1],
					],
					3: [
						[-1, -1],
						[0, 0],
						[1, 1],
					],
					4: [
						[-1, -1],
						[1, -1],
						[-1, 1],
						[1, 1],
					],
					5: [
						[-1, -1],
						[1, -1],
						[0, 0],
						[-1, 1],
						[1, 1],
					],
					6: [
						[-1, -1],
						[1, -1],
						[-1, 0],
						[1, 0],
						[-1, 1],
						[1, 1],
					],
				};
			for (const [px, py] of pips[face] ?? []) {
				ctx.beginPath();
				ctx.arc((px ?? 0) * z * 0.26, (py ?? 0) * z * 0.26, z * 0.09, 0, TAU);
				ctx.fill();
			}
			ctx.restore();
		},
	},
	{
		id: 'osadnici',
		online: 'turn',
		title: 'OSADNÍCI',
		group: 'puzzle',
		category: 'board',
		tagline: 'Dřevo, cihly, obilí… a deset bodů!',
		description:
			'Budovatelská desková hra na ostrově ze šestiúhelníků: sbírej suroviny podle hodů kostkami, stav cesty, osady a města, kupuj akční karty, posílej zloděje na soupeře a směňuj v přístavech. Hraj proti jednomu nebo třem počítačovým hráčům, denní ostrov stejný pro všechny, nebo online s kamarádem.',
		genres: ['Desková', 'Strategie', 'Budování'],
		features: ['Online ve dvou', 'Až 4 hráči', 'Denní ostrov', 'Akční karty'],
		en: {
			tagline: 'Wood, brick, grain… and ten points!',
			description:
				'A building board game on an island of hexes: gather resources as the dice fall, build roads, settlements and cities, buy development cards, set the robber on your rivals and trade at the harbours. Play one or three computer players, a daily island that is the same for everyone, or a friend online.',
			genres: ['Board', 'Strategy', 'Building'],
			features: ['Two-player online', 'Up to 4 players', 'Daily island', 'Development cards'],
		},
		statLabels: winLabels,
		path: '/games/osadnici/index.html',
		colors: ['#3f8f45', '#ecc94f', '#c9703f'],
		statsKey: 'gamecenter.stats.osadnici',
		cover(ctx, w, h, t) {
			// the game's own island (1200×800), slowly drifting
			ctx.fillStyle = '#16466f';
			ctx.fillRect(0, 0, w, h);
			const img = osadniciCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1200, h / 800) * (1.04 + Math.sin(t * 0.5) * 0.02),
				bx = (w - 1200 * s) / 2,
				by = (h - 800 * s) / 2;
			ctx.drawImage(img, bx, by, 1200 * s, 800 * s);
		},
	},
	{
		id: 'vesnicka',
		title: 'VESNIČKA',
		group: 'puzzle',
		category: 'relax',
		tagline: 'Vesnice, která roste, i když spíš.',
		description:
			'Idle budovatelská hra z české pohádkové vesnice. Klepej, stav řemesla od políčka po orloj a vydělávej groše i ve chvílích, kdy zrovna nehraješ. S každým mistrovstvím se výnos zdvojnásobí a nákup přinese dvakrát víc kusů, elán otočí přesýpací hodiny a padající hvězdy plní přání. V cechu vyučí tovaryši učně, mistři tovaryše a tak dál až po krále: generátor generuje generátor a učni zvedají výnos celé vsi. Střídají se roční období, ve vsi se zjevují bludičky, vodník, čert i Krakonoš a s vydělaným jměním předáš vesnici dalšímu pokolení. Pověsti o ní pak zrychlí všechno další.',
		genres: ['Idle', 'Budování', 'Relax'],
		features: [
			'14 řemesel s dvojčaty',
			'Cech s 8 stupni',
			'Elán a padající hvězdy',
			'Rodokmen a pomocníci',
			'Žebříčky v 10 kategoriích',
		],
		en: {
			tagline: 'A village that grows while you sleep.',
			description:
				'An idle building game set in a Czech fairy-tale village. Tap, build trades from a field to an astronomical clock and keep earning groschen even while you are away. Every mastery doubles the output and makes each purchase bring twice as many, spirit turns the hourglass and shooting stars grant wishes. In the guild journeymen train apprentices, masters train journeymen and so on up to the king: generators make generators, and the apprentices lift the whole village’s income. The seasons change, will-o’-wisps, a water goblin, a devil and the mountain spirit Krakonoš drop by, and once you have made a fortune you pass the village on to the next generation. Its legends then speed everything up.',
			genres: ['Idle', 'Building', 'Relax'],
			features: [
				'14 trades with twins',
				'A guild of 8 ranks',
				'Spirit & shooting stars',
				'Family tree & helpers',
				'Leaderboards in 10 categories',
			],
		},
		statLabels: {
			legends: ['Pověsti', 'Legends'],
			generation: ['Pokolení', 'Generation'],
			buildings: ['Budovy', 'Buildings'],
			earned: ['Vyděláno celkem', 'Earned in total'],
			creatures: ['Chycené bytosti', 'Creatures caught'],
			apprentices: ['Učni', 'Apprentices'],
			achievements: ['Úspěchy', 'Achievements'],
		},
		record: { board: 'best:score', label: ['Nejvíc pověstí', 'Most legends'] },
		path: '/games/vesnicka/index.html',
		colors: ['#f2c14e', '#4f9a3a', '#c4553e'],
		statsKey: 'gamecenter.stats.vesnicka',
		cover(ctx, w, h, t) {
			// the game's own village (1200×800), slowly drifting along the road
			ctx.fillStyle = '#69b3e6';
			ctx.fillRect(0, 0, w, h);
			const img = vesnickaCover();
			if (!img || !img.complete || img.naturalWidth === 0) return;
			const s = Math.max(w / 1200, h / 800) * (1.06 + Math.sin(t * 0.4) * 0.02),
				bx = (w - 1200 * s) / 2 + Math.sin(t * 0.25) * w * 0.02,
				by = (h - 800 * s) / 2;
			ctx.drawImage(img, bx, by, 1200 * s, 800 * s);
		},
	},
	{
		id: 'postreh',
		online: 'live',
		title: 'POSTŘEH',
		group: 'puzzle',
		category: 'party',
		tagline: 'Kdo klepne první, bere bod.',
		description:
			'Postřehovka jen online pro 2 až 8 hráčů, dělaná na mobil. Každé kolo ukáže úkol (najdi tvar, najdi ten jiný, největší číslo, spočítej tečky) a mřížku dlaždic. Bod bere, kdo první klepne správně, o pořadí rozhoduje server. Kdo klepne vedle, má do konce kola stop.',
		genres: ['Jen online', 'Postřeh', '2–8 hráčů'],
		features: ['2–8 hráčů naráz', '12 rychlých kol', '4 druhy úkolů', 'Férové pořadí ze serveru'],
		en: {
			tagline: 'First correct tap scores.',
			description:
				'An online-only reflex game for 2 to 8 players, made for phones. Each round shows a task (find the shape, find the odd one, biggest number, count the dots) and a grid of tiles. The first correct tap scores; the server decides the order. A wrong tap locks you out until the round ends.',
			genres: ['Online only', 'Reflex', '2–8 players'],
			features: [
				'2–8 players at once',
				'12 quick rounds',
				'4 kinds of tasks',
				'Fair order from the server',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/postreh/index.html',
		colors: ['#ffc04d', '#ff5f7e', '#5d9bff'],
		statsKey: 'gamecenter.stats.postreh',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ffc04d', '#ff5f7e', '#5d9bff'], 41);
			const n = 4;
			const s = Math.min((w * 0.62) / n, (h * 0.66) / n);
			const x0 = w / 2 - (s * n) / 2;
			const y0 = h * 0.1;
			const colors = ['#ff5f7e', '#ffc04d', '#3ddc97', '#5d9bff', '#c06bff'];
			// one tile lights up and gets tapped, again and again
			const hot = Math.floor(t * 0.8) % (n * n);
			const pulse = (t * 0.8) % 1;
			for (let i = 0; i < n * n; i++) {
				const x = x0 + (i % n) * s;
				const y = y0 + Math.floor(i / n) * s;
				const k = i === hot ? 1 - 0.12 * Math.sin(Math.min(1, pulse * 3) * Math.PI) : 1;
				const r = (s / 2 - 4) * k;
				ctx.fillStyle = i === hot ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.07)';
				ctx.beginPath();
				ctx.roundRect(x + s / 2 - r, y + s / 2 - r, r * 2, r * 2, r * 0.35);
				ctx.fill();
				ctx.fillStyle = colors[(i * 7 + 3) % colors.length] ?? '#fff';
				ctx.beginPath();
				if (i % 3 === 0) ctx.arc(x + s / 2, y + s / 2, r * 0.55, 0, TAU);
				else if (i % 3 === 1) {
					ctx.moveTo(x + s / 2, y + s / 2 - r * 0.6);
					ctx.lineTo(x + s / 2 + r * 0.6, y + s / 2 + r * 0.5);
					ctx.lineTo(x + s / 2 - r * 0.6, y + s / 2 + r * 0.5);
				} else ctx.rect(x + s / 2 - r * 0.5, y + s / 2 - r * 0.5, r, r);
				ctx.fill();
			}
		},
	},
	{
		id: 'kresli',
		online: 'live',
		title: 'KRESLI A HÁDEJ',
		group: 'puzzle',
		category: 'party',
		tagline: 'Jeden kreslí, ostatní hádají.',
		description:
			'Kreslicí hra jen online pro 2 až 8 hráčů, dělaná na mobil. Kreslíř si vybere jedno ze tří slov a kreslí ho prstem, ostatní píšou tipy. Kdo uhodne dřív, má víc bodů, a kreslíř dostane polovinu bodů každého, kdo uhodl. Při tipu o písmeno vedle hra napoví „skoro!“ a časem odkrývá písmena. Na konci galerie všech obrázků.',
		genres: ['Jen online', 'Kreslení', '2–8 hráčů'],
		features: [
			'2–8 hráčů naráz',
			'Téměř 400 českých slov',
			'3 obtížnosti slov',
			'Galerie obrázků na konci',
		],
		en: {
			tagline: 'One draws, the others guess.',
			description:
				'An online-only drawing game for 2 to 8 players, made for phones. The drawer picks one of three words and draws it with a finger while the others type guesses. Guess sooner to score more; the drawer gets half the points of everybody who guessed. A guess one letter off gets a “so close!”, letters are revealed as time runs out, and a gallery of all drawings ends the game.',
			genres: ['Online only', 'Drawing', '2–8 players'],
			features: [
				'2–8 players at once',
				'Almost 400 words',
				'3 word difficulties',
				'A gallery of drawings at the end',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/kresli/index.html',
		colors: ['#ff8a2b', '#3fa7f5', '#ff6fb5'],
		statsKey: 'gamecenter.stats.kresli',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ff8a2b', '#3fa7f5', '#ff6fb5'], 53);
			// a sheet of paper where a little house and a sun draw themselves, over and over
			const s = Math.min(w * 0.5, h * 0.72);
			const x0 = w / 2 - s / 2;
			const y0 = h * 0.12;
			ctx.save();
			ctx.translate(x0 + s / 2, y0 + s / 2);
			ctx.rotate(-0.04);
			ctx.fillStyle = '#fffaf0';
			ctx.beginPath();
			ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.07);
			ctx.fill();
			ctx.restore();
			const strokes: { c: string; w: number; p: number[] }[] = [
				{
					c: '#1f1d2b',
					w: 0.035,
					p: [0.2, 0.8, 0.2, 0.5, 0.42, 0.3, 0.64, 0.5, 0.64, 0.8, 0.2, 0.8],
				},
				{ c: '#e8434f', w: 0.035, p: [0.36, 0.8, 0.36, 0.62, 0.48, 0.62, 0.48, 0.8] },
				{ c: '#ff8a2b', w: 0.04, p: [0.8, 0.14, 0.88, 0.22, 0.8, 0.3, 0.72, 0.22, 0.8, 0.14] },
				{ c: '#3cb44b', w: 0.035, p: [0.08, 0.9, 0.35, 0.86, 0.65, 0.92, 0.92, 0.87] },
			];
			const cycle = (t * 0.22) % 1;
			let left = Math.min(1, cycle * 1.4) * strokes.length;
			ctx.lineCap = 'round';
			ctx.lineJoin = 'round';
			for (const st of strokes) {
				if (left <= 0) break;
				const part = Math.min(1, left);
				left -= 1;
				const n = st.p.length / 2 - 1;
				const upto = part * n;
				ctx.strokeStyle = st.c;
				ctx.lineWidth = st.w * s;
				ctx.beginPath();
				ctx.moveTo(x0 + (st.p[0] ?? 0) * s, y0 + (st.p[1] ?? 0) * s);
				for (let i = 1; i <= Math.ceil(upto); i++) {
					const f = Math.min(1, upto - (i - 1));
					const ax = st.p[i * 2 - 2] ?? 0;
					const ay = st.p[i * 2 - 1] ?? 0;
					const bx = st.p[i * 2] ?? 0;
					const by = st.p[i * 2 + 1] ?? 0;
					ctx.lineTo(x0 + (ax + (bx - ax) * f) * s, y0 + (ay + (by - ay) * f) * s);
				}
				ctx.stroke();
			}
			// guesses pop up beside the sheet
			const bubbles = ['?', 'dům!', '✓'];
			ctx.font = `700 ${Math.round(s * 0.1)}px Unbounded, sans-serif`;
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			bubbles.forEach((b, i) => {
				const a = Math.min(1, Math.max(0, (cycle - 0.25 - i * 0.18) * 6));
				if (a <= 0) return;
				const bx = i === 1 ? x0 - s * 0.12 : x0 + s * 1.1;
				const by = y0 + s * (0.25 + i * 0.28);
				ctx.globalAlpha = a;
				ctx.fillStyle = i === 2 ? '#3dd68c' : 'rgba(255,255,255,0.14)';
				ctx.beginPath();
				ctx.roundRect(bx - s * 0.16, by - s * 0.08, s * 0.32, s * 0.16, s * 0.08);
				ctx.fill();
				ctx.fillStyle = i === 2 ? '#07051a' : '#fff';
				ctx.fillText(b, bx, by + 1);
				ctx.globalAlpha = 1;
			});
		},
	},
	{
		id: 'soucty',
		online: 'live',
		title: 'SOUČTY',
		group: 'puzzle',
		category: 'party',
		tagline: 'Jedna plocha čísel pro všechny.',
		description:
			'Hlavolam jen online pro 2 až 8 hráčů na jedné společné ploše číslic. Tahem prstu spoj sousední čísla, která dají přesně cílový součet, a seber je dřív než ostatní. Delší cesty dávají víc bodů, nová čísla padají shora. 90 sekund.',
		genres: ['Jen online', 'Čísla', '2–8 hráčů'],
		features: ['Společná plocha pro všechny', 'Tah prstem', 'Cíl 10 nebo 15', '90sekundové hry'],
		en: {
			tagline: 'One board of digits for everyone.',
			description:
				'An online-only puzzle for 2 to 8 players on one shared board of digits. Swipe neighbouring digits that add up to exactly the target and grab them before the others do. Longer paths score more; new digits drop from the top. 90 seconds.',
			genres: ['Online only', 'Numbers', '2–8 players'],
			features: ['One board for everyone', 'Swipe to play', 'Target 10 or 15', '90-second games'],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/soucty/index.html',
		colors: ['#55f6ff', '#3ddc97', '#ff4fd8'],
		statsKey: 'gamecenter.stats.soucty',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#55f6ff', '#3ddc97', '#ff4fd8'], 43);
			const cols = 5;
			const rows = 4;
			const s = Math.min((w * 0.66) / cols, (h * 0.62) / rows);
			const x0 = w / 2 - (s * cols) / 2;
			const y0 = h * 0.12;
			const digits = [3, 7, 2, 5, 8, 1, 4, 6, 9, 2, 6, 4, 3, 5, 1, 8, 2, 7, 4, 6];
			// a path 3 + 7 (+ ...) lights up step by step
			const path = [0, 1, 6, 11];
			const lit = Math.floor((t * 1.2) % (path.length + 2));
			ctx.textAlign = 'center';
			ctx.textBaseline = 'middle';
			ctx.font = `700 ${Math.round(s * 0.45)}px Unbounded, sans-serif`;
			for (let i = 0; i < cols * rows; i++) {
				const x = x0 + (i % cols) * s;
				const y = y0 + Math.floor(i / cols) * s;
				const on = path.indexOf(i);
				const active = on >= 0 && on < lit;
				ctx.fillStyle = active ? '#55f6ff' : 'rgba(255,255,255,0.09)';
				ctx.beginPath();
				ctx.roundRect(x + 3, y + 3, s - 6, s - 6, s * 0.22);
				ctx.fill();
				ctx.fillStyle = active ? '#07051a' : '#fff';
				ctx.fillText(String(digits[i] ?? 0), x + s / 2, y + s / 2 + 1);
			}
		},
	},
	{
		id: 'paprsky',
		online: 'live',
		title: 'PAPRSKY',
		group: 'puzzle',
		category: 'party',
		tagline: 'Laser, zrcadla a tým, který se musí domluvit.',
		description:
			'Kooperativní hlavolam jen online pro 2 až 8 hráčů. Laser musí zasáhnout všechny krystaly, ale každé zrcadlo smí otočit jen hráč jeho barvy, takže se tým musí domluvit. Za 150 sekund vyřešte co nejvíc desek; každá jde vyřešit.',
		genres: ['Jen online', 'Spolupráce', '2–8 hráčů'],
		features: [
			'Kooperace pro 2–8',
			'Každý má svá zrcadla',
			'Vždy řešitelné desky',
			'Hlasování o přeskočení',
		],
		en: {
			tagline: 'Lasers, mirrors and a team that has to talk.',
			description:
				'An online-only co-op puzzle for 2 to 8 players. The laser must hit every crystal, but each mirror can only be turned by the player of its colour, so the team has to talk it through. Solve as many boards as you can in 150 seconds; every board can be solved.',
			genres: ['Online only', 'Co-op', '2–8 players'],
			features: [
				'Co-op for 2–8',
				'Everyone has their own mirrors',
				'Always solvable boards',
				'Vote to skip',
			],
		},
		statLabels: { ...liveLabels, online: ['Splněné hry', 'Games cleared'] },
		record: { board: 'online:wins', label: ['Splněné hry', 'Games cleared'] },
		path: '/games/paprsky/index.html',
		colors: ['#ff4f6d', '#fff27a', '#55f6ff'],
		statsKey: 'gamecenter.stats.paprsky',
		cover(ctx, w, h, t) {
			sky(ctx, w, h, t, ['#ff4f6d', '#fff27a', '#55f6ff'], 47);
			const s = Math.min(w, h) * 0.16;
			const cx = w / 2;
			const cy = h * 0.42;
			// beam: in from the left, down at the first mirror, right at the second
			const a = { x: cx - s * 1.5, y: cy - s };
			const b = { x: cx - s * 1.5, y: cy + s };
			const glow = 0.6 + 0.4 * Math.sin(t * 3);
			ctx.strokeStyle = `rgba(255,79,109,${glow.toFixed(2)})`;
			ctx.lineWidth = Math.max(2, s * 0.08);
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(0, a.y);
			ctx.lineTo(a.x, a.y);
			ctx.lineTo(b.x, b.y);
			ctx.lineTo(w, b.y);
			ctx.stroke();
			const mirror = (x: number, y: number, slash: boolean, c: string) => {
				ctx.strokeStyle = c;
				ctx.lineWidth = Math.max(3, s * 0.12);
				ctx.beginPath();
				ctx.moveTo(x - s * 0.35, y + (slash ? s * 0.35 : -s * 0.35));
				ctx.lineTo(x + s * 0.35, y + (slash ? -s * 0.35 : s * 0.35));
				ctx.stroke();
			};
			mirror(a.x, a.y, false, '#55f6ff');
			mirror(b.x, b.y, false, '#ff4fd8');
			for (const gx of [cx, cx + s * 1.4]) {
				ctx.fillStyle = '#fff27a';
				ctx.beginPath();
				ctx.moveTo(gx, b.y - s * 0.3);
				ctx.lineTo(gx + s * 0.25, b.y);
				ctx.lineTo(gx, b.y + s * 0.3);
				ctx.lineTo(gx - s * 0.25, b.y);
				ctx.fill();
			}
		},
	},
	{
		id: 'stopy',
		online: 'live',
		title: 'SVĚTELNÉ STOPY',
		group: 'puzzle',
		category: 'party',
		tagline: 'Uzavři soupeřům cestu.',
		description:
			'Akční hra jen online pro 2 až 6 hráčů. Tvoje světlo jede pořád vpřed a táhne za sebou stopu, držením levé nebo pravé půlky displeje zatáčíš. Kdo narazí do stopy nebo do zdi, vypadává, poslední ve hře bere kolo. Zápas do 3 vyhraných kol.',
		genres: ['Jen online', 'Akce', '2–6 hráčů'],
		features: [
			'2–6 hráčů naráz',
			'Ovládání jedním prstem',
			'Krátká napínavá kola',
			'Plynulé i na horším signálu',
		],
		en: {
			tagline: 'Cut the others off.',
			description:
				'An online-only action game for 2 to 6 players. Your light keeps moving and leaves a trail; hold the left or right half of the screen to turn. Hit a trail or a wall and you are out; the last one riding takes the round. First to 3 rounds wins.',
			genres: ['Online only', 'Action', '2–6 players'],
			features: [
				'2–6 players at once',
				'One-finger controls',
				'Short, tense rounds',
				'Smooth on a weaker signal',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/stopy/index.html',
		colors: ['#55f6ff', '#ff4fd8', '#ffd166'],
		statsKey: 'gamecenter.stats.stopy',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#05040f';
			ctx.fillRect(0, 0, w, h);
			const s = Math.min(w, h) / 12;
			ctx.strokeStyle = 'rgba(120,140,255,0.08)';
			ctx.lineWidth = 1;
			for (let x = 0; x < w; x += s) {
				ctx.beginPath();
				ctx.moveTo(x, 0);
				ctx.lineTo(x, h);
				ctx.stroke();
			}
			for (let y = 0; y < h; y += s) {
				ctx.beginPath();
				ctx.moveTo(0, y);
				ctx.lineTo(w, y);
				ctx.stroke();
			}
			// two trails grow along fixed routes, then start over
			const routes: [string, [number, number][]][] = [
				[
					'#55f6ff',
					[
						[0.08, 0.85],
						[0.45, 0.85],
						[0.45, 0.35],
						[0.8, 0.35],
						[0.8, 0.12],
					],
				],
				[
					'#ff4fd8',
					[
						[0.92, 0.6],
						[0.62, 0.6],
						[0.62, 0.92],
						[0.25, 0.92],
						[0.25, 0.2],
					],
				],
			];
			const k = (t * 0.25) % 1;
			for (const [color, pts] of routes) {
				let len = 0;
				for (let i = 1; i < pts.length; i++) {
					const a = pts[i - 1] ?? [0, 0];
					const b = pts[i] ?? [0, 0];
					len += Math.abs(b[0] - a[0]) * w + Math.abs(b[1] - a[1]) * h;
				}
				let left = len * k;
				ctx.strokeStyle = color;
				ctx.lineWidth = Math.max(2, s * 0.22);
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				ctx.beginPath();
				const first = pts[0] ?? [0, 0];
				ctx.moveTo(first[0] * w, first[1] * h);
				let hx = first[0] * w;
				let hy = first[1] * h;
				for (let i = 1; i < pts.length && left > 0; i++) {
					const a = pts[i - 1] ?? [0, 0];
					const b = pts[i] ?? [0, 0];
					const seg = Math.abs(b[0] - a[0]) * w + Math.abs(b[1] - a[1]) * h;
					const f = Math.min(1, left / seg);
					hx = (a[0] + (b[0] - a[0]) * f) * w;
					hy = (a[1] + (b[1] - a[1]) * f) * h;
					ctx.lineTo(hx, hy);
					left -= seg;
				}
				ctx.stroke();
				ctx.fillStyle = '#fff';
				ctx.beginPath();
				ctx.arc(hx, hy, s * 0.28, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'lano',
		online: 'live',
		title: 'DVA NA LANĚ',
		group: 'puzzle',
		category: 'party',
		tagline: 'Dva lezci na laně utíkají před lávou.',
		description:
			'Kooperativní akční hra jen online pro dva. Jste lezci svázaní lanem a skáčete prakem z chytu na chyt, zatímco zespodu stoupá láva. Lano vás podrží, když parťák mine, ale taky nedovolí skočit moc daleko. Domlouvejte se, lezte střídavě a dostaňte se spolu na vrchol.',
		genres: ['Jen online', 'Spolupráce', '2 hráči'],
		features: ['Hrajete spolu', 'Skoky prakem', 'Lano jako kyvadlo', 'Stoupající láva'],
		en: {
			tagline: 'Two climbers on a rope outrun the lava.',
			description:
				'A cooperative online-only action game for two. You are climbers tied with a rope, slingshotting from hold to hold while lava rises below. The rope catches you when your partner misses, but it also stops you jumping too far. Talk, take turns and reach the summit together.',
			genres: ['Online only', 'Co-op', '2 players'],
			features: ['Play together', 'Slingshot jumps', 'A rope that swings', 'Rising lava'],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/lano/index.html',
		colors: ['#ff5a2a', '#55f6ff', '#ff4fd8'],
		statsKey: 'gamecenter.stats.lano',
		cover(ctx, w, h, t) {
			const g = ctx.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, '#120c2e');
			g.addColorStop(1, '#2a0f24');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const holds: [number, number][] = [
				[0.3, 0.68],
				[0.62, 0.48],
				[0.4, 0.3],
				[0.7, 0.16],
			];
			ctx.fillStyle = '#6e64c8';
			for (const [x, y] of holds) {
				ctx.beginPath();
				ctx.ellipse(w * x, h * y, m * 0.05, m * 0.032, 0, 0, TAU);
				ctx.fill();
			}
			const swing = Math.sin(t * 1.6) * 0.08;
			const ax = w * 0.62;
			const ay = h * 0.44;
			const bx = w * (0.4 + swing);
			const by = h * (0.62 - Math.abs(swing) * 0.3);
			ctx.strokeStyle = '#e8e2ff';
			ctx.lineWidth = Math.max(1.5, m * 0.012);
			ctx.beginPath();
			ctx.moveTo(ax, ay);
			ctx.lineTo(bx, by);
			ctx.stroke();
			for (const [x, y, c] of [
				[ax, ay, '#ff4fd8'],
				[bx, by, '#55f6ff'],
			] as [number, number, string][]) {
				ctx.fillStyle = c;
				ctx.beginPath();
				ctx.arc(x, y, m * 0.055, 0, TAU);
				ctx.fill();
			}
			const ly = h * (0.86 - 0.03 * Math.sin(t));
			const lg = ctx.createLinearGradient(0, ly, 0, h);
			lg.addColorStop(0, '#ffb347');
			lg.addColorStop(0.3, '#ff5a2a');
			lg.addColorStop(1, '#7a1020');
			ctx.fillStyle = lg;
			ctx.beginPath();
			ctx.moveTo(0, h);
			for (let x = 0; x <= w; x += w / 12)
				ctx.lineTo(x, ly + Math.sin(x * 0.05 + t * 2) * m * 0.015);
			ctx.lineTo(w, h);
			ctx.closePath();
			ctx.fill();
		},
	},
	{
		id: 'panika',
		online: 'live',
		title: 'PANIKA NA LODI',
		group: 'puzzle',
		category: 'party',
		tagline: 'Křičte na sebe, ať loď doletí.',
		description:
			'Kooperativní hra jen online pro 2 až 4 hráče, nejlíp v jedné místnosti. Každý má na mobilu jiný ovládací panel vesmírné lodi s bláznivými názvy, ale úkoly mu chodí většinou pro panely ostatních. Křičte, přepínejte, otáčejte a při asteroidu držte všichni naráz PANIKU. 8 úrovní, každá rychlejší.',
		genres: ['Jen online', 'Spolupráce', '2–4 hráči'],
		features: [
			'Hrajete spolu',
			'Každý má jiný panel',
			'Asteroidy a červí díry',
			'8 úrovní, sdílené body',
		],
		en: {
			tagline: 'Shout at each other to get the ship home.',
			description:
				'A cooperative online-only game for 2 to 4 players, best in one room. Every phone shows a different spaceship control panel with crazy names, but the orders mostly belong to the others. Shout, flip, turn, and when an asteroid hits, everyone holds PANIC at once. 8 levels, each faster.',
			genres: ['Online only', 'Co-op', '2–4 players'],
			features: [
				'Play together',
				'A different panel each',
				'Asteroids and wormholes',
				'8 levels, shared score',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/panika/index.html',
		colors: ['#ff4f6d', '#ffd166', '#55f6ff'],
		statsKey: 'gamecenter.stats.panika',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#0b0820';
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const alarm = Math.sin(t * 4) > 0;
			ctx.fillStyle = alarm ? 'rgba(255,79,109,0.18)' : 'rgba(255,79,109,0.06)';
			ctx.fillRect(0, 0, w, h);
			const x0 = w / 2 - m * 0.38;
			const y0 = h / 2 - m * 0.3;
			ctx.fillStyle = '#140f3a';
			ctx.fillRect(x0, y0, m * 0.76, m * 0.6);
			// toggle
			ctx.fillStyle = Math.sin(t * 1.3) > 0 ? '#7dff9b' : '#2a2160';
			ctx.fillRect(x0 + m * 0.05, y0 + m * 0.06, m * 0.28, m * 0.12);
			// dial
			ctx.fillStyle = '#3b3190';
			ctx.beginPath();
			ctx.arc(x0 + m * 0.56, y0 + m * 0.13, m * 0.09, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = '#ff7a3d';
			ctx.lineWidth = Math.max(2, m * 0.02);
			ctx.beginPath();
			ctx.moveTo(x0 + m * 0.56, y0 + m * 0.13);
			ctx.lineTo(x0 + m * 0.56 + Math.cos(t) * m * 0.08, y0 + m * 0.13 + Math.sin(t) * m * 0.08);
			ctx.stroke();
			// slider
			for (let i = 0; i < 5; i++) {
				ctx.fillStyle = i === Math.floor((t * 1.5) % 5) ? '#ffd166' : '#2a2160';
				ctx.fillRect(x0 + m * (0.05 + i * 0.135), y0 + m * 0.28, m * 0.12, m * 0.1);
			}
			// panic button
			ctx.fillStyle = alarm ? '#ff6b7f' : '#d42a4a';
			ctx.fillRect(x0 + m * 0.05, y0 + m * 0.44, m * 0.66, m * 0.11);
		},
	},
	{
		id: 'kuchyne',
		online: 'live',
		title: 'BLÁZNIVÁ KUCHYNĚ',
		group: 'puzzle',
		category: 'party',
		tagline: 'Vařte spolu, každý na svém mobilu.',
		description:
			'Kooperativní hra jen online pro 2 až 4 hráče, dělaná na mobil. Vaříte v jedné kuchyni, ale každý má na displeji jinou její část: bedny se surovinami, prkénka, pánve, hrnec nebo výdejní okénko. Krájejte ťukáním, smažte, vařte a hotové věci si švihnutím prstem posílejte na mobil spoluhráče, než hosté odejdou hladoví. Tři směny s novými jídly, ve třetí si každých 40 s vyměníte místa.',
		genres: ['Jen online', 'Spolupráce', '2–4 hráči'],
		features: [
			'Hrajete spolu',
			'Každý má jinou část kuchyně',
			'Jídlo si posíláte švihem',
			'3 směny, 7 jídel',
		],
		en: {
			tagline: 'Cook together, each on your own phone.',
			description:
				"A cooperative online-only game for 2 to 4 players, made for phones. You cook in one kitchen, but every screen shows a different part of it: ingredient crates, boards, pans, the pot or the pass window. Tap to chop, fry, boil and flick finished food to a teammate's phone before the guests leave hungry. Three shifts with new dishes; in the third you swap places every 40 s.",
			genres: ['Online only', 'Co-op', '2–4 players'],
			features: [
				'Play together',
				'A different part of the kitchen each',
				'Flick food to each other',
				'3 shifts, 7 dishes',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/kuchyne/index.html',
		colors: ['#ffd166', '#ff9f43', '#7dff9b'],
		statsKey: 'gamecenter.stats.kuchyne',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#100a24';
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const pw = m * 0.34;
			const ph = m * 0.6;
			const y0 = h / 2 - ph / 2;
			const lx = w / 2 - pw * 1.25;
			const rx = w / 2 + pw * 0.25;
			const phones: [number, string][] = [
				[lx, '#55f6ff'],
				[rx, '#ff4fd8'],
			];
			for (const [x, color] of phones) {
				ctx.fillStyle = '#1d1438';
				ctx.fillRect(x, y0, pw, ph);
				ctx.strokeStyle = color;
				ctx.lineWidth = Math.max(2, m * 0.012);
				ctx.strokeRect(x, y0, pw, ph);
			}
			// a pan on the left phone, a plate on the right one
			ctx.fillStyle = '#15131f';
			ctx.beginPath();
			ctx.arc(lx + pw / 2, y0 + ph * 0.3, pw * 0.3, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#f2f0ff';
			ctx.beginPath();
			ctx.ellipse(rx + pw / 2, y0 + ph * 0.7, pw * 0.36, pw * 0.2, 0, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#e09a47';
			ctx.beginPath();
			ctx.ellipse(rx + pw / 2, y0 + ph * 0.68, pw * 0.22, pw * 0.1, 0, Math.PI, 0);
			ctx.fill();
			// the patty flies from the pan to the plate and back again
			const k = (t * 0.45) % 1;
			const sx = lx + pw / 2;
			const sy = y0 + ph * 0.3;
			const ex = rx + pw / 2;
			const ey = y0 + ph * 0.66;
			const x = sx + (ex - sx) * k;
			const y = sy + (ey - sy) * k - Math.sin(k * Math.PI) * ph * 0.45;
			ctx.fillStyle = '#6b3a1e';
			ctx.beginPath();
			ctx.ellipse(x, y, pw * 0.2, pw * 0.08, k * 6, 0, TAU);
			ctx.fill();
			ctx.fillStyle = '#ffd166';
			for (let i = 1; i < 6; i++) {
				const q = k - i * 0.04;
				if (q < 0) break;
				ctx.globalAlpha = 0.5 - i * 0.08;
				ctx.beginPath();
				ctx.arc(
					sx + (ex - sx) * q,
					sy + (ey - sy) * q - Math.sin(q * Math.PI) * ph * 0.45,
					m * 0.012,
					0,
					TAU,
				);
				ctx.fill();
			}
			ctx.globalAlpha = 1;
		},
	},
	{
		id: 'jadro',
		online: 'live',
		title: 'OBRANA JÁDRA',
		group: 'puzzle',
		category: 'party',
		tagline: 'Spolu ubraňte jádro před 10 vlnami.',
		description:
			'Kooperativní akční hra jen online pro 2 až 4 hráče. Každý točí štítem kolem společného jádra: bílé střely chytí kdokoli, barevné jen štít té barvy a bombu jen dva štíty naráz. Od 6. vlny se barvy prohodí, takže se musíte domlouvat. Přežijte 10 vln.',
		genres: ['Jen online', 'Spolupráce', '2–4 hráči'],
		features: [
			'Hrajete spolu',
			'Štít pod prstem',
			'Barevné střely a bomby',
			'10 vln, sdílené body',
		],
		en: {
			tagline: 'Defend the core together for 10 waves.',
			description:
				'A cooperative online-only action game for 2 to 4 players. Everyone spins a shield around a shared core: white shots can be caught by anyone, coloured ones only by the shield of that colour, and bombs need two shields at once. From wave 6 the colours swap, so talk to each other. Survive 10 waves.',
			genres: ['Online only', 'Co-op', '2–4 players'],
			features: [
				'Play together',
				'Shield under your finger',
				'Coloured shots and bombs',
				'10 waves, shared score',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/jadro/index.html',
		colors: ['#ffd166', '#55f6ff', '#ff4fd8'],
		statsKey: 'gamecenter.stats.jadro',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#0b0820';
			ctx.fillRect(0, 0, w, h);
			const cx = w / 2;
			const cy = h / 2;
			const m = Math.min(w, h);
			const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, m * 0.16);
			g.addColorStop(0, '#fff2c4');
			g.addColorStop(0.45, '#ffd166');
			g.addColorStop(1, 'rgba(255,209,102,0)');
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(cx, cy, m * 0.16, 0, TAU);
			ctx.fill();
			const R = m * 0.27;
			ctx.lineCap = 'round';
			ctx.lineWidth = Math.max(3, m * 0.035);
			const shields: [string, number][] = [
				['#55f6ff', t * 0.9],
				['#ff4fd8', -t * 0.7 + 2.5],
			];
			for (const [c, a] of shields) {
				ctx.strokeStyle = c;
				ctx.beginPath();
				ctx.arc(cx, cy, R, a - 0.5, a + 0.5);
				ctx.stroke();
			}
			for (let i = 0; i < 6; i++) {
				const a = i * 1.7 + 0.3;
				const r = m * (0.48 - ((t * 0.25 + i / 6) % 1) * 0.2);
				ctx.fillStyle = i % 3 === 0 ? '#55f6ff' : i % 3 === 1 ? '#ff4fd8' : '#fff';
				ctx.beginPath();
				ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, m * 0.018, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'souboj',
		online: 'live',
		title: 'TANKOVÝ SOUBOJ',
		group: 'puzzle',
		category: 'party',
		tagline: 'Tanky v bludišti, střely se odrážejí.',
		description:
			'Akční hra jen online pro 2 až 4 hráče. Malé tanky v bludišti viděném shora: levý palec řídí, pravý míří a střílí. Střely se odrážejí od zdí a můžou se vrátit i na tebe. Poslední tank v kole bere bod, každé kolo je nové bludiště, hraje se do 5 bodů.',
		genres: ['Jen online', 'Akce', '2–4 hráči'],
		features: [
			'2–4 hráči naráz',
			'Dva palce: jízda a míření',
			'Odrážející se střely',
			'Nové bludiště každé kolo',
		],
		en: {
			tagline: 'Tanks in a maze, bouncing shots.',
			description:
				'An online-only action game for 2 to 4 players. Small tanks in a maze seen from above: the left thumb drives, the right one aims and fires. Shots bounce off the walls and can come back at you. The last tank in a round scores, every round has a new maze, first to 5 points.',
			genres: ['Online only', 'Action', '2–4 players'],
			features: [
				'2–4 players at once',
				'Two thumbs: drive and aim',
				'Bouncing shots',
				'A new maze every round',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/souboj/index.html',
		colors: ['#55f6ff', '#ff4fd8', '#ffd166'],
		statsKey: 'gamecenter.stats.souboj',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#0e0b2a';
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const s = m / 6;
			const ox = (w - s * 6) / 2;
			const oy = (h - s * 6) / 2;
			ctx.strokeStyle = '#55f6ff';
			ctx.lineWidth = Math.max(2, s * 0.14);
			ctx.lineCap = 'square';
			const walls: [number, number, number, number][] = [
				[0, 0, 6, 0],
				[6, 0, 6, 6],
				[6, 6, 0, 6],
				[0, 6, 0, 0],
				[2, 0, 2, 2],
				[0, 4, 3, 4],
				[4, 2, 4, 5],
				[4, 2, 6, 2],
			];
			ctx.beginPath();
			for (const [a, b, c, d] of walls) {
				ctx.moveTo(ox + a * s, oy + b * s);
				ctx.lineTo(ox + c * s, oy + d * s);
			}
			ctx.stroke();
			const tank = (x: number, y: number, a: number, c: string) => {
				ctx.save();
				ctx.translate(x, y);
				ctx.rotate(a);
				ctx.fillStyle = c;
				ctx.fillRect(-s * 0.32, -s * 0.26, s * 0.64, s * 0.52);
				ctx.fillStyle = '#fff';
				ctx.fillRect(0, -s * 0.07, s * 0.5, s * 0.14);
				ctx.restore();
			};
			tank(ox + s * 1, oy + s * 1, 0.6 + Math.sin(t) * 0.3, '#ff4fd8');
			tank(ox + s * 5, oy + s * 5, Math.PI + 0.5 + Math.sin(t * 1.2) * 0.3, '#ffd166');
			// a bouncing shot
			const k = (t * 0.35) % 1;
			const bx = k < 0.5 ? 1.4 + k * 2 * 2.2 : 3.6 - (k - 0.5) * 2 * 1.6;
			const by = k < 0.5 ? 1.3 + k * 2 * 1.2 : 2.5 + (k - 0.5) * 2 * 2.2;
			ctx.fillStyle = '#fff';
			ctx.beginPath();
			ctx.arc(ox + bx * s, oy + by * s, s * 0.08, 0, TAU);
			ctx.fill();
		},
	},
	{
		id: 'barvy',
		online: 'live',
		title: 'BAREVNÁ BITVA',
		group: 'puzzle',
		category: 'party',
		tagline: 'Kudy jedeš, tudy maluješ.',
		description:
			'Akční hra jen online pro 2 až 6 hráčů. Každý je kulička se svou barvou a palcem ji řídí po hřišti, kudy jede, tudy maluje, i přes barvu ostatních. Bomby, turbo a široký štětec zamíchají pořadím. Po 90 sekundách vyhrává největší zabarvená plocha.',
		genres: ['Jen online', 'Akce', '2–6 hráčů'],
		features: ['2–6 hráčů naráz', 'Páčka pod palcem', 'Bomby, turbo a štětec', 'Kolo za 90 sekund'],
		en: {
			tagline: 'Wherever you roll, you paint.',
			description:
				'An online-only action game for 2 to 6 players. Everyone is a ball with their own colour, steered with a thumb; wherever it rolls it paints, even over the others. Bombs, turbo and a wide brush shake up the order. After 90 seconds the biggest painted area wins.',
			genres: ['Online only', 'Action', '2–6 players'],
			features: [
				'2–6 players at once',
				'Thumb stick',
				'Bombs, turbo and brush',
				'90-second rounds',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/barvy/index.html',
		colors: ['#ff4fd8', '#55f6ff', '#ffd166'],
		statsKey: 'gamecenter.stats.barvy',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#0d0a22';
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const blobs: [string, number, number, number][] = [
				['#55f6ff', 0.3, 0.35, 0],
				['#ff4fd8', 0.68, 0.62, 2],
				['#ffd166', 0.72, 0.28, 4],
			];
			for (const [c, bx, by, ph] of blobs) {
				const r = m * (0.2 + 0.03 * Math.sin(t * 1.3 + ph));
				ctx.fillStyle = c;
				ctx.globalAlpha = 0.8;
				ctx.beginPath();
				for (let i = 0; i <= 24; i++) {
					const a = (i / 24) * TAU;
					const rr = r * (1 + 0.12 * Math.sin(a * 5 + t + ph));
					const x = w * bx + Math.cos(a) * rr;
					const y = h * by + Math.sin(a) * rr;
					if (i) ctx.lineTo(x, y);
					else ctx.moveTo(x, y);
				}
				ctx.fill();
				ctx.globalAlpha = 1;
				const px = w * bx + Math.cos(t * 1.5 + ph) * r * 0.9;
				const py = h * by + Math.sin(t * 1.5 + ph) * r * 0.9;
				ctx.fillStyle = '#fff';
				ctx.beginPath();
				ctx.arc(px, py, m * 0.045, 0, TAU);
				ctx.fill();
				ctx.fillStyle = c;
				ctx.beginPath();
				ctx.arc(px, py, m * 0.032, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'hokej',
		online: 'live',
		title: 'VZDUŠNÝ HOKEJ',
		group: 'puzzle',
		category: 'party',
		tagline: 'Souboj dvou mobilů o 7 gólů.',
		description:
			'Akční hra jen online pro dva. Každý vidí svou branku dole a prstem táhne pálku po své polovině stolu. Puk se odráží od mantinelů a s každým odpalem zrychluje, hvězda na středu dá na chvíli větší pálku. Kdo první dá 7 gólů, vyhrává.',
		genres: ['Jen online', 'Akce', '2 hráči'],
		features: ['Souboj dvou mobilů', 'Pálka za prstem', 'Puk, který zrychluje', 'Do 7 gólů'],
		en: {
			tagline: 'A duel of two phones, first to 7.',
			description:
				'An online-only action game for two. Each player sees their own goal at the bottom and drags a paddle around their half of the table. The puck bounces off the boards and speeds up with every hit, and a star at the centre gives a bigger paddle for a while. First to 7 goals wins.',
			genres: ['Online only', 'Action', '2 players'],
			features: [
				'Two phones face off',
				'Paddle follows your finger',
				'Puck that speeds up',
				'First to 7 goals',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/hokej/index.html',
		colors: ['#55f6ff', '#ff4fd8', '#f4f6ff'],
		statsKey: 'gamecenter.stats.hokej',
		cover(ctx, w, h, t) {
			const bg = ctx.createLinearGradient(0, 0, 0, h);
			bg.addColorStop(0, '#0b1030');
			bg.addColorStop(0.5, '#121a48');
			bg.addColorStop(1, '#0b1030');
			ctx.fillStyle = bg;
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			ctx.strokeStyle = 'rgba(255,255,255,0.18)';
			ctx.lineWidth = Math.max(1, m * 0.01);
			ctx.beginPath();
			ctx.moveTo(0, h / 2);
			ctx.lineTo(w, h / 2);
			ctx.stroke();
			ctx.beginPath();
			ctx.arc(w / 2, h / 2, m * 0.16, 0, TAU);
			ctx.stroke();
			ctx.lineWidth = Math.max(3, m * 0.03);
			for (const [y, c] of [
				[h, '#55f6ff'],
				[0, '#ff4fd8'],
			] as [number, string][]) {
				ctx.strokeStyle = c;
				ctx.beginPath();
				ctx.moveTo(w / 2 - m * 0.2, y);
				ctx.lineTo(w / 2 + m * 0.2, y);
				ctx.stroke();
			}
			// the puck flies between two paddles
			const k = (t * 0.6) % 1;
			const f = k < 0.5 ? k * 2 : 2 - k * 2;
			const px = w / 2 + Math.sin(t * 1.7) * w * 0.25;
			const py = h * (0.75 - 0.5 * f);
			const disc = (x: number, y: number, r: number, c: string) => {
				ctx.fillStyle = c;
				ctx.beginPath();
				ctx.arc(x, y, r, 0, TAU);
				ctx.fill();
				ctx.fillStyle = 'rgba(0,0,0,0.3)';
				ctx.beginPath();
				ctx.arc(x, y, r * 0.55, 0, TAU);
				ctx.fill();
			};
			disc(w / 2 + Math.sin(t * 1.1) * w * 0.2, h * 0.82, m * 0.09, '#55f6ff');
			disc(w / 2 + Math.sin(t * 1.3 + 1) * w * 0.2, h * 0.18, m * 0.09, '#ff4fd8');
			ctx.fillStyle = '#f4f6ff';
			ctx.beginPath();
			ctx.arc(px, py, m * 0.05, 0, TAU);
			ctx.fill();
		},
	},
	{
		id: 'sumo',
		online: 'live',
		title: 'SUMO ARÉNA',
		group: 'puzzle',
		category: 'party',
		tagline: 'Vystrč soupeře z plošiny.',
		description:
			'Akční hra jen online pro 2 až 6 hráčů. Jsi kulička na kruhové plošině: potáhni prstem jako prak, pusť a vystřel se do soupeřů. Kdo spadne, končí, plošina se zmenšuje a poslední na ní bere kolo. Zápas do 3 kol, jeden prst a hodně smíchu.',
		genres: ['Jen online', 'Akce', '2–6 hráčů'],
		features: ['2–6 hráčů naráz', 'Prak jedním prstem', 'Zmenšující se plošina', 'Zápas do 3 kol'],
		en: {
			tagline: 'Knock the others off the platform.',
			description:
				'An online-only action game for 2 to 6 players. You are a ball on a round platform: pull back like a slingshot, let go and launch into the others. Fall off and you are out; the platform shrinks and the last one on it takes the round. First to 3 rounds, one finger and lots of laughs.',
			genres: ['Online only', 'Action', '2–6 players'],
			features: [
				'2–6 players at once',
				'One-finger slingshot',
				'Shrinking platform',
				'First to 3 rounds',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/sumo/index.html',
		colors: ['#ff4f6d', '#55f6ff', '#ff4fd8'],
		statsKey: 'gamecenter.stats.sumo',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#05040f';
			ctx.fillRect(0, 0, w, h);
			const cx = w / 2;
			const cy = h * 0.46;
			const r = Math.min(w, h) * (0.36 - 0.03 * ((t * 0.2) % 1));
			const g = ctx.createRadialGradient(cx, cy - r * 0.2, r * 0.1, cx, cy, r);
			g.addColorStop(0, '#2b2160');
			g.addColorStop(1, '#0e0b26');
			ctx.fillStyle = g;
			ctx.beginPath();
			ctx.arc(cx, cy, r, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = '#ff4f6d';
			ctx.lineWidth = Math.max(2, r * 0.03);
			ctx.stroke();
			// two balls collide and bounce apart in a loop
			const k = (t * 0.7) % 1;
			const d = k < 0.5 ? (0.5 - k) * 2 : (k - 0.5) * 2.6;
			const br = r * 0.16;
			const balls: [string, number][] = [
				['#55f6ff', -1],
				['#ff4fd8', 1],
			];
			for (const [color, side] of balls) {
				const x = cx + side * (br + d * r * 0.55);
				const y = cy + side * d * r * 0.12;
				const bg = ctx.createRadialGradient(x - br * 0.3, y - br * 0.35, br * 0.1, x, y, br);
				bg.addColorStop(0, '#fff');
				bg.addColorStop(0.35, color);
				bg.addColorStop(1, '#0b0820');
				ctx.fillStyle = bg;
				ctx.beginPath();
				ctx.arc(x, y, br, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'basty',
		online: 'live',
		title: 'BAŠTY',
		group: 'puzzle',
		category: 'party',
		tagline: 'Spolu postavte věže a ubraňte reaktor.',
		description:
			'Kooperativní tower defense jen online pro 2 až 4 hráče, dělaná na mobil. Nepřátelé jdou dvěma cestami, které se slévají k reaktoru. Každý hráč staví jiné věže (laser, plazma, mráz, blesk), takže žádnou vlnu neubrání sám: domlouvejte se, stavějte věže vedle sebe pro silnější spojení, vylepšujte si je navzájem a posílejte si zlato. 15 vln, tři mapy, dvě obtížnosti.',
		genres: ['Jen online', 'Spolupráce', '2–4 hráči'],
		features: [
			'Hrajete spolu',
			'Každý staví jiné věže',
			'6 druhů nepřátel a bossové',
			'15 vln, 3 mapy',
		],
		en: {
			tagline: 'Build towers together and hold the reactor.',
			description:
				"A cooperative online-only tower defence for 2 to 4 players, made for phones. Enemies march down two roads that merge at the reactor. Every player builds different towers (laser, plasma, frost, lightning), so nobody holds a wave alone: talk, build next to each other for stronger links, upgrade each other's towers and send each other gold. 15 waves, three maps, two difficulties.",
			genres: ['Online only', 'Co-op', '2–4 players'],
			features: [
				'Play together',
				'A different tower set each',
				'6 enemy kinds and bosses',
				'15 waves, 3 maps',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/basty/index.html',
		colors: ['#55f6ff', '#ff4fd8', '#ffd166'],
		statsKey: 'gamecenter.stats.basty',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#120d34';
			ctx.fillRect(0, 0, w, h);
			const s = Math.min(w / 7, h / 5);
			const ox = (w - s * 7) / 2;
			const oy = (h - s * 5) / 2;
			const at = (x: number, y: number): [number, number] => [
				ox + (x + 0.5) * s,
				oy + (y + 0.5) * s,
			];
			// the road: two branches merge and run to the reactor
			const road: [number, number][] = [
				[0, 0],
				[0, 2],
				[3, 2],
				[3, 4],
				[6, 4],
			];
			const branch: [number, number][] = [
				[6, 0],
				[6, 2],
				[3, 2],
			];
			ctx.lineJoin = 'round';
			ctx.lineCap = 'round';
			for (const path of [road, branch]) {
				ctx.strokeStyle = '#231b5c';
				ctx.lineWidth = s * 0.7;
				ctx.beginPath();
				path.forEach(([x, y], i) => (i ? ctx.lineTo(...at(x, y)) : ctx.moveTo(...at(x, y))));
				ctx.stroke();
			}
			// reactor
			const [rx, ry] = at(6, 4);
			const glow = ctx.createRadialGradient(rx, ry, 0, rx, ry, s * 0.8);
			glow.addColorStop(0, '#fff2c4');
			glow.addColorStop(0.4, '#ffd166');
			glow.addColorStop(1, 'rgba(255,209,102,0)');
			ctx.fillStyle = glow;
			ctx.fillRect(rx - s, ry - s, s * 2, s * 2);
			// towers of two players, linked
			const towers: [number, number, string, string][] = [
				[1, 1, '#55f6ff', '#55f6ff'],
				[2, 1, '#ff4fd8', '#ff4fd8'],
				[4, 3, '#ffd166', '#55f6ff'],
				[4, 1, '#7dff9b', '#ff4fd8'],
			];
			ctx.strokeStyle = 'rgba(255,255,255,0.5)';
			ctx.lineWidth = Math.max(2, s * 0.06);
			ctx.beginPath();
			ctx.moveTo(...at(1, 1));
			ctx.lineTo(...at(2, 1));
			ctx.stroke();
			for (const [x, y, c, owner] of towers) {
				const [cx, cy] = at(x, y);
				ctx.fillStyle = '#0d0a2a';
				ctx.strokeStyle = owner;
				ctx.lineWidth = Math.max(2, s * 0.06);
				ctx.fillRect(cx - s * 0.38, cy - s * 0.38, s * 0.76, s * 0.76);
				ctx.strokeRect(cx - s * 0.38, cy - s * 0.38, s * 0.76, s * 0.76);
				ctx.fillStyle = c;
				ctx.beginPath();
				ctx.arc(cx, cy, s * 0.18, 0, TAU);
				ctx.fill();
			}
			// marching enemies along the road
			const pts = road.slice(1).reduce<[number, number][]>(
				(acc, p, i) => {
					const a = road[i] ?? p;
					for (let k = 1; k <= 8; k++)
						acc.push([a[0] + ((p[0] - a[0]) * k) / 8, a[1] + ((p[1] - a[1]) * k) / 8]);
					return acc;
				},
				[[0, 0]],
			);
			for (let i = 0; i < 4; i++) {
				const k = Math.floor((t * 6 + i * 7) % pts.length);
				const p = pts[k] ?? [0, 0];
				const [ex, ey] = at(p[0], p[1]);
				ctx.fillStyle = i === 2 ? '#ff9f43' : '#e8e6ff';
				ctx.beginPath();
				ctx.arc(ex, ey, s * 0.13, 0, TAU);
				ctx.fill();
			}
			// a laser beam from the first tower
			const k = Math.floor((t * 6) % pts.length);
			const target = pts[k] ?? [0, 0];
			const [bx, by] = at(1, 1);
			const [tx, ty] = at(target[0], target[1]);
			ctx.strokeStyle = 'rgba(85,246,255,0.7)';
			ctx.lineWidth = Math.max(1.5, s * 0.05);
			ctx.beginPath();
			ctx.moveTo(bx, by);
			ctx.lineTo(tx, ty);
			ctx.stroke();
		},
	},
	{
		id: 'minigolf',
		online: 'live',
		title: 'MINIGOLF',
		group: 'puzzle',
		category: 'party',
		tagline: 'Stejná jamka pro všechny naráz.',
		description:
			'Minigolf jen online pro 2 až 6 hráčů, dělaný na mobil. Všichni hrají stejnou jamku najednou: potáhni prstem, pusť a míček letí. Míčky do sebe narážejí, takže soupeře můžeš odstrčit od jamky nebo rovnou do vody. Devět jamek s větrníky, kopcem, pískem, nárazníky, teleportem a pohyblivou závorou, nebo rychlovka na čtyři jamky.',
		genres: ['Jen online', 'Sport', '2–6 hráčů'],
		features: [
			'Všichni hrají naráz',
			'Míčky se srážejí',
			'9 jamek s překážkami',
			'Náhled dráhy při míření',
		],
		en: {
			tagline: 'One hole, everybody at once.',
			description:
				'Online-only minigolf for 2 to 6 players, made for phones. Everyone plays the same hole at the same time: pull back, let go and the ball rolls. Balls collide, so you can knock the others away from the hole or straight into the water. Nine holes with windmills, a hill, sand, bumpers, a teleport and a moving gate, or a quick four-hole round.',
			genres: ['Online only', 'Sports', '2–6 players'],
			features: [
				'Everybody plays at once',
				'Balls collide',
				'9 holes with obstacles',
				'Aim with a path preview',
			],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/minigolf/index.html',
		colors: ['#2fae5f', '#ff4f6d', '#55f6ff'],
		statsKey: 'gamecenter.stats.minigolf',
		cover(ctx, w, h, t) {
			ctx.fillStyle = '#071a12';
			ctx.fillRect(0, 0, w, h);
			const m = Math.min(w, h);
			const x0 = w / 2 - m * 0.42;
			const y0 = h / 2 - m * 0.36;
			const gw = m * 0.84;
			const gh = m * 0.72;
			// the green with a wooden border and mowing stripes
			ctx.fillStyle = '#25984f';
			ctx.fillRect(x0, y0, gw, gh);
			ctx.fillStyle = 'rgba(255,255,255,0.05)';
			for (let i = 0; i < 6; i += 2) ctx.fillRect(x0, y0 + (gh / 6) * i, gw, gh / 6);
			ctx.strokeStyle = '#c98a4b';
			ctx.lineWidth = Math.max(3, m * 0.03);
			ctx.strokeRect(x0, y0, gw, gh);
			// pond
			ctx.fillStyle = '#2a8cf0';
			ctx.fillRect(x0 + gw * 0.3, y0 + gh * 0.42, gw * 0.4, gh * 0.18);
			// cup and flag
			const cx = x0 + gw * 0.5;
			const cy = y0 + gh * 0.2;
			ctx.fillStyle = '#06110b';
			ctx.beginPath();
			ctx.arc(cx, cy, m * 0.03, 0, TAU);
			ctx.fill();
			ctx.strokeStyle = '#e8ecff';
			ctx.lineWidth = Math.max(1.5, m * 0.008);
			ctx.beginPath();
			ctx.moveTo(cx, cy);
			ctx.lineTo(cx, cy - m * 0.14);
			ctx.stroke();
			ctx.fillStyle = '#ff4f6d';
			ctx.beginPath();
			ctx.moveTo(cx, cy - m * 0.14);
			ctx.lineTo(cx + m * 0.08, cy - m * 0.115 + Math.sin(t * 3) * m * 0.008);
			ctx.lineTo(cx, cy - m * 0.09);
			ctx.fill();
			// windmill blades turning
			const wx = x0 + gw * 0.18;
			const wy = y0 + gh * 0.3;
			ctx.lineWidth = Math.max(2, m * 0.018);
			for (let i = 0; i < 4; i++) {
				const a = t * 1.5 + (i * TAU) / 4;
				ctx.strokeStyle = i % 2 ? '#f4f6ff' : '#ff5f7e';
				ctx.beginPath();
				ctx.moveTo(wx, wy);
				ctx.lineTo(wx + Math.cos(a) * m * 0.08, wy + Math.sin(a) * m * 0.08);
				ctx.stroke();
			}
			// two balls: one rolls around the pond towards the cup and bumps the other
			const k = (t * 0.25) % 1;
			const path: [number, number][] = [
				[0.25, 0.85],
				[0.15, 0.55],
				[0.35, 0.3],
				[0.5, 0.2],
			];
			const seg = Math.min(path.length - 2, Math.floor(k * (path.length - 1)));
			const f = k * (path.length - 1) - seg;
			const a = path[seg] ?? [0, 0];
			const b = path[seg + 1] ?? a;
			const bx = x0 + gw * (a[0] + (b[0] - a[0]) * f);
			const by = y0 + gh * (a[1] + (b[1] - a[1]) * f);
			const balls: [number, number, string][] = [
				[bx, by, '#55f6ff'],
				[x0 + gw * 0.75, y0 + gh * 0.8, '#ff4fd8'],
			];
			for (const [x, y, c] of balls) {
				ctx.fillStyle = 'rgba(0,0,0,0.35)';
				ctx.beginPath();
				ctx.arc(x + m * 0.006, y + m * 0.012, m * 0.026, 0, TAU);
				ctx.fill();
				ctx.fillStyle = c;
				ctx.beginPath();
				ctx.arc(x, y, m * 0.026, 0, TAU);
				ctx.fill();
			}
		},
	},
	{
		id: 'vez',
		online: 'live',
		title: 'VĚŽ Z KOSTEK',
		group: 'puzzle',
		category: 'party',
		tagline: 'Jedna věž, skutečná fyzika a kostky, které se nesmí zřítit.',
		description:
			'Online hra pro 2 až 4 hráče, dělaná na mobil. Střídáte se v pokládání kostek různých tvarů na jednu společnou věž se skutečnou fyzikou: posuneš prstem, otočíš, pustíš. V souboji ztrácí body ten, komu věž spadne, ve hře spolu stavíte co nejvyšší věž na tři životy. Fyzika vychází na všech telefonech stejně.',
		genres: ['Jen online', 'Fyzika', '2–4 hráči'],
		features: ['Skutečná fyzika', 'Souboj i spolupráce', '10 tvarů kostek', 'Na tahy, v klidu'],
		en: {
			tagline: 'One tower, real physics and blocks that must not fall.',
			description:
				'An online game for 2 to 4 players, made for phones. Take turns placing blocks of many shapes on one shared tower with real physics: drag, rotate, drop. In versus, whoever topples the tower loses points; in co-op you build the tallest tower you can on three lives. The physics comes out the same on every phone.',
			genres: ['Online only', 'Physics', '2–4 players'],
			features: ['Real physics', 'Versus and co-op', '10 block shapes', 'Turn based, relaxed'],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/vez/index.html',
		colors: ['#55f6ff', '#ff4fd8', '#ffd166'],
		statsKey: 'gamecenter.stats.vez',
		cover(ctx, w, h, t) {
			const g = ctx.createLinearGradient(0, 0, 0, h);
			g.addColorStop(0, '#0a0727');
			g.addColorStop(1, '#2d1650');
			ctx.fillStyle = g;
			ctx.fillRect(0, 0, w, h);
			const s = Math.min(w / 9, h / 8);
			const cx = w / 2;
			const base = h * 0.86;
			// the cliff and the platform
			ctx.fillStyle = '#3b2f6b';
			ctx.beginPath();
			ctx.moveTo(cx - s * 2.7, base);
			ctx.lineTo(cx + s * 2.7, base);
			ctx.lineTo(cx + s * 2, h);
			ctx.lineTo(cx - s * 2.2, h);
			ctx.closePath();
			ctx.fill();
			ctx.fillStyle = '#8b7cff';
			ctx.fillRect(cx - s * 2.7, base - s * 0.12, s * 5.4, s * 0.12);
			// the tower: x, y, width, height (in blocks), colour; the top one sways
			const blocks: [number, number, number, number, string][] = [
				[-1.5, 0, 3, 1, '#55f6ff'],
				[-1.25, 1, 0.75, 2, '#ff4fd8'],
				[0.5, 1, 0.75, 2, '#ffd166'],
				[-2, 3, 4, 0.5, '#7dff9b'],
				[-0.5, 3.5, 1, 1, '#ff4fd8'],
			];
			const sway = Math.sin(t * 1.6) * 0.06;
			blocks.push([-1.4, 4.5, 2.8, 0.9, '#55f6ff']);
			blocks.forEach(([x, y, bw, bh, c], i) => {
				ctx.save();
				ctx.translate(cx + (x + bw / 2) * s, base - s * 0.12 - (y + bh / 2) * s);
				if (i === blocks.length - 1) ctx.rotate(sway);
				ctx.fillStyle = '#07051a';
				ctx.fillRect((-bw / 2) * s - 1.5, (-bh / 2) * s - 1.5, bw * s + 3, bh * s + 3);
				ctx.fillStyle = c;
				ctx.fillRect((-bw / 2) * s, (-bh / 2) * s, bw * s, bh * s);
				ctx.fillStyle = 'rgba(255,255,255,0.35)';
				ctx.fillRect((-bw / 2) * s + 3, (-bh / 2) * s + 3, bw * s - 6, Math.max(1.5, s * 0.07));
				ctx.restore();
			});
			// the next block hovering above, with its drop guide
			const hx = cx + Math.sin(t * 0.9) * s * 1.2;
			const hy = base - s * 7.2;
			ctx.strokeStyle = 'rgba(255,209,102,0.45)';
			ctx.setLineDash([4, 5]);
			ctx.beginPath();
			ctx.moveTo(hx, hy + s * 0.5);
			ctx.lineTo(hx, base - s * 5.6);
			ctx.stroke();
			ctx.setLineDash([]);
			ctx.fillStyle = '#ffd166';
			ctx.fillRect(hx - s, hy - s * 0.5, s * 2, s);
		},
	},
	{
		id: 'saboter',
		online: 'live',
		title: 'SABOTÉR',
		group: 'puzzle',
		category: 'party',
		tagline: 'Jeden z vás potají kazí ponorku. Kdo?',
		description:
			'Hra na odhalování zrádce jen online pro 4 až 8 hráčů, dělaná na mobil. Posádka ponorky plní ve dvou stanovištích rychlé dotykové úkoly (kabely, ventil, kód, sonar, pojistky, tlakoměr), ale jeden z vás (v 6–8 hráčích dva) je tajný sabotér a stanoviště potají poškozuje. Po každé směně uvidíte, které stanoviště selhalo, a na poradě hlasujete, koho vyhodit. Role zná jen server, takže ji nikdo nevyčte ani z kódu.',
		genres: ['Jen online', 'Zrádce mezi námi', '4–8 hráčů'],
		features: ['Tajné role', '6 dotykových úkolů', 'Hlasování na poradě', 'Deník plavby'],
		en: {
			tagline: 'One of you is secretly wrecking the submarine. Who?',
			description:
				'An online-only hidden-traitor game for 4 to 8 players, made for phones. The submarine crew does quick touch tasks at two stations (wires, a valve, a code, sonar, breakers, a gauge), but one of you (two with 6–8 players) is a secret saboteur who quietly wrecks the station. After every shift you see which station failed, and at the meeting you vote whom to throw out. Only the server knows the roles, so nobody can read them from the code.',
			genres: ['Online only', 'Hidden traitor', '4–8 players'],
			features: ['Secret roles', '6 touch tasks', 'Meeting votes', 'Voyage logbook'],
		},
		statLabels: liveLabels,
		record: liveRecord,
		path: '/games/saboter/index.html',
		colors: ['#3fe0c5', '#ff4f5e', '#1f6f8b'],
		statsKey: 'gamecenter.stats.saboter',
		cover(ctx, w, h, t) {
			const sea = ctx.createLinearGradient(0, 0, 0, h);
			sea.addColorStop(0, '#0a3442');
			sea.addColorStop(1, '#020d14');
			ctx.fillStyle = sea;
			ctx.fillRect(0, 0, w, h);
			const s = Math.min(w, h * 1.5);
			const cx = w / 2 + Math.sin(t * 0.3) * s * 0.03;
			const cy = h * 0.55 + Math.sin(t * 0.9) * s * 0.012;
			// sonar rings spreading from the submarine
			ctx.lineWidth = Math.max(1, s * 0.004);
			for (let i = 0; i < 3; i++) {
				const k = (t * 0.35 + i / 3) % 1;
				ctx.strokeStyle = `rgba(63,224,197,${0.35 * (1 - k)})`;
				ctx.beginPath();
				ctx.arc(cx, cy, s * (0.1 + k * 0.45), 0, TAU);
				ctx.stroke();
			}
			// hull and tower
			const L = s * 0.32;
			const H = s * 0.085;
			ctx.fillStyle = '#145668';
			ctx.strokeStyle = '#3fe0c5';
			ctx.lineWidth = Math.max(1.5, s * 0.006);
			ctx.beginPath();
			ctx.roundRect(cx - L, cy - H, L * 2, H * 2, H);
			ctx.fill();
			ctx.stroke();
			ctx.beginPath();
			ctx.roundRect(cx - L * 0.18, cy - H * 2, L * 0.32, H * 1.2, [H * 0.3, H * 0.3, 0, 0]);
			ctx.fill();
			ctx.stroke();
			// portholes: the crew, and one that blinks red
			const blink = Math.sin(t * 3) > 0.2;
			for (let i = 0; i < 5; i++) {
				const px = cx - L * 0.6 + i * L * 0.3;
				const red = i === 3 && blink;
				ctx.fillStyle = red ? '#ff4f5e' : '#55f6ff';
				ctx.shadowColor = red ? '#ff4f5e' : '#55f6ff';
				ctx.shadowBlur = s * 0.03;
				ctx.beginPath();
				ctx.arc(px, cy, H * 0.38, 0, TAU);
				ctx.fill();
			}
			ctx.shadowBlur = 0;
			// bubbles
			ctx.fillStyle = 'rgba(183,255,233,0.35)';
			for (let i = 0; i < 7; i++) {
				const k = (t * 0.25 + i * 0.37) % 1;
				ctx.beginPath();
				ctx.arc(
					cx - L * 1.05 + Math.sin(i * 9 + t) * s * 0.02,
					cy - k * h * 0.6,
					s * (0.006 + (i % 3) * 0.004),
					0,
					TAU,
				);
				ctx.fill();
			}
		},
	},
];
