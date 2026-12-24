/**
 * Online play for the puzzle shelf: every message a client may send is parsed and bounded
 * here before a room acts on it. Pure functions - unit-tested without a runtime.
 *
 * Two kinds of room:
 *   turn  two players take turns (chess, gomoku); the room keeps the move list and the
 *         result, the clients check the rules.
 *   race  up to MAX_RACERS players solve the same puzzle (same seed); the room times them.
 *   live  up to MAX_RACERS players play one real-time game together (reflex, shared boards,
 *         co-op). Like a race, plus an ordered log of actions: the room numbers every act,
 *         stamps it with its own clock and sends it to everybody. The clients run the same
 *         deterministic game over that log (lockstep), so they all see the same state.
 *
 * Client -> room:
 *   hello   { pid, nick }       join; pid is a private per-browser id that keeps the seat
 *   chat    { text }
 *   move    { n, m }            turn: ply number n (must be next) and the move, game-encoded
 *   end     { winner, why }     turn: the game is over on the board (winner: seat 0/1, -1 draw)
 *   resign  {}                  turn
 *   draw    {}                  turn: offer a draw, or accept the opponent's offer
 *   claim   {}                  turn: win when the opponent has been gone for CLAIM_AFTER ms
 *   rematch {}                  turn: a new game with the colours swapped once both ask
 *   start   { diff }            race: the host starts a round (new seed, short countdown)
 *   prog    { p }               race: own progress 0..1
 *   done    { ok, mistakes, score? }   race: solved (ok) or out
 *   act     { a }               live: one action, game-encoded (a tap, a swipe, a turned mirror)
 *   seal    { box, v }          secret live: a hidden value (a sabotage, a vote) in a sealed box
 *   open    { box }             secret live: ask to open a box; it opens once most players ask
 *
 * Secret live rooms (meta.secret, e.g. Sabotér) keep what the public log must not show:
 * at the start the room deals hidden roles (the first secret[players] cards are the team,
 * who learn each other) and tells every player only their own. Sealed boxes collect one value
 * per player; the log shows who sealed (`~s.<box>`), and once more than half of the players
 * still in the game ask, the room opens the box with the values sorted (`~o.<box>.<a,b,..>`),
 * so nobody learns who put which in. Only the team may seal a value starting with "x" (a
 * sabotage); from anybody else it becomes "o". Vote boxes (names starting with "v") open
 * with the voters' names (`<voter>:<target>`), and a target named by more than half of the
 * players still in the game is out: `~r.<id>.<1 team | 0>` comes right before the `~o`.
 */

export const MAX_RACERS = 8;
export const MAX_CHAT = 200;
export const MAX_NICK = 20;
export const CHAT_HISTORY = 30;
export const MAX_MOVES = 1000;
/** All moves of one game together (the round is one storage value, capped at 128 KiB). */
export const MAX_MOVES_SIZE = 100_000;
export const CLAIM_AFTER = 60_000;
export const COUNTDOWN = 3500;
/** Live rooms: the act log of one round, per player and in total, and the minimum gap. */
export const MAX_ACTS = 4000;
export const MAX_ACTS_PER_PLAYER = 800;
/** Fast live rooms (action games: a stream of inputs at up to ~15 Hz per player). */
export const MAX_ACTS_FAST = 16000;
export const MAX_ACTS_PER_PLAYER_FAST = 4000;
export const ACT_GAP = 25;
export const MAX_ACT = 120;
/** Live rooms start with at least this many players. */
export const LIVE_MIN = 2;
/** Live rooms: the host may start the next round this long after the first result. */
export const LIVE_NEXT_AFTER = 5000;
/** Secret live rooms: sealed boxes per round. */
export const MAX_BOXES = 64;
export const TOKEN_RE = /^[a-z0-9]{1,12}$/;

export type Kind = 'turn' | 'race' | 'live';

export interface RoomMeta {
	code: string;
	game: string;
	kind: Kind;
	diff: string;
	host: string;
	/** Listed in the lobby for anybody to join. */
	open: boolean;
	created: number;
	/** Live rooms: most players at once (2..MAX_RACERS, default MAX_RACERS). */
	max?: number;
	/** Live rooms for action games: higher act limits. */
	fast?: boolean;
	/** Secret live rooms: the size of the hidden team by the number of players (index 0..8). */
	secret?: number[];
}

