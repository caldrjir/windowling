import { expect, test, type Browser, type Page } from '@playwright/test';
import { GATE_STATE } from './gate';

// Online play on the puzzle shelf (Durable Objects in workerd): two players in separate
// browser contexts (each has its own player id) play chess and gomoku and race at sudoku.
test.use({ locale: 'cs-CZ' });

async function player(browser: Browser, nick: string) {
	const ctx = await browser.newContext({ storageState: GATE_STATE, locale: 'cs-CZ' });
	const page = await ctx.newPage();
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	await page.addInitScript((nick) => {
		const meta = JSON.parse(localStorage.getItem('gamecenter.puzzles') ?? '{}') as object;
		localStorage.setItem('gamecenter.puzzles', JSON.stringify({ ...meta, nick }));
	}, nick);
	return { page, errors, close: () => ctx.close() };
}

/** Creates an online game from the game's start screen and returns its code. */
async function create(page: Page, game: string) {
	await page.goto(`/games/${game}/index.html`);
	await page.locator('[data-k="online"]').click();
	await page.locator('#kCreate').click();
	await expect(page.locator('#kRoomCode')).toHaveText(/^[A-Z2-9]{5}$/);
	return (await page.locator('#kRoomCode').textContent()) ?? '';
}
// The game instance is briefly null while a round (re)opens.
const moves = (page: Page) =>
	page.evaluate('Kit._test.inst ? Kit._test.inst.getState().moves.length : -1') as Promise<number>;
const tap = (page: Page, square: number) =>
	page.locator(`.ch-sq[data-s="${square}"]`).dispatchEvent('pointerdown');
const result = (page: Page) => page.locator('#kModal:not([hidden]) .k-result h2');

