import { describe, expect, it } from 'vitest';
import {
	cleanNick,
	deal,
	openBox,
	sealValue,
	CODE_RE,
	makeCode,
	parseClientMessage,
	parseCreate,
	parseGame,
	seatToMove,
	standings,
} from './protocol';

const msg = (m: unknown) => parseClientMessage(JSON.stringify(m));
const PID = 'abcdefABCDEF123456';

describe('duel protocol', () => {
	it('accepts live acts and refuses room-only ones', () => {
		expect(msg({ t: 'act', a: '3.7' })).toEqual({ t: 'act', a: '3.7' });
		expect(msg({ t: 'act', a: 'x'.repeat(120) })).not.toBeNull();
		expect(msg({ t: 'act', a: 'x'.repeat(121) })).toBeNull();
		expect(msg({ t: 'act', a: '~off' })).toBeNull();
		expect(msg({ t: 'act', a: '' })).toBeNull();
		expect(parseCreate({ game: 'postreh', kind: 'live', diff: 'normal' })).toMatchObject({
			kind: 'live',
			max: 8,
		});
		expect(
			parseCreate({ game: 'hokej', kind: 'live', diff: 'normal', max: 2, fast: true }),
		).toMatchObject({ max: 2, fast: true });
		expect(parseCreate({ game: 'hokej', kind: 'live', diff: 'normal', max: 12 })?.max).toBe(8);
		expect(parseCreate({ game: 'sachy', kind: 'turn', diff: 'online', max: 2 })?.max).toBe(
			undefined,
		);
	});

	it('keeps secret rooms secret', () => {
		expect(msg({ t: 'seal', box: 's3k1', v: 'x' })).toEqual({ t: 'seal', box: 's3k1', v: 'x' });
		expect(msg({ t: 'seal', box: 's3.k1', v: 'x' })).toBeNull();
		expect(msg({ t: 'seal', box: 's3', v: 'o,x' })).toBeNull();
		expect(msg({ t: 'open', box: 'v2' })).toEqual({ t: 'open', box: 'v2' });
		const sizes = [0, 0, 0, 1, 1, 1, 1, 2, 2];
		expect(
			parseCreate({ game: 'saboter', kind: 'live', diff: 'normal', secret: sizes })?.secret,
		).toEqual(sizes);
		// a team of half the table or more is refused
		expect(
			parseCreate({
				game: 'saboter',
				kind: 'live',
				diff: 'normal',
				secret: [0, 1, 1, 1, 1, 1, 1, 1, 1],
			})?.secret,
		).toBeUndefined();
		expect(sealValue('x', true)).toBe('x');
		expect(sealValue('x', false)).toBe('o');
		expect(sealValue('o', true)).toBe('o');
		const cards = deal(['a', 'b', 'c', 'd'], Math.random);
		expect(Object.values(cards).sort()).toEqual([0, 1, 2, 3]);
	});

	it('opens boxes without telling who sealed what', () => {
		expect(openBox('s1k0', { zz: 'o', aa: 'x', mm: 'o' }, 5, () => true)).toEqual({
			list: 'o,o,x',
			out: null,
		});
		const votes = { a: 'c', b: 'c', c: 'skip', d: 'c' };
		expect(openBox('v1', votes, 4, (id) => id !== 'skip')).toEqual({
			list: 'a:c,b:c,c:skip,d:c',
			out: 'c',
		});
		// a majority of the players still in the game, not of the votes cast
		expect(openBox('v1', { a: 'c', b: 'c' }, 4, () => true).out).toBeNull();
		expect(
			openBox('v1', { a: 'skip', b: 'skip', c: 'skip' }, 3, (id) => id !== 'skip').out,
		).toBeNull();
	});

	it('makes readable room codes', () => {
		for (let i = 0; i < 50; i++) expect(makeCode()).toMatch(CODE_RE);
		expect(CODE_RE.test('AB1O0')).toBe(false);
	});

	it('cleans nicknames', () => {
		expect(cleanNick('  Ája\u0000  ze   hvězd ')).toBe('Ája ze hvězd');
		expect(cleanNick('')).toBe('Hvězdář');
	});

	it('accepts valid messages and bounds them', () => {
		expect(msg({ t: 'hello', pid: PID, nick: 'Ann' })).toEqual({
			t: 'hello',
			pid: PID,
			nick: 'Ann',
		});
		expect(msg({ t: 'move', n: 3, m: '85-65-0' })).toEqual({ t: 'move', n: 3, m: '85-65-0' });
		// Tanks: position, aim and up to three impact points.
		const shot = '120:45,80,2:600,310;610,300;-';
		expect(msg({ t: 'move', n: 0, m: shot })).toEqual({ t: 'move', n: 0, m: shot });
		expect(msg({ t: 'move', n: 0, m: 'x'.repeat(320) })).not.toBeNull();
		expect(msg({ t: 'move', n: 0, m: 'x'.repeat(321) })).toBeNull();
		expect(msg({ t: 'end', winner: -1, why: 'stalemate' })).toEqual({
			t: 'end',
			winner: -1,
			why: 'stalemate',
		});
		expect(msg({ t: 'resign', extra: 1 })).toEqual({ t: 'resign' });
		expect(msg({ t: 'start', diff: 'hard' })).toEqual({ t: 'start', diff: 'hard' });
		expect(msg({ t: 'start' })).toEqual({ t: 'start', diff: null });
		expect(msg({ t: 'prog', p: 0.5 })).toEqual({ t: 'prog', p: 0.5 });
		expect(msg({ t: 'done', ok: true, mistakes: 2 })).toEqual({
			t: 'done',
			ok: true,
			mistakes: 2,
			score: null,
		});
		expect(msg({ t: 'done', ok: 'yes', score: 1200 })).toEqual({
			t: 'done',
			ok: false,
			mistakes: 0,
			score: 1200,
		});
	});

	it('rejects malformed messages', () => {
		expect(parseClientMessage('nope')).toBeNull();
		expect(parseClientMessage('x'.repeat(2000))).toBeNull();
		expect(msg({ t: 'hello', pid: 'short', nick: 'A' })).toBeNull();
		expect(msg({ t: 'move', n: -1, m: 'e4' })).toBeNull();
		expect(msg({ t: 'move', n: 1, m: '<script>' })).toBeNull();
		expect(msg({ t: 'end', winner: 2, why: 'mate' })).toBeNull();
		expect(msg({ t: 'prog', p: 1.5 })).toBeNull();
		expect(msg({ t: 'chat', text: '   ' })).toBeNull();
		expect(msg({ t: 'teleport' })).toBeNull();
	});

	it('validates new rooms', () => {
		expect(parseCreate({ game: 'sachy', kind: 'turn', diff: 'online', nick: 'Eva' })).toEqual({
			game: 'sachy',
			kind: 'turn',
			diff: 'online',
			host: 'Eva',
			open: true,
		});
		expect(parseCreate({ game: 'sudoku', kind: 'race', diff: 'easy', open: false })?.open).toBe(
			false,
		);
		expect(parseCreate({ game: 'sudoku', kind: 'solo', diff: 'easy' })).toBeNull();
		expect(parseCreate({ game: '../x', kind: 'race', diff: 'easy' })).toBeNull();
		expect(parseGame('piskvorky')).toBe('piskvorky');
		expect(parseGame(null)).toBeNull();
	});

	it('swaps who moves first every round', () => {
		expect([0, 1, 2].map((n) => seatToMove(0, n))).toEqual([0, 1, 0]);
		expect([0, 1, 2].map((n) => seatToMove(1, n))).toEqual([1, 0, 1]);
	});

	it('ranks a race: solved by time, then progress, then the ones who are out', () => {
		expect(
			standings({
				out: { p: 0.9, time: 50, ok: false },
				slow: { p: 1, time: 900, ok: true },
				fast: { p: 1, time: 300, ok: true },
				half: { p: 0.5 },
				most: { p: 0.8 },
			}),
		).toEqual(['fast', 'slow', 'most', 'half', 'out']);
	});
});
