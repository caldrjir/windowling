/**
 * One online game of the puzzle shelf: a Durable Object with hibernatable WebSockets.
 * Turn rooms seat two players and keep the move list and the result; race rooms time up
 * to MAX_RACERS players on the same puzzle; live rooms are races with an ordered act log
 * (SQLite table "acts", one round at a time) that every client replays in lockstep.
 * A room left empty deletes itself after a day.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	CHAT_HISTORY,
	ACT_GAP,
	CLAIM_AFTER,
	COUNTDOWN,
	LIVE_MIN,
	LIVE_NEXT_AFTER,
	MAX_ACTS,
	MAX_ACTS_FAST,
	MAX_ACTS_PER_PLAYER,
	MAX_ACTS_PER_PLAYER_FAST,
	MAX_MOVES,
	MAX_MOVES_SIZE,
	MAX_BOXES,
	MAX_RACERS,
	deal,
	openBox,
	parseClientMessage,
	sealValue,
	seatToMove,
	type ClientMessage,
	type RaceResult,
	type RoomMeta,
} from './protocol';

export interface DuelEnv {
	DUEL_ROOM: DurableObjectNamespace<DuelRoom>;
	DUEL_LOBBY: DurableObjectNamespace<DuelLobby>;
}

interface Player {
	/** Public id other players see; the private pid is only the storage key. */
	id: string;
	nick: string;
	/** Turn rooms: seat 0 or 1. */
	seat: number | null;
	joinedAt: number;
	/** When the player's last socket closed (null while connected). */
	leftAt: number | null;
	lastChat: number;
}
interface Over {
	/** Turn: winning seat, -1 for a draw. Race: always -1. */
	winner: number;
	why: string;
}
interface Round {
	n: number;
	seed: number;
	diff: string;
	moves: string[];
	over: Over | null;
	drawOffer: number | null;
	rematch: number[];
	/** Race: server time of the start, results by public player id. */
	startAt: number | null;
	results: Record<string, RaceResult>;
	/** Live: server time of the first result; the act log is closed from then on. */
	sealed?: number | null;
}
/** One action of a live round: number, public player id, the act, ms since the start. */
interface Act {
	n: number;
	id: string;
	a: string;
	at: number;
}
/** Secret live rounds: hidden roles and sealed boxes (never in the broadcast round). */
interface Secret {
	round: number;
	startAt: number;
	/** Card per public player id; cards below `team` are the hidden team. */
	cards: Record<string, number>;
	team: number;
	/** Public ids voted out. */
	out: string[];
	boxes: Record<string, { seals: Record<string, string>; asks: string[]; open: boolean }>;
}
interface ChatLine {
	nick: string;
	text: string;
	at: number;
	sys?: boolean;
}
interface Attachment {
	pid: string | null;
}

const EXPIRE_AFTER = 24 * 3600_000;
const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
const cryptoRandom = () => (crypto.getRandomValues(new Uint32Array(1))[0] ?? 0) / 2 ** 32;

export class DuelRoom extends DurableObject<DuelEnv> {
	/** Live rooms: last act per private player id (in memory; a reset on hibernation is harmless). */
	private lastAct = new Map<string, number>();
	/**
	 * Live rounds: the act log's counters, kept in memory so an act costs one insert (action
	 * games send ~15 per second per player). Rebuilt from SQL after a wake or a new round.
	 */
	private log: {
		round: number;
		startAt: number;
		next: number;
		lastAt: number;
		total: number;
		own: Map<string, number>;
	} | null = null;
	/** The room's meta while a message is handled. */
	private metaCache: RoomMeta | null = null;