test(
	'two players play online chess: moves, chat, draw, rematch, resign',
	{ tag: '@sachy' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'sachy');

		// Bob finds the game in the list of open games.
		await bob.page.goto('/games/sachy/index.html');
		await bob.page.locator('[data-k="online"]').click();
		await bob.page.locator(`.k-room[data-code="${code}"]`).click();
		await expect(ann.page.locator('.ch-sq')).toHaveCount(64);
		await expect(bob.page.locator('.ch-sq')).toHaveCount(64);
		await expect(ann.page.locator('.k-vs')).toContainText('Bob');

		// Ann (who created the game) has white: e2-e4, Bob answers e7-e5.
		await tap(ann.page, 85);
		await tap(ann.page, 65);
		await expect.poll(() => moves(bob.page)).toBe(1);
		await tap(bob.page, 35);
		await tap(bob.page, 55);
		await expect.poll(() => moves(ann.page)).toBe(2);

		// Chat.
		await bob.page.locator('#kChatBtn').click();
		await bob.page.locator('#kChatIn').fill('Ahoj Ann!');
		await bob.page.locator('#kChatIn').press('Enter');
		await expect(ann.page.locator('#kChatBtn sup')).toHaveText('1');

		// A reload rejoins the game with its moves.
		await ann.page.reload();
		await expect(ann.page.locator('.ch-sq')).toHaveCount(64);
		await expect.poll(() => moves(ann.page)).toBe(2);

		// Draw by agreement, then a rematch with the colours swapped.
		await ann.page.locator('#kDraw').click();
		await bob.page.locator('#kDraw.primary').click();
		await expect(result(ann.page)).toHaveText('Remíza');
		await expect(result(bob.page)).toHaveText('Remíza');
		await ann.page.locator('#kRematch').click();
		await bob.page.locator('#kRematch:not([disabled])').click();
		await expect(bob.page.locator('#kModal')).toBeHidden();
		await expect.poll(() => bob.page.evaluate('Kit._test.inst && Kit._test.inst.net.side')).toBe(1);
		await tap(bob.page, 85);
		await tap(bob.page, 65);
		await expect.poll(() => moves(ann.page)).toBe(1);
		await ann.page.locator('[data-t="resign"]').click();
		await expect(result(bob.page)).toHaveText('Výhra!');
		await expect(result(ann.page)).toHaveText('Prohra');
		const online = await bob.page.evaluate(
			() =>
				(JSON.parse(localStorage.getItem('sachy.save.v1') ?? '{}') as { stats: { online: object } })
					.stats.online,
		);
		expect(online).toMatchObject({ w: 1, l: 0, d: 1 });

		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'gomoku online: five in a row wins for one player and loses for the other',
	{ tag: '@piskvorky' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'piskvorky');
		// Joining by the shared link.
		await bob.page.goto(`/games/piskvorky/index.html?duel=${code}`);
		await expect(ann.page.locator('.gm-c')).toHaveCount(225);
		const stones = (page: Page) =>
			page.evaluate(
				'Kit._test.inst ? Kit._test.inst.getState().hist.length : -1',
			) as Promise<number>;
		for (let k = 0; k < 5; k++) {
			await ann.page.locator(`.gm-c[data-i="${7 * 15 + 3 + k}"]`).click();
			if (k === 4) break;
			await expect.poll(() => stones(bob.page)).toBe(2 * k + 1);
			await bob.page.locator(`.gm-c[data-i="${9 * 15 + 3 + k}"]`).click();
			await expect.poll(() => stones(ann.page)).toBe(2 * k + 2);
		}
		await expect(result(ann.page)).toHaveText('Výhra!');
		await expect(result(bob.page)).toHaveText('Prohra');
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'dama online: moves cross over and a resignation ends the game',
	{ tag: '@dama' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'dama');
		await bob.page.goto(`/games/dama/index.html?duel=${code}`);
		await expect(ann.page.locator('.dm-pc')).toHaveCount(24);
		await expect(bob.page.locator('.dm-pc')).toHaveCount(24);
		const count = (page: Page) =>
			page.evaluate(
				'Kit._test.inst ? Kit._test.inst._state().moves.length : -1',
			) as Promise<number>;
		// whoever is on the move plays the engine's choice; both boards must stay identical
		for (let k = 0; k < 6; k++) {
			const [a, b] = [ann.page, bob.page];
			const annMoves = (await a.evaluate(
				'(s => s.turn === s.me)(Kit._test.inst._state())',
			)) as boolean;
			await (annMoves ? a : b).evaluate('Kit._test.inst._move(Kit._test.inst._best())');
			await expect.poll(() => count(a)).toBe(k + 1);
			await expect.poll(() => count(b)).toBe(k + 1);
		}
		const board = (page: Page) =>
			page.evaluate('Kit._test.inst._state().b.join()') as Promise<string>;
		expect(await board(ann.page)).toEqual(await board(bob.page));
		await ann.page.locator('[data-t="resign"]').click();
		await expect(result(ann.page)).toHaveText('Prohra');
		await expect(result(bob.page)).toHaveText('Výhra!');
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'lode online: hidden fleets, shots answered by the defender, one side sinks the other',
	{ tag: '@lode' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'lode');
		await bob.page.goto(`/games/lode/index.html?duel=${code}`);
		for (const p of [ann.page, bob.page]) {
			await expect(p.locator('[data-b="ready"]')).toBeVisible();
			await p.evaluate('Kit._test.inst._ready()');
		}
		// whoever may fire takes the best shot until a fleet is gone
		for (let k = 0; k < 220; k++) {
			if ((await result(ann.page).count()) && (await result(bob.page).count())) break;
			for (const p of [ann.page, bob.page])
				await p.evaluate('Kit._test.inst && Kit._test.inst._fireBest()');
			await ann.page.waitForTimeout(60);
		}
		await expect(result(ann.page)).toHaveText(/Výhra!|Prohra/, { timeout: 20_000 });
		await expect(result(bob.page)).toHaveText(/Výhra!|Prohra/, { timeout: 20_000 });
		expect(await result(ann.page).textContent()).not.toEqual(await result(bob.page).textContent());
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'clovece online: both boards replay the same rolls and moves until someone is home',
	{ tag: '@clovece' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		// a whole game is played (its length depends on the dice), give it the time its result waits allow
		test.setTimeout(180_000);
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'clovece');
		await bob.page.goto(`/games/clovece/index.html?duel=${code}`);
		await expect(ann.page.locator('.cl-pc')).toHaveCount(8);
		await expect(bob.page.locator('.cl-pc')).toHaveCount(8);
		for (const p of [ann.page, bob.page])
			await p.evaluate('Kit._test.inst._speed(20); Kit._test.inst._auto(true)');
		await expect(result(ann.page)).toHaveText(/Výhra!|Prohra/, { timeout: 120_000 });
		await expect(result(bob.page)).toHaveText(/Výhra!|Prohra/, { timeout: 30_000 });
		expect(await result(ann.page).textContent()).not.toEqual(await result(bob.page).textContent());
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'osadnici online: both islands replay the same rolls, builds and robberies to 10 points',
	{ tag: '@osadnici' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		test.setTimeout(240_000);
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'osadnici');
		await bob.page.goto(`/games/osadnici/index.html?duel=${code}`);
		await expect(ann.page.locator('.os-board svg')).toBeVisible();
		await expect(bob.page.locator('.os-board svg')).toBeVisible();
		// Ann (who created the game) places the first settlement; Bob waits.
		await expect(ann.page.locator('.os-spot').first()).toBeAttached();
		await expect(bob.page.locator('.os-spot')).toHaveCount(0);
		for (const p of [ann.page, bob.page])
			await p.evaluate('Kit._test.inst._speed(30); Kit._test.inst._auto(true)');
		await expect(result(ann.page)).toHaveText(/Výhra!|Prohra/, { timeout: 200_000 });
		await expect(result(bob.page)).toHaveText(/Výhra!|Prohra/, { timeout: 30_000 });
		expect(await result(ann.page).textContent()).not.toEqual(await result(bob.page).textContent());
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'tanks online: both see the same shots, terrain and damage; a resignation ends it',
	{ tag: '@tanky' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'tanky');
		await bob.page.goto(`/games/tanky/index.html?duel=${code}`);
		await expect(ann.page.locator('.tk-board')).toBeVisible();
		await expect(bob.page.locator('.tk-board')).toBeVisible();
		type TkState = {
			active: number;
			phase: string;
			moves: number;
			tanks: { x: number; y: number; hp: number }[];
		};
		const state = (page: Page) =>
			page.evaluate('Kit._test.inst ? Kit._test.inst._state() : null') as Promise<TkState | null>;
		const shoot = async (page: Page, a: number, pw: number) => {
			await expect.poll(async () => (await state(page))?.phase).toBe('aim');
			await page.evaluate(`Kit._test.inst._aim(${a}, ${pw})`);
			await page.locator('.tk-fire').click();
		};
		// Ann created the game: she plays first with the left tank; Bob can't fire yet.
		await expect(bob.page.locator('.tk-fire')).toBeDisabled();
		await shoot(ann.page, 45, 72);
		await expect.poll(async () => (await state(bob.page))?.moves).toBe(1);
		await expect.poll(async () => (await state(bob.page))?.active).toBe(1);
		await shoot(bob.page, 135, 72);
		await expect.poll(async () => (await state(ann.page))?.moves).toBe(2);
		// After both shots the battlefield is the same on both screens.
		await expect.poll(async () => (await state(ann.page))?.phase).toBe('aim');
		await expect.poll(async () => (await state(bob.page))?.phase).toBe('aim');
		expect((await state(ann.page))?.tanks).toEqual((await state(bob.page))?.tanks);
		await ann.page.locator('[data-c="resign"]').click();
		await expect(result(bob.page)).toHaveText('Výhra!');
		await expect(result(ann.page)).toHaveText('Prohra');
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'worms online: the turn is replayed for the other player and both islands agree',
	{ tag: '@cervici' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		// two real-time turns (flight, explosions, falling worms) take ~20 s locally; give the test the
		// time its waits below allow instead of the 30 s default
		test.setTimeout(90_000);
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'cervici');
		await bob.page.goto(`/games/cervici/index.html?duel=${code}`);
		await expect(ann.page.locator('.cv-board')).toBeVisible();
		await expect(bob.page.locator('.cv-board')).toBeVisible();
		type CvState = {
			team: number;
			phase: string;
			moves: number;
			worms: { x: number; y: number; hp: number; dead: boolean }[];
		};
		const state = (page: Page) =>
			page.evaluate('Kit._test.inst ? Kit._test.inst._state() : null') as Promise<CvState | null>;
		const shoot = async (page: Page) => {
			await expect.poll(async () => (await state(page))?.phase, { timeout: 20_000 }).toBe('move');
			await page.evaluate('Kit._test.inst._aim(40, 0.55); Kit._test.inst._fire()');
		};
		// Ann plays first (blue team); Bob waits.
		await expect.poll(async () => (await state(bob.page))?.phase).toBe('remote');
		await shoot(ann.page);
		await expect.poll(async () => (await state(bob.page))?.moves, { timeout: 30_000 }).toBe(1);
		await shoot(bob.page);
		await expect.poll(async () => (await state(ann.page))?.moves, { timeout: 30_000 }).toBe(2);
		// After both turns every worm is in the same place with the same health on both screens.
		await expect.poll(async () => (await state(ann.page))?.phase, { timeout: 20_000 }).toBe('move');
		expect((await state(ann.page))?.worms).toEqual((await state(bob.page))?.worms);
		await ann.page.locator('[data-c="resign"]').click();
		await expect(result(bob.page)).toHaveText('Výhra!');
		await expect(result(ann.page)).toHaveText('Prohra');
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'a sudoku race: same puzzle for both, live progress and standings',
	{ tag: '@sudoku' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const ann = await player(browser, 'Ann');
		const bob = await player(browser, 'Bob');
		const code = await create(ann.page, 'sudoku');
		await bob.page.goto(`/games/sudoku/index.html?duel=${code}`);
		await expect(ann.page.locator('.k-plist li')).toHaveCount(2);
		await ann.page.locator('.k-chip[data-diff="easy"]').click();
		await ann.page.locator('#kStart').click();
		await expect(bob.page.locator('#kCount')).toBeVisible();
		await expect(ann.page.locator('.sd-grid')).toBeVisible({ timeout: 10_000 });
		await expect(bob.page.locator('.sd-grid')).toBeVisible({ timeout: 10_000 });

		// Both got the same puzzle.
		const givens = (page: Page) =>
			page.evaluate(() => [...document.querySelectorAll('.sd-c.given')].map((c) => c.textContent));
		expect(await givens(ann.page)).toEqual(await givens(bob.page));

		// Ann solves first; Bob sees her finish in the race bar.
		expect(await bob.page.evaluate('Kit._test.inst.progress()')).toBe(0);
		await ann.page.evaluate('Kit._test.inst._solve()');
		await expect(result(ann.page)).toHaveText('Vyřešeno!');
		await expect(bob.page.locator('.k-race .ok')).toContainText('Ann');
		await bob.page.evaluate('Kit._test.inst._solve()');
		await expect(result(ann.page)).toHaveText('Vítězství!');
		await expect(ann.page.locator('#kModal .k-stand li').first()).toContainText('Ann');
		await expect(ann.page.locator('#kNextRound')).toBeVisible();
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

// ── Live games: online only, 2-8 players, every act ordered and timed by the room ──

/** Ann creates a live game, Bob joins by link, Ann starts it once both are in. */
async function liveStart(browser: Browser, game: string, diff?: string) {
	const ann = await player(browser, 'Ann');
	const bob = await player(browser, 'Bob');
	const code = await create(ann.page, game);
	// Alone in the room the game cannot start.
	await expect(ann.page.locator('#kStart')).toBeDisabled();
	await bob.page.goto(`/games/${game}/index.html?duel=${code}`);
	await expect(ann.page.locator('.k-plist li')).toHaveCount(2);
	if (diff) await ann.page.locator(`.k-chip[data-diff="${diff}"]`).click();
	await ann.page.locator('#kStart').click();
	await expect(bob.page.locator('#kCount')).toBeVisible();
	return { ann, bob };
}
const state = (page: Page, expr: string) =>
	page.evaluate(`JSON.stringify(Kit._test.inst._state()${expr})`);

for (const game of [
	'postreh',
	'soucty',
	'paprsky',
	'stopy',
	'sumo',
	'hokej',
	'barvy',
	'souboj',
	'jadro',
	'panika',
	'lano',
	'basty',
	'kresli',
	'minigolf',
	'kuchyne',
	'vez',
	'saboter',
]) {
	test(`${game} is online only and opens on phones`, { tag: `@${game}` }, async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(error.message));
		await page.goto(`/games/${game}/index.html`);
		await expect(page.locator('.k-hero h1')).toBeVisible();
		await expect(page.locator('[data-k="free"], [data-k="daily"], [data-k="level"]')).toHaveCount(
			0,
		);
		await page.locator('[data-k="online"]').click();
		await expect(page.locator('#kCreate')).toBeVisible();
		expect(errors).toEqual([]);
	});
}