export type ClientMessage =
	| { t: 'hello'; pid: string; nick: string }
	| { t: 'chat'; text: string }
	| { t: 'move'; n: number; m: string }
	| { t: 'end'; winner: number; why: string }
	| { t: 'resign' }
	| { t: 'draw' }
	| { t: 'claim' }
	| { t: 'rematch' }
	| { t: 'start'; diff: string | null }
	| { t: 'prog'; p: number }
	| { t: 'done'; ok: boolean; mistakes: number; score: number | null }
	| { t: 'act'; a: string }
	| { t: 'seal'; box: string; v: string }
	| { t: 'open'; box: string };

/** Room codes: no 0/O/1/I to read them out loud. */
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/;
export function makeCode(random: () => number = Math.random): string {
	let code = '';
	for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(random() * CODE_CHARS.length)];
	return code;
}

/** Visible text only: no control characters, single spaces, trimmed and capped. */
export function cleanText(value: unknown, max: number): string {
	if (typeof value !== 'string') return '';
	return value
		.replace(/[\p{Cc}\p{Cf}]/gu, '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max);
}
export function cleanNick(value: unknown): string {
	return cleanText(value, MAX_NICK) || 'Hvězdář';
}

const GAME_RE = /^[a-z][a-z0-9-]{1,23}$/;
const DIFF_RE = /^[a-z][a-z0-9]{0,15}$/;
const PID_RE = /^[a-zA-Z0-9]{12,40}$/;
const WHY_RE = /^[a-z][a-z0-9]{0,15}$/;
/**
 * A move as the game encodes it (chess "52-36-0", gomoku "112", tanks "120:45,80,2:600,310;610,300",
 * worms: a whole turn with its explosions and where every worm ended up).
 */
export const MAX_MOVE = 320;
const MOVE_RE = new RegExp(`^[a-zA-Z0-9=+#.,:;_-]{1,${MAX_MOVE}}$`);
/** A live act. Acts the room adds itself start with "~", which clients cannot send. */
const ACT_RE = new RegExp(`^[a-zA-Z0-9=+#.,:;_-]{1,${MAX_ACT}}$`);

const num = (v: unknown, min: number, max: number): number | null =>
	typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : null;
const int = (v: unknown, min: number, max: number): number | null => {
	const n = num(v, min, max);
	return n !== null && Number.isInteger(n) ? n : null;
};
const match = (re: RegExp, v: unknown): string | null =>
	typeof v === 'string' && re.test(v) ? v : null;

export function parseClientMessage(raw: unknown): ClientMessage | null {
	if (typeof raw !== 'string' || raw.length > 1000) return null;
	let m: Record<string, unknown>;
	try {
		m = JSON.parse(raw) as Record<string, unknown>;
	} catch {
		return null;
	}
	if (!m || typeof m !== 'object') return null;
	switch (m.t) {
		case 'hello': {
			const pid = match(PID_RE, m.pid);
			return pid ? { t: 'hello', pid, nick: cleanNick(m.nick) } : null;
		}
		case 'chat': {
			const text = cleanText(m.text, MAX_CHAT);
			return text ? { t: 'chat', text } : null;
		}
		case 'move': {
			const n = int(m.n, 0, MAX_MOVES - 1),
				mv = match(MOVE_RE, m.m);
			return n !== null && mv ? { t: 'move', n, m: mv } : null;
		}
		case 'end': {
			const winner = int(m.winner, -1, 1),
				why = match(WHY_RE, m.why);
			return winner !== null && why ? { t: 'end', winner, why } : null;
		}
		case 'resign':
		case 'draw':
		case 'claim':
		case 'rematch':
			return { t: m.t };
		case 'start':
			return { t: 'start', diff: match(DIFF_RE, m.diff) };
		case 'prog': {
			const p = num(m.p, 0, 1);
			return p !== null ? { t: 'prog', p } : null;
		}
		case 'act': {
			const a = match(ACT_RE, m.a);
			return a ? { t: 'act', a } : null;
		}
		case 'seal': {
			const box = match(TOKEN_RE, m.box),
				v = match(TOKEN_RE, m.v);
			return box && v ? { t: 'seal', box, v } : null;
		}
		case 'open': {
			const box = match(TOKEN_RE, m.box);
			return box ? { t: 'open', box } : null;
		}
		case 'done': {
			const mistakes = int(m.mistakes, 0, 1e6) ?? 0,
				score = int(m.score, 0, 1e9);
			return { t: 'done', ok: m.ok === true, mistakes, score };
		}
		default:
			return null;
	}
}

/** Validates the body of "create a room". */
export function parseCreate(body: unknown): Omit<RoomMeta, 'code' | 'created'> | null {
	const b = (body ?? {}) as Record<string, unknown>;
	const game = match(GAME_RE, b.game),
		diff = match(DIFF_RE, b.diff);
	const kind = b.kind === 'turn' || b.kind === 'race' || b.kind === 'live' ? b.kind : null;
	if (!game || !diff || !kind) return null;
	const meta: Omit<RoomMeta, 'code' | 'created'> = {
		game,
		kind,
		diff,
		host: cleanNick(b.nick),
		open: b.open !== false,
	};
	if (kind === 'live') {
		meta.max = int(b.max, 2, MAX_RACERS) ?? MAX_RACERS;
		if (b.fast === true) meta.fast = true;
		const secret = parseSecret(b.secret);
		if (secret) meta.secret = secret;
	}
	return meta;
}

/** Hidden team sizes by player count: nine small numbers, always less than half the table. */
function parseSecret(v: unknown): number[] | null {
	if (!Array.isArray(v) || v.length !== MAX_RACERS + 1) return null;
	const sizes = v.map((x, n) => int(x, 0, Math.max(0, Math.ceil(n / 2) - 1)));
	return sizes.every((x) => x !== null) ? (sizes as number[]) : null;
}

/** A random order of the players (crypto randomness: the round seed is public). */
export function deal(ids: string[], random: () => number): Record<string, number> {
	const order = ids.slice();
	for (let i = order.length - 1; i > 0; i--) {
		const j = Math.floor(random() * (i + 1));
		[order[i], order[j]] = [order[j] as string, order[i] as string];
	}
	return Object.fromEntries(order.map((id, card) => [id, card]));
}

/** What a sealed value becomes: only the hidden team can sabotage ("x..."). */
export const sealValue = (v: string, team: boolean): string => (v[0] === 'x' && !team ? 'o' : v);

/**
 * Opens a box: the act's payload and, for a vote, who is voted out. Plain boxes sort their
 * values, so the order says nothing about who sealed which; votes are public once opened.
 */
export function openBox(
	box: string,
	seals: Record<string, string>,
	alive: number,
	canGo: (id: string) => boolean,
): { list: string; out: string | null } {
	if (box[0] !== 'v') return { list: Object.values(seals).sort().join(','), out: null };
	const votes = Object.entries(seals).sort(([a], [b]) => (a < b ? -1 : 1));
	const count = new Map<string, number>();
	for (const [, target] of votes) count.set(target, (count.get(target) ?? 0) + 1);
	let out: string | null = null;
	for (const [target, c] of count) if (c * 2 > alive && canGo(target)) out = target;
	return { list: votes.map(([id, t]) => `${id}:${t}`).join(','), out };
}

/** The game in a lobby query, or null. */
export const parseGame = (v: string | null): string | null => match(GAME_RE, v);

/** Turn games: who moves at ply n of round r. Seat r % 2 moves first, so colours swap. */
export const seatToMove = (round: number, ply: number): number => (round + ply) % 2;

export interface RaceResult {
	/** Progress 0..1, the finish time in ms since the start, and whether it was solved. */
	p: number;
	time?: number;
	ok?: boolean;
	mistakes?: number;
	score?: number | null;
}

/** Race standings: solved by time, then the rest by progress. */
export function standings(results: Record<string, RaceResult>): string[] {
	const rank = (r: RaceResult) => (r.ok ? 0 : r.time !== undefined ? 2 : 1);
	return Object.entries(results)
		.sort(([, a], [, b]) => {
			const d = rank(a) - rank(b);
			if (d) return d;
			if (a.ok && b.ok) return (a.time ?? 0) - (b.time ?? 0);
			return b.p - a.p;
		})
		.map(([id]) => id);
}