	constructor(ctx: DurableObjectState, env: DuelEnv) {
		super(ctx, env);
		// Clients ping to notice half-open sockets on phones; answered without waking the room.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	/** Creates the room once; false when the code is already taken. */
	async create(meta: RoomMeta): Promise<boolean> {
		if (await this.ctx.storage.get('meta')) return false;
		const round: Round = {
			n: 0,
			seed: newSeed(),
			diff: meta.diff,
			moves: [],
			over: null,
			drawOffer: null,
			rematch: [],
			startAt: null,
			results: {},
		};
		await this.ctx.storage.put({ meta, round, players: {} });
		await this.ctx.storage.setAlarm(Date.now() + EXPIRE_AFTER);
		return true;
	}

	async info(): Promise<(RoomMeta & { players: number }) | null> {
		const meta = await this.ctx.storage.get<RoomMeta>('meta');
		return meta ? { ...meta, players: this.online().size } : null;
	}

	override async fetch(request: Request): Promise<Response> {
		if (request.headers.get('upgrade') !== 'websocket') {
			return new Response('Expected a WebSocket', { status: 426 });
		}
		if (!(await this.ctx.storage.get('meta'))) return new Response('No such game', { status: 404 });
		if (this.ctx.getWebSockets().length >= MAX_RACERS * 2) {
			return new Response('The game is full', { status: 503 });
		}
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment({ pid: null } satisfies Attachment);
		await this.ctx.storage.deleteAlarm();
		return new Response(null, { status: 101, webSocket: client });
	}

	override async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		const msg = parseClientMessage(typeof raw === 'string' ? raw : null);
		if (!msg) return;
		const me = ws.deserializeAttachment() as Attachment;
		if (msg.t === 'hello') {
			if (!me.pid) await this.hello(ws, msg.pid, msg.nick);
			return;
		}
		if (!me.pid) return;
		const players = await this.players();
		const player = players[me.pid];
		if (!player) return;
		if (msg.t === 'act') {
			await this.act(msg.a, player, me.pid);
			return;
		}
		if (msg.t === 'seal' || msg.t === 'open') {
			await this.sealed(msg, player);
			return;
		}
		if (msg.t === 'chat') {
			const now = Date.now();
			if (now - player.lastChat < 400) return;
			player.lastChat = now;
			await this.ctx.storage.put('players', players);
			await this.say({ nick: player.nick, text: msg.text, at: now });
			return;
		}
		const meta = await this.meta();
		const round = await this.round();
		if (!meta || !round) return;
		this.metaCache = meta;
		const wasSealed = round.sealed;
		const changed =
			meta.kind === 'turn'
				? this.turn(msg, player, players, round)
				: this.race(msg, player, players, round, meta.kind);
		if (changed) {
			await this.ctx.storage.put('round', round);
			if (meta.secret && msg.t === 'start') await this.deal(round, meta.secret, players);
			if (meta.secret && round.sealed && !wasSealed) await this.reveal(round);
			if (changed === 'lobby') await this.syncLobby();
		}
	}

	override async webSocketClose(ws: WebSocket): Promise<void> {
		await this.leave(ws);
	}
	override async webSocketError(ws: WebSocket): Promise<void> {
		await this.leave(ws);
	}

	override async alarm(): Promise<void> {
		if (this.ctx.getWebSockets().length) return;
		const meta = await this.meta();
		await this.ctx.storage.deleteAll();
		if (meta) await this.lobby().remove(meta.code);
	}

	// ── turn games ───────────────────────────────────────────────────────────