test(
	'postreh online: the first correct tap scores for everybody, a wrong one locks out',
	{ tag: '@postreh' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		test.setTimeout(90_000);
		const { ann, bob } = await liveStart(browser, 'postreh');
		await expect(ann.page.locator('.pr-t').first()).toBeVisible({ timeout: 10_000 });
		// Every round: Bob taps a wrong tile, Ann the right one.
		while (!(await result(ann.page).isVisible())) {
			const a = (await ann.page.evaluate('Kit._test.inst && Kit._test.inst._answer()')) as {
				r: number;
				i: number;
			} | null;
			if (a) {
				const n = await bob.page.locator('.pr-t').count();
				if (n)
					await bob.page.locator(`.pr-t[data-i="${(a.i + 1) % n}"]`).dispatchEvent('pointerdown');
				await ann.page.waitForTimeout(150);
				await ann.page
					.locator(`.pr-t[data-i="${a.i}"]`)
					.dispatchEvent('pointerdown')
					.catch(() => {});
			}
			await ann.page.waitForTimeout(250);
		}
		await expect(result(ann.page)).toHaveText('Vítězství!');
		await expect(result(bob.page)).toHaveText('Konec hry');
		expect(await state(ann.page, '.score')).toEqual(await state(bob.page, '.score'));
		await expect(ann.page.locator('#kModal .k-stand li').first()).toContainText('Ann');
		await expect(ann.page.locator('#kNextRound')).toBeVisible();
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'kresli online: the drawer picks and draws, a correct guess scores for both',
	{ tag: '@kresli' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		test.setTimeout(180_000);
		const { ann, bob } = await liveStart(browser, 'kresli');
		type Phase = { t: number; drawer: boolean; pick: number | null; end: number | null };
		const phase = (page: Page) =>
			page.evaluate('Kit._test.inst && Kit._test.inst._phase()') as Promise<Phase | null>;
		let drawn = -1;
		let checked = false;
		while (!(await result(ann.page).isVisible())) {
			for (const [me, other] of [
				[ann, bob],
				[bob, ann],
			] as const) {
				const p = await phase(me.page);
				if (!p || !p.drawer || p.end != null) continue;
				if (p.pick == null) {
					await me.page.locator('.kr-pick').first().click();
					continue;
				}
				if (drawn !== p.t) {
					// A finger stroke across the sheet reaches the other phone.
					drawn = p.t;
					const box = await me.page.locator('#krLive').boundingBox();
					if (!box) continue;
					await me.page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.3);
					await me.page.mouse.down();
					for (let i = 1; i <= 12; i++)
						await me.page.mouse.move(
							box.x + box.width * (0.2 + i * 0.05),
							box.y + box.height * (0.3 + (i % 3) * 0.1),
						);
					await me.page.mouse.up();
					await expect
						.poll(() => other.page.evaluate('Kit._test.inst._state().ink.length'))
						.toBeGreaterThan(0);
					continue;
				}
				const word = (await me.page.evaluate('Kit._test.inst._word()')) as string | null;
				if (!word) continue;
				const input = other.page.locator('#krIn');
				if (!checked) {
					checked = true;
					await input.fill('nesmysl');
					await input.press('Enter');
					await expect(me.page.locator('.kr-feed p').last()).toContainText('nesmysl');
				}
				await input.fill(word.toUpperCase());
				await input.press('Enter');
				await expect(other.page.locator('.kr-reveal')).toBeVisible();
			}
			await ann.page.waitForTimeout(200);
		}
		await expect(result(bob.page)).toBeVisible();
		expect(await state(ann.page, '.score')).toEqual(await state(bob.page, '.score'));
		expect(Number(await state(ann.page, '.gallery.length'))).toBe(6);
		await expect(ann.page.locator('.kr-gallery canvas')).toHaveCount(6);
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'soucty online: one shared board, a contested path goes to whoever was first',
	{ tag: '@soucty' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const { ann, bob } = await liveStart(browser, 'soucty');
		await expect(ann.page.locator('.sc-c').first()).toBeVisible({ timeout: 10_000 });
		await expect(bob.page.locator('.sc-c').first()).toBeVisible({ timeout: 10_000 });
		expect(await state(ann.page, '.cols')).toEqual(await state(bob.page, '.cols'));
		// Both send the same path at once: the room orders them, only the first one counts.
		for (let k = 0; k < 3; k++) {
			const mv = (await ann.page.evaluate('Kit._test.inst._move()')) as string;
			// The room drops acts closer than 25 ms from one player (no human swipes faster).
			await ann.page.waitForTimeout(100);
			await Promise.all([
				ann.page.evaluate(`Kit._test.inst.net.send(${JSON.stringify(mv)})`),
				bob.page.evaluate(`Kit._test.inst.net.send(${JSON.stringify(mv)})`),
			]);
			await expect
				.poll(async () => {
					const s = JSON.parse(await state(ann.page, '.score')) as Record<string, number>;
					return Object.values(s).reduce((a, b) => a + b, 0);
				})
				.toBe((k + 1) * 4);
		}
		await expect.poll(() => state(bob.page, '.cols')).toEqual(await state(ann.page, '.cols'));
		expect(await state(ann.page, '.score')).toEqual(await state(bob.page, '.score'));
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'vez online: players take turns, the tower comes out the same for both',
	{ tag: '@vez' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		test.setTimeout(90_000);
		const { ann, bob } = await liveStart(browser, 'vez');
		await expect(ann.page.locator('#vzCv')).toBeVisible({ timeout: 10_000 });
		for (let k = 0; k < 4; k++) {
			// Exactly one player may drop; the other one's button is off.
			let turn: Page | null = null;
			await expect
				.poll(
					async () => {
						const a = await ann.page.locator('#vzDrop').isEnabled();
						const b = await bob.page.locator('#vzDrop').isEnabled();
						turn = a && !b ? ann.page : b && !a ? bob.page : null;
						return !!turn;
					},
					{ timeout: 15_000 },
				)
				.toBe(true);
			const p = turn as unknown as Page;
			// Drag the block a little, rotate it, drop it.
			const box = await p.locator('#vzStage').boundingBox();
			if (box) {
				const stage = p.locator('#vzStage');
				const y = box.y + box.height / 2;
				const x = box.x + box.width / 2;
				await stage.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
				await stage.dispatchEvent('pointermove', {
					pointerId: 1,
					clientX: x + (k % 2 ? 8 : -8),
					clientY: y,
				});
				await stage.dispatchEvent('pointerup', { pointerId: 1, clientX: x, clientY: y });
			}
			if (k === 2) await p.locator('#vzRotR').click();
			await p.locator('#vzDrop').click();
			await expect.poll(() => state(ann.page, '.np'), { timeout: 10_000 }).toBe(String(k + 1));
			await expect.poll(() => state(bob.page, '.np'), { timeout: 10_000 }).toBe(String(k + 1));
		}
		expect(await ann.page.evaluate('Kit._test.inst._hash()')).toBe(
			await bob.page.evaluate('Kit._test.inst._hash()'),
		);
		expect(await state(ann.page, '.score')).toEqual(await state(bob.page, '.score'));
		expect(await state(ann.page, '.desync')).toBe('false');
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

test(
	'paprsky online: each player turns only their own mirrors, the team clears a board',
	{ tag: '@paprsky' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		const { ann, bob } = await liveStart(browser, 'paprsky');
		await expect(ann.page.locator('.pp-m').first()).toBeVisible({ timeout: 10_000 });
		// Ann cannot turn Bob's mirrors.
		const theirs = ann.page.locator('.pp-m:not(.mine)').first();
		const before = await state(ann.page, '.o');
		await theirs.dispatchEvent('pointerdown');
		await expect(ann.page.locator('.k-toast')).toContainText('otáčí');
		expect(await state(ann.page, '.o')).toBe(before);
		// Each turns their own mirrors into the solution until the board is cleared (the beam
		// may hit every crystal before all mirrors match the stored solution).
		for (let i = 0; i < 40 && (await state(ann.page, '.b')) === '0'; i++) {
			for (const p of [ann.page, bob.page]) {
				const todo = (await p.evaluate('Kit._test.inst._todo()')) as string[];
				const k = todo[0]?.split('.')[2];
				if (k && todo[0]?.startsWith('t.0.'))
					await p
						.locator(`.pp-m[data-k="${k}"]`)
						.dispatchEvent('pointerdown', {}, { timeout: 2000 })
						.catch(() => {});
			}
			await ann.page.waitForTimeout(150);
		}
		await expect(ann.page.locator('#ppSolved')).toHaveText('1');
		await expect(bob.page.locator('#ppSolved')).toHaveText('1');
		// Skipping needs both votes.
		await ann.page.locator('#ppSkip').click();
		await expect(bob.page.locator('#ppSkip')).toContainText('1/2');
		await bob.page.locator('#ppSkip').click();
		await expect.poll(() => state(ann.page, '.b')).toBe('2');
		expect(await state(ann.page, '.o')).toEqual(await state(bob.page, '.o'));
		expect([...ann.errors, ...bob.errors]).toEqual([]);
		await ann.close();
		await bob.close();
	},
);

// Action games: inputs stream through the room; each phone's state must equal a clean replay of the log.
type Box = { x: number; y: number; width: number; height: number };
const ACTION: [string, string, (p: Page, b: Box) => Promise<void>][] = [
	[
		'minigolf',
		'both pull back and putt',
		async (p, b) => {
			const w = p.locator('.ka-wrap');
			const x = b.x + b.width / 2;
			const y = b.y + b.height / 2;
			await w.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: x + 10, clientY: y + 60 });
			await w.dispatchEvent('pointerup', { pointerId: 1, clientX: x + 10, clientY: y + 60 });
		},
	],
	[
		'basty',
		'each builds a tower with two taps',
		async (p) => {
			const me = (await p.evaluate('Kit._test.inst._game.me')) as number;
			const at = (await p.evaluate(`Kit._test.inst._tileAt(${me * 9 + 4})`)) as {
				x: number;
				y: number;
			};
			const cv = p.locator('.ka-canvas');
			await cv.dispatchEvent('pointerdown', { clientX: at.x, clientY: at.y });
			await cv.dispatchEvent('pointerup', { clientX: at.x, clientY: at.y });
			const build = p.locator('.bs-pop button[data-op="b"]:not([disabled])').first();
			await build.click();
			await build.click();
			await expect(p.locator('.bs-pop')).toBeHidden();
		},
	],
	[
		'kuchyne',
		'each taps a crate and drags the item down to a teammate',
		async (p) => {
			// the shift starts after a short intro
			await p.waitForFunction('Kit._test.inst._state().ph === 1', null, { timeout: 10_000 });
			const S = (await p.evaluate(
				'(() => { const S = Kit._test.inst._state(), z = Kit._test.inst._view(); return { z, g: Array.from(S.ct.slice(z * 12, z * 12 + 12)).map((c) => String.fromCharCode(c)).join(""), n: S.n }; })()',
			)) as { z: number; g: string; n: number };
			const crate = [...S.g].findIndex((ch) => ch >= '0' && ch <= '7');
			const c = p.locator('.ka-canvas');
			const at = (await p.evaluate(`Kit._test.inst._cellAt(${crate})`)) as { x: number; y: number };
			await c.dispatchEvent('pointerdown', { pointerId: 1, clientX: at.x, clientY: at.y });
			await c.dispatchEvent('pointerup', { pointerId: 1, clientX: at.x, clientY: at.y });
			await p.waitForTimeout(300);
			const other = (S.z + 1) % S.n;
			const to = (await p.evaluate(`Kit._test.inst._portalAt(${other})`)) as {
				x: number;
				y: number;
			};
			await c.dispatchEvent('pointerdown', { pointerId: 2, clientX: at.x, clientY: at.y });
			for (let i = 1; i <= 4; i++) {
				await c.dispatchEvent('pointermove', {
					pointerId: 2,
					clientX: at.x + ((to.x - at.x) * i) / 4,
					clientY: at.y + ((to.y - at.y) * i) / 4,
				});
				await p.waitForTimeout(60);
			}
			await c.dispatchEvent('pointerup', { pointerId: 2, clientX: to.x, clientY: to.y });
		},
	],
	[
		'stopy',
		'Ann holds the left half, Bob the right one',
		async (p, b) => {
			const x = b.x + b.width * (Math.random() < 0.5 ? 0.1 : 0.9);
			await p
				.locator('.ka-wrap')
				.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: b.y + b.height / 2 });
			await p.waitForTimeout(500);
			await p.locator('.ka-wrap').dispatchEvent('pointerup', { pointerId: 1 });
		},
	],
	[
		'sumo',
		'both pull the slingshot and launch',
		async (p, b) => {
			const w = p.locator('.ka-wrap');
			const x = b.x + b.width / 2;
			const y = b.y + b.height / 2;
			await w.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: x + 60, clientY: y + 40 });
			await w.dispatchEvent('pointerup', { pointerId: 1, clientX: x + 60, clientY: y + 40 });
		},
	],
	[
		'lano',
		'both climbers jump with the slingshot',
		async (p, b) => {
			const w = p.locator('.ka-wrap');
			const x = b.x + b.width / 2;
			const y = b.y + b.height / 2;
			await w.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: x + 20, clientY: y + 70 });
			await w.dispatchEvent('pointerup', { pointerId: 1, clientX: x + 20, clientY: y + 70 });
		},
	],
	[
		'panika',
		'both flip the controls on their own panels',
		async (p) => {
			for (const b of await p.locator('.pn-grid button').all()) {
				await b.dispatchEvent('pointerdown', { pointerId: 1 });
				await p.waitForTimeout(80);
			}
		},
	],
	[
		'jadro',
		'both turn their shields around the core',
		async (p, b) => {
			const c = p.locator('.ka-canvas');
			const x = b.x + b.width / 2;
			const y = b.y + b.width / 2;
			await c.dispatchEvent('pointerdown', { pointerId: 1, clientX: x + 60, clientY: y });
			for (let i = 1; i <= 4; i++) {
				await c.dispatchEvent('pointermove', {
					pointerId: 1,
					clientX: x + 60 - i * 15,
					clientY: y + i * 15,
				});
				await p.waitForTimeout(90);
			}
			await c.dispatchEvent('pointerup', { pointerId: 1 });
		},
	],
	[
		'souboj',
		'both drive with the left thumb and fire with the right one',
		async (p, b) => {
			const w = p.locator('.ka-wrap');
			const y = b.y + b.height / 2;
			const lx = b.x + b.width * 0.25;
			const rx = b.x + b.width * 0.75;
			await w.dispatchEvent('pointerdown', { pointerId: 1, clientX: lx, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: lx + 40, clientY: y });
			await w.dispatchEvent('pointerdown', { pointerId: 2, clientX: rx, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 2, clientX: rx, clientY: y + 40 });
			await p.waitForTimeout(500);
			await w.dispatchEvent('pointerup', { pointerId: 2 });
			await w.dispatchEvent('pointerup', { pointerId: 1 });
		},
	],
	[
		'barvy',
		'both roll with the thumb stick',
		async (p, b) => {
			const w = p.locator('.ka-wrap');
			const x = b.x + b.width / 2;
			const y = b.y + b.height / 2;
			await w.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: x + 40, clientY: y + 10 });
			await p.waitForTimeout(400);
			await w.dispatchEvent('pointermove', { pointerId: 1, clientX: x - 10, clientY: y - 45 });
			await p.waitForTimeout(400);
			await w.dispatchEvent('pointerup', { pointerId: 1 });
		},
	],
	[
		'hokej',
		'both drag their paddles',
		async (p, b) => {
			const c = p.locator('.ka-canvas');
			const x = b.x + b.width / 2;
			const y = b.y + b.height * 0.8;
			await c.dispatchEvent('pointerdown', { pointerId: 1, clientX: x, clientY: y });
			for (let i = 1; i <= 4; i++) {
				await c.dispatchEvent('pointermove', {
					pointerId: 1,
					clientX: x + i * 12,
					clientY: y - i * 10,
				});
				await p.waitForTimeout(90);
			}
			await c.dispatchEvent('pointerup', { pointerId: 1 });
		},
	],
];
for (const [game, what, play] of ACTION) {
	test(
		`${game} online: ${what}; every phone simulates the same match`,
		{ tag: `@${game}` },
		async ({ browser }, info) => {
			test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
			const { ann, bob } = await liveStart(browser, game);
			await expect(ann.page.locator('.ka-canvas, .pn-grid').first()).toBeVisible({
				timeout: 10_000,
			});
			const box = await ann.page.locator('.ka-wrap, .pn-grid').first().boundingBox();
			if (!box) throw new Error('no board');
			// after the round countdown
			await ann.page.waitForTimeout(2700);
			await Promise.all([play(ann.page, box), play(bob.page, box)]);
			await ann.page.waitForTimeout(800);
			const acts = (p: Page) => p.evaluate('Kit._test.online.acts.map((a) => a.id + a.a).join()');
			expect(await acts(ann.page)).toEqual(await acts(bob.page));
			expect((await acts(ann.page)).split(',').length).toBeGreaterThanOrEqual(2);
			expect(await ann.page.evaluate('Kit._test.inst._consistent()')).toBeGreaterThan(0);
			expect(await bob.page.evaluate('Kit._test.inst._consistent()')).toBeGreaterThan(0);
			expect([...ann.errors, ...bob.errors]).toEqual([]);
			await ann.close();
			await bob.close();
		},
	);
}