	/** Applies a turn-game message; returns whether the round changed. */
	private turn(
		msg: ClientMessage,
		player: Player,
		players: Record<string, Player>,
		round: Round,
	): boolean | 'lobby' {
		const seat = player.seat;
		if (seat === null) return false;
		const seated = Object.values(players).filter((p) => p.seat !== null).length === 2;
		const finish = (winner: number, why: string) => {
			round.over = { winner, why };
			round.drawOffer = null;
			this.broadcast({ t: 'over', ...round.over });
			return true;
		};
		switch (msg.t) {
			case 'move': {
				if (
					round.over ||
					!seated ||
					msg.n !== round.moves.length ||
					round.moves.length >= MAX_MOVES ||
					round.moves.reduce((n, m) => n + m.length, msg.m.length) > MAX_MOVES_SIZE
				)
					return false;
				if (seatToMove(round.n, msg.n) !== seat) return false;
				round.moves.push(msg.m);
				round.drawOffer = null;
				this.broadcast({ t: 'move', n: msg.n, m: msg.m, seat });
				return true;
			}
			case 'end':
				return round.over ? false : finish(msg.winner, msg.why);
			case 'resign':
				return round.over ? false : finish(1 - seat, 'resign');
			case 'draw': {
				if (round.over || !seated) return false;
				if (round.drawOffer !== null && round.drawOffer !== seat) return finish(-1, 'agreed');
				round.drawOffer = seat;
				this.broadcast({ t: 'draw', seat });
				return true;
			}
			case 'claim': {
				const other = Object.values(players).find((p) => p.seat === 1 - seat);
				const gone = other?.leftAt ? Date.now() - other.leftAt : 0;
				if (round.over || !other || gone < CLAIM_AFTER) return false;
				return finish(seat, 'left');
			}
			case 'rematch': {
				if (!round.over || round.rematch.includes(seat)) return false;
				round.rematch.push(seat);
				if (round.rematch.length < 2) {
					this.broadcast({ t: 'rematch', seats: round.rematch });
					return true;
				}
				Object.assign(round, {
					n: round.n + 1,
					seed: newSeed(),
					moves: [],
					over: null,
					drawOffer: null,
					rematch: [],
				});
				this.broadcast({ t: 'round', round, now: Date.now() });
				return true;
			}
			default:
				return false;
		}
	}

	// ── races ────────────────────────────────────────────────────────────────

	private race(
		msg: ClientMessage,
		player: Player,
		players: Record<string, Player>,
		round: Round,
		kind: RoomMeta['kind'],
	): boolean | 'lobby' {
		const now = Date.now();
		const running = round.startAt !== null && !round.over;
		const mine = round.results[player.id];
		const live = kind === 'live';
		switch (msg.t) {
			case 'start': {
				if (this.hostId(players) !== player.id) return false;
				// A live round can hang on a phone that sleeps with its socket open: the host
				// may move on a while after the first result.
				if (running && !(live && round.sealed && now - round.sealed >= LIVE_NEXT_AFTER))
					return false;
				const online = this.online();
				if (live && online.size < LIVE_MIN) return false;
				if (live) this.clearActs();
				Object.assign(round, {
					n: round.startAt === null ? round.n : round.n + 1,
					seed: newSeed(),
					diff: msg.diff ?? round.diff,
					over: null,
					sealed: null,
					startAt: now + COUNTDOWN,
					results: Object.fromEntries(
						Object.entries(players)
							.filter(([pid]) => online.has(pid))
							.map(([, p]) => [p.id, { p: 0 }]),
					),
				});
				this.broadcast({ t: 'round', round, now });
				return 'lobby';
			}
			case 'prog': {
				if (!running || !mine || mine.time !== undefined) return false;
				mine.p = msg.p;
				this.broadcast({ t: 'prog', id: player.id, p: msg.p });
				return true;
			}
			case 'done': {
				if (!running || !mine || mine.time !== undefined || now < (round.startAt ?? now))
					return false;
				Object.assign(mine, {
					p: msg.ok ? 1 : mine.p,
					time: now - (round.startAt ?? now),
					ok: msg.ok,
					mistakes: msg.mistakes,
					score: msg.score,
				});
				if (live && !round.sealed && this.mostDone(round, players)) {
					round.sealed = now;
				}
				this.broadcast({ t: 'done', id: player.id, r: mine });
				this.raceOver(round, players);
				return 'lobby';
			}
			default:
				return false;
		}
	}

	// ── live rounds ──────────────────────────────────────────────────────────