test(
	'saboter online: secret roles, a sabotaged station, the saboteur voted out',
	{ tag: '@saboter' },
	async ({ browser }, info) => {
		test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
		test.setTimeout(150_000);
		const names = ['Ann', 'Bob', 'Cid', 'Dan'];
		const ps = await Promise.all(names.map((n) => player(browser, n)));
		const [ann] = ps;
		if (!ann) throw new Error('no players');
		const code = await create(ann.page, 'saboter');
		for (const p of ps.slice(1)) await p.page.goto(`/games/saboter/index.html?duel=${code}`);
		await expect(ann.page.locator('.k-plist li')).toHaveCount(4);
		await ann.page.locator('#kStart').click();
		const role = (p: Page) =>
			p.evaluate('Kit._test.inst && Kit._test.inst.net && Kit._test.inst.net.role') as Promise<{
				card: number;
				team: number;
				mates: string[];
			} | null>;
		for (const p of ps) await expect.poll(() => role(p.page), { timeout: 15_000 }).not.toBeNull();
		const roles = await Promise.all(ps.map((p) => role(p.page)));
		// one saboteur among four; nobody else learns who, and nothing public tells
		expect(roles.filter((r) => r && r.card < r.team)).toHaveLength(1);
		expect(roles.every((r) => r && r.team === 1 && r.mates.length === 0)).toBe(true);
		const sabIndex = roles.findIndex((r) => r && r.card < r.team);
		const sab = ps[sabIndex];
		if (!sab) throw new Error('no saboteur');
		const sabId = (await sab.page.evaluate('Kit._test.online.me')) as string;
		const pub = (await ann.page.evaluate(
			'JSON.stringify([Kit._test.online.round, Kit._test.online.acts, Kit._test.online.meta])',
		)) as string;
		expect(pub).not.toMatch(/card|cards|mates/);

		// The shift: everybody does two tasks, the saboteur arms the sabotage.
		const phase = (p: Page) => p.evaluate('Kit._test.inst._phase()') as Promise<string>;
		for (const p of ps) await expect.poll(() => phase(p.page), { timeout: 20_000 }).toBe('tasks');
		await expect(sab.page.locator('#sbSab')).toBeVisible();
		for (const p of ps) if (p !== sab) await expect(p.page.locator('#sbSab')).toBeHidden();
		await sab.page.locator('#sbSabBtn').click();
		await expect(sab.page.locator('#sbSabBtn.on')).toBeVisible();
		// a real touch task: flip every breaker / or whatever comes, then the rest by the test hook
		for (const p of ps) {
			for (let k = 0; k < 2; k++) {
				expect(await p.page.evaluate('Kit._test.inst._finishTask()')).toBe(true);
				await p.page.waitForTimeout(80);
			}
		}
		// The report: exactly the saboteur's station failed, the hull took one hit.
		for (const p of ps) await expect.poll(() => phase(p.page), { timeout: 40_000 }).toBe('report');
		const st = (p: Page) =>
			p.evaluate(
				'JSON.stringify((({ hull, st }) => ({ hull, s: st.stations.map((s) => [s.ids, s.sab, s.bad]) }))(Kit._test.inst._state()))',
			) as Promise<string>;
		const s0 = await st(ann.page);
		for (const p of ps.slice(1)) expect(await st(p.page)).toEqual(s0);
		const rep = JSON.parse(s0) as { hull: number; s: [string[], number, boolean][] };
		expect(rep.hull).toBe(2);
		expect(rep.s.filter(([, x]) => x === 1).map(([ids]) => ids.includes(sabId))).toEqual([true]);
		await expect(ann.page.locator('.sb-report .sb-st.bad')).toHaveCount(1);

		// The meeting: all vote the saboteur out; the room reveals the role and the crew wins.
		for (const p of ps) await expect.poll(() => phase(p.page), { timeout: 20_000 }).toBe('meet');
		for (const p of ps) {
			await p.page.evaluate(`Kit._test.inst._vote(${JSON.stringify(sabId)})`);
			await p.page.waitForTimeout(60);
		}
		for (const p of ps)
			await expect(result(p.page)).toHaveText(p === sab ? 'Konec hry' : 'Vítězství!', {
				timeout: 30_000,
			});
		// once most players report the end, every card is shown
		await expect(ann.page.locator('#kModal .sb-modal-reveal')).toContainText(
			names[sabIndex] ?? '?',
			{ timeout: 15_000 },
		);
		expect(ps.flatMap((p) => p.errors)).toEqual([]);
		for (const p of ps) await p.close();
	},
);

test('online games reject bad requests', async ({ request }, info) => {
	test.skip(info.project.name !== 'desktop-chromium', 'one run is enough for the server');
	expect(
		(await request.post('/api/duel/rooms', { data: { game: 'sachy', kind: 'solo' } })).status(),
	).toBe(400);
	expect((await request.get('/api/duel/rooms')).status()).toBe(400);
	expect((await request.get('/api/duel/rooms/ZZZZZ')).status()).toBe(404);
	expect((await request.get('/api/duel/rooms/nope')).status()).toBe(404);
	const crossSite = await request.post('/api/duel/rooms', {
		data: { game: 'sachy', kind: 'turn', diff: 'online' },
		headers: { origin: 'https://evil.example' },
	});
	expect(crossSite.status()).toBe(403);
});