	private sql(): SqlStorage {
		const sql = this.ctx.storage.sql;
		sql.exec(
			'CREATE TABLE IF NOT EXISTS acts (n INTEGER PRIMARY KEY, id TEXT NOT NULL, a TEXT NOT NULL, at INTEGER NOT NULL)',
		);
		return sql;
	}
	private clearActs(): void {
		this.sql().exec('DELETE FROM acts');
		this.log = null;
	}
	private counters(round: Round) {
		const log = this.log;
		if (log && log.round === round.n && log.startAt === round.startAt) return log;
		const sql = this.sql();
		const top = sql
			.exec<{ n: number | null; at: number | null; c: number }>(
				'SELECT max(n) AS n, max(at) AS at, count(*) AS c FROM acts',
			)
			.one();
		const own = new Map<string, number>();
		for (const r of sql
			.exec<{ id: string; c: number }>('SELECT id, count(*) AS c FROM acts GROUP BY id')
			.toArray())
			own.set(r.id, r.c);
		this.log = {
			round: round.n,
			startAt: round.startAt ?? 0,
			next: (top.n ?? -1) + 1,
			lastAt: top.at ?? 0,
			total: top.c,
			own,
		};
		return this.log;
	}
	private acts(): Act[] {
		return this.sql()
			.exec<{ n: number; id: string; a: string; at: number }>(
				'SELECT n, id, a, at FROM acts ORDER BY n',
			)
			.toArray()
			.map((r) => ({ n: r.n, id: r.id, a: r.a, at: r.at }));
	}

	/**
	 * Appends an act to the running live round and sends it to everybody (the sender too):
	 * its number fixes the order, its time is the room's clock. Only storage calls here, so
	 * the input gate keeps acts in arrival order.
	 */
	private async act(a: string, player: Player, pid: string | null, system = false): Promise<void> {
		const meta = await this.meta();
		const round = await this.round();
		if (meta?.kind !== 'live' || !round || round.startAt === null || round.over || round.sealed)
			return;
		const now = Date.now();
		const mine = round.results[player.id];
		if (now < round.startAt || !mine || (!system && mine.time !== undefined)) return;
		if (!system && pid) {
			if (now - (this.lastAct.get(pid) ?? 0) < ACT_GAP) return;
			this.lastAct.set(pid, now);
		}
		const log = this.counters(round);
		if (log.total >= (meta.fast ? MAX_ACTS_FAST : MAX_ACTS)) return;
		const own = log.own.get(player.id) ?? 0;
		if (!system && own >= (meta.fast ? MAX_ACTS_PER_PLAYER_FAST : MAX_ACTS_PER_PLAYER)) return;
		const act: Act = {
			n: log.next,
			id: player.id,
			a,
			at: Math.max(now - round.startAt, log.lastAt),
		};
		this.sql().exec(
			'INSERT INTO acts (n, id, a, at) VALUES (?, ?, ?, ?)',
			act.n,
			act.id,
			act.a,
			act.at,
		);
		log.next++;
		log.total++;
		log.lastAt = act.at;
		log.own.set(player.id, own + 1);
		this.broadcast({ t: 'act', ...act });
	}

	// ── secret live rounds ───────────────────────────────────────────────────

	/** Deals hidden roles for a new round and tells every player only their own. */
	private async deal(
		round: Round,
		sizes: number[],
		players: Record<string, Player>,
	): Promise<void> {
		const ids = Object.keys(round.results);
		const secret: Secret = {
			round: round.n,
			startAt: round.startAt ?? 0,
			cards: deal(ids, cryptoRandom),
			team: sizes[ids.length] ?? 0,
			out: [],
			boxes: {},
		};
		await this.ctx.storage.put('secret', secret);
		for (const [pid, p] of Object.entries(players)) this.sendRole(secret, p.id, pid);
	}

	/** A player's own role: their card and, for the team, who else is in it. */
	private roleOf(secret: Secret, id: string) {
		const card = secret.cards[id];
		if (card === undefined) return null;
		const team = card < secret.team;
		return {
			t: 'role',
			card,
			team: secret.team,
			mates: team
				? Object.entries(secret.cards)
						.filter(([other, c]) => other !== id && c < secret.team)
						.map(([other]) => other)
				: [],
		};
	}
	private sendRole(secret: Secret, id: string, pid: string): void {
		const role = this.roleOf(secret, id);
		if (!role) return;
		const text = JSON.stringify(role);
		for (const ws of this.ctx.getWebSockets()) {
			if ((ws.deserializeAttachment() as Attachment | null)?.pid !== pid) continue;
			try {
				ws.send(text);
			} catch {
				// closing socket
			}
		}
	}
	private async secret(round: Round): Promise<Secret | null> {
		const s = await this.ctx.storage.get<Secret>('secret');
		return s && s.round === round.n && s.startAt === round.startAt ? s : null;
	}

	/** The end of a secret round: everybody sees every role. */
	private async reveal(round: Round): Promise<void> {
		const secret = await this.secret(round);
		if (secret) this.broadcast({ t: 'deal', cards: secret.cards, team: secret.team });
	}

	/** Players of the round still in the game (online, not voted out). */
	private alive(round: Round, players: Record<string, Player>, secret: Secret): string[] {
		const online = this.online();
		return Object.entries(players)
			.filter(([pid, p]) => online.has(pid) && p.id in round.results && !secret.out.includes(p.id))
			.map(([, p]) => p.id);
	}

	/** Seals a value into a box, or asks to open one. */
	private async sealed(
		msg: { t: 'seal'; box: string; v: string } | { t: 'open'; box: string },
		player: Player,
	): Promise<void> {
		const meta = await this.meta();
		const round = await this.round();
		if (!meta?.secret || !round || round.startAt === null || round.over || round.sealed) return;
		if (Date.now() < round.startAt) return;
		const secret = await this.secret(round);
		const card = secret?.cards[player.id];
		if (!secret || card === undefined || secret.out.includes(player.id)) return;
		let box = secret.boxes[msg.box];
		if (box?.open) return;
		if (msg.t === 'seal') {
			if (!box) {
				if (Object.keys(secret.boxes).length >= MAX_BOXES) return;
				box = secret.boxes[msg.box] = { seals: {}, asks: [], open: false };
			}
			if (player.id in box.seals) return;
			box.seals[player.id] = sealValue(msg.v, card < secret.team);
			await this.ctx.storage.put('secret', secret);
			await this.act(`~s.${msg.box}`, player, null, true);
			return;
		}
		if (!box || box.asks.includes(player.id)) return;
		box.asks.push(player.id);
		const alive = this.alive(round, await this.players(), secret);
		const asking = box.asks.filter((id) => alive.includes(id)).length;
		if (asking * 2 <= alive.length || Object.keys(box.seals).length < 2) {
			await this.ctx.storage.put('secret', secret);
			return;
		}
		box.open = true;
		const { list, out } = openBox(
			msg.box,
			box.seals,
			alive.length,
			(id) => id in secret.cards && !secret.out.includes(id),
		);
		if (out) secret.out.push(out);
		await this.ctx.storage.put('secret', secret);
		if (out)
			await this.act(
				`~r.${out}.${(secret.cards[out] ?? 0) < secret.team ? 1 : 0}`,
				player,
				null,
				true,
			);
		await this.act(`~o.${msg.box}.${list}`, player, null, true);
	}

	/** Secret rounds end only when most players report the end (one player cannot cut it short). */
	private mostDone(round: Round, players: Record<string, Player>): boolean {
		if (!this.metaCache?.secret) return true;
		const online = this.online();
		const here = Object.entries(players).filter(
			([pid, p]) => online.has(pid) && p.id in round.results,
		);
		const done = here.filter(([, p]) => round.results[p.id]?.time !== undefined).length;
		return done * 2 > here.length;
	}

	/** The round ends when every racer still here has finished. */
	private raceOver(round: Round, players: Record<string, Player>): void {
		if (round.over || round.startAt === null) return;
		const online = this.online();
		const here = new Set(
			Object.entries(players)
				.filter(([pid]) => online.has(pid))
				.map(([, p]) => p.id),
		);
		const waiting = Object.entries(round.results).some(
			([id, r]) => here.has(id) && r.time === undefined,
		);
		if (waiting) return;
		round.over = { winner: -1, why: 'race' };
		this.broadcast({ t: 'over', ...round.over });
	}

	// ── players ──────────────────────────────────────────────────────────────

	private async hello(ws: WebSocket, pid: string, nick: string): Promise<void> {
		const meta = await this.meta();
		const round = await this.round();
		if (!meta || !round) return;
		const players = await this.players();
		let player = players[pid];
		if (!player) {
			const count = Object.keys(players).length;
			const taken = new Set(Object.values(players).map((p) => p.seat));
			const seat = meta.kind === 'turn' ? ([0, 1].find((s) => !taken.has(s)) ?? null) : null;
			const full =
				meta.kind === 'turn'
					? seat === null
					: this.online().size >= (meta.max ?? MAX_RACERS) || count >= MAX_RACERS * 4;
			if (full) {
				ws.send(JSON.stringify({ t: 'full' }));
				ws.close(4000, 'full');
				return;
			}
			player = {
				id: crypto.randomUUID().replace(/-/g, '').slice(0, 10),
				nick,
				seat,
				joinedAt: Date.now(),
				leftAt: null,
				lastChat: 0,
			};
			players[pid] = player;
		}
		const wasOnline = this.online().has(pid);
		player.nick = nick;
		player.leftAt = null;
		await this.ctx.storage.put('players', players);
		ws.serializeAttachment({ pid } satisfies Attachment);
		const chat = (await this.ctx.storage.get<ChatLine[]>('chat')) ?? [];
		ws.send(
			JSON.stringify({
				t: 'welcome',
				you: player.id,
				seat: player.seat,
				meta,
				round,
				acts: meta.kind === 'live' ? this.acts() : undefined,
				players: this.publicPlayers(players),
				chat,
				now: Date.now(),
			}),
		);
		if (meta.secret && round.startAt !== null) {
			const secret = await this.secret(round);
			if (secret) {
				const role = this.roleOf(secret, player.id);
				if (role) ws.send(JSON.stringify(role));
				if (round.sealed)
					ws.send(JSON.stringify({ t: 'deal', cards: secret.cards, team: secret.team }));
			}
		}
		this.broadcast({ t: 'players', players: this.publicPlayers(players) }, ws);
		// Back in a running live round: every game learns it from the log.
		if (!wasOnline && meta.kind === 'live') await this.act('~on', player, null, true);
		if (!wasOnline) await this.say({ nick, text: 'join', at: Date.now(), sys: true }, ws);
		await this.syncLobby();
	}

	private async leave(ws: WebSocket): Promise<void> {
		const me = ws.deserializeAttachment() as Attachment | null;
		try {
			ws.close(1000, 'bye');
		} catch {
			// already closed
		}
		if (!this.ctx.getWebSockets().some((s) => s !== ws && s.readyState === WebSocket.OPEN)) {
			await this.ctx.storage.setAlarm(Date.now() + EXPIRE_AFTER);
		}
		if (!me?.pid || this.online(ws).has(me.pid)) return;
		const players = await this.players();
		const player = players[me.pid];
		if (!player) return;
		player.leftAt = Date.now();
		await this.ctx.storage.put('players', players);
		this.broadcast({ t: 'players', players: this.publicPlayers(players, ws) }, ws);
		await this.say({ nick: player.nick, text: 'leave', at: Date.now(), sys: true }, ws);
		const meta = await this.meta();
		if (meta?.kind === 'live') await this.act('~off', player, null, true);
		const round = await this.round();
		if (round && meta && meta.kind !== 'turn') {
			const before = round.over;
			this.raceOver(round, players);
			if (round.over !== before) await this.ctx.storage.put('round', round);
		}
		await this.syncLobby(ws);
	}

	/** Private ids of players with an open socket. */
	private online(except?: WebSocket): Set<string> {
		const ids = new Set<string>();
		for (const ws of this.ctx.getWebSockets()) {
			if (ws === except || ws.readyState !== WebSocket.OPEN) continue;
			const a = ws.deserializeAttachment() as Attachment | null;
			if (a?.pid) ids.add(a.pid);
		}
		return ids;
	}

	/** Races: the earliest-joined player still here starts the rounds. */
	private hostId(players: Record<string, Player>, except?: WebSocket): string | null {
		const online = this.online(except);
		return (
			Object.entries(players)
				.filter(([pid]) => online.has(pid))
				.sort(([, a], [, b]) => a.joinedAt - b.joinedAt)[0]?.[1].id ?? null
		);
	}

	private publicPlayers(players: Record<string, Player>, except?: WebSocket) {
		const online = this.online(except);
		const host = this.hostId(players, except);
		return Object.entries(players)
			.sort(([, a], [, b]) => a.joinedAt - b.joinedAt)
			.map(([pid, p]) => ({
				id: p.id,
				nick: p.nick,
				seat: p.seat,
				online: online.has(pid),
				host: p.id === host,
			}));
	}

	// ── helpers ──────────────────────────────────────────────────────────────

	private meta = () => this.ctx.storage.get<RoomMeta>('meta');
	private round = () => this.ctx.storage.get<Round>('round');
	private players = async () =>
		(await this.ctx.storage.get<Record<string, Player>>('players')) ?? {};
	private lobby = () => this.env.DUEL_LOBBY.get(this.env.DUEL_LOBBY.idFromName('lobby'));

	private broadcast(message: unknown, except?: WebSocket): void {
		const text = JSON.stringify(message);
		for (const ws of this.ctx.getWebSockets()) {
			if (ws === except || ws.readyState !== WebSocket.OPEN) continue;
			if (!(ws.deserializeAttachment() as Attachment | null)?.pid) continue;
			try {
				ws.send(text);
			} catch {
				// closing socket - its close event cleans up
			}
		}
	}

	private async say(line: ChatLine, except?: WebSocket): Promise<void> {
		const chat = (await this.ctx.storage.get<ChatLine[]>('chat')) ?? [];
		chat.push(line);
		await this.ctx.storage.put('chat', chat.slice(-CHAT_HISTORY));
		this.broadcast({ t: 'chat', ...line }, except);
	}

	/** Lists the room in the lobby while somebody can still join it. */
	private async syncLobby(except?: WebSocket): Promise<void> {
		const meta = await this.meta();
		const round = await this.round();
		if (!meta || !round) return;
		const players = await this.players();
		const online = this.online(except);
		const here = Object.entries(players).filter(([pid]) => online.has(pid));
		const joinable =
			meta.kind === 'turn'
				? Object.keys(players).length < 2
				: round.startAt === null || round.over !== null;
		const max = meta.kind === 'turn' ? 2 : (meta.max ?? MAX_RACERS);
		if (!meta.open || !here.length || !joinable || here.length >= max) {
			await this.lobby().remove(meta.code);
			return;
		}
		await this.lobby().update({
			code: meta.code,
			game: meta.game,
			kind: meta.kind,
			diff: round.diff,
			host: here.sort(([, a], [, b]) => a.joinedAt - b.joinedAt)[0]?.[1].nick ?? meta.host,
			players: here.length,
			max,
		});
	}
}

export interface LobbyRoom {
	code: string;
	game: string;
	kind: string;
	diff: string;
	host: string;
	players: number;
	max: number;
	updated: number;
}

/** Open online games waiting for players, for every puzzle. */
export class DuelLobby extends DurableObject<DuelEnv> {
	async update(room: Omit<LobbyRoom, 'updated'>): Promise<void> {
		const rooms = (await this.ctx.storage.get<Record<string, LobbyRoom>>('rooms')) ?? {};
		rooms[room.code] = { ...room, updated: Date.now() };
		await this.ctx.storage.put('rooms', rooms);
	}

	async remove(code: string): Promise<void> {
		const rooms = (await this.ctx.storage.get<Record<string, LobbyRoom>>('rooms')) ?? {};
		if (!rooms[code]) return;
		await this.ctx.storage.put(
			'rooms',
			Object.fromEntries(Object.entries(rooms).filter(([c]) => c !== code)),
		);
	}

	async list(game: string): Promise<LobbyRoom[]> {
		const rooms = (await this.ctx.storage.get<Record<string, LobbyRoom>>('rooms')) ?? {};
		// A room that vanished without saying goodbye drops out after a while.
		const fresh = Date.now() - 3 * 3600_000;
		const live = Object.values(rooms).filter((r) => r.updated > fresh);
		if (live.length < Object.keys(rooms).length)
			await this.ctx.storage.put('rooms', Object.fromEntries(live.map((r) => [r.code, r])));
		return live
			.filter((r) => r.game === game)
			.sort((a, b) => b.updated - a.updated)
			.slice(0, 30);
	}
}
