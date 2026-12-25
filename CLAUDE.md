# CLAUDE.md

Guidance for Claude Code (and humans) working in this repository.
Read `docs/product.md` and `docs/architecture.md` before larger changes.

## What this is

**Windowling Game Center** (<https://windowling.com>) is a web game hub: a library of browser
games with a shared shell, language switch, per-game stats and Google sign-in. The library
holds two shelves: action games (**VOIDBORN**, **STARSPIRE**, **DRIFTWOOD** with multiplayer worlds, **HOLLOW SUN** – an isometric ARPG on PlayCanvas, Act I of its Game Design Bible) and
**Puzzles** (Sudoku, Nonograms, Kakuro, Pulsar falling blocks, Fúze/2048, Miny,
Omalovánky colour by number, Mahjong, Skládačka jigsaw, Šachy chess, Piškvorky gomoku, Sokoban, Clickomania, Rybky à la Fish Fillets, Mlsoun maze chase à la Pac-Man, Had snake, Skokan à la Doodle Jump, Vlak à la the Czech classic Vlak (train), Bombarďák à la Bomberman, Dáma (Czech draughts, online for two), Lodě battleship (online for two), Člověče, nezlob se (online for two), Osadníci settlers à la Catan (online for two), Tanky two-player artillery, Červíci worms war, and the online-only party games for 2-8 phones Postřeh reflex,
Součty shared number board, Paprsky co-op lasers, Kresli a hádej draw and guess, and the real-time action games Světelné stopy light trails, Sumo aréna, Vzdušný hokej air hockey, Barevná bitva paint battle, Tankový souboj maze tanks and the co-op Obrana jádra core defence, Panika na lodi shouted ship panels, Dva na laně rope climbing for two, the tower defence Bašty, Minigolf, everyone on the same hole at once, the co-op Bláznivá kuchyně, one kitchen split across phones, the turn-based physics stacker Věž z kostek for 2-4 and the hidden-traitor game Sabotér for 4-8) built on a shared puzzle kit, plus Vesnička, an idle village game of its own (no kit). A second header tab, Game wikis, lists guide pages for games we play with friends (Gray Zone Warfare). Later games will store progress in Postgres.

(Until v0.x the repo held a life simulation; it was removed in the Game Center rewrite.
Its history is in git and `CHANGELOG.md`.)

## Product principles

1. **The hub is a launcher, not a game.** It lists games, shows their stats, starts them.
2. **Games are self-contained.** A game owns its logic, balance and save format; the hub
   never changes them. A game is a static page under `apps/web/static/games/<id>/`.
3. **Shared browser contract.** `gamecenter.lang` (`cs` / `en`) is shared by hub and games;
   each game writes `gamecenter.stats.<id>` (`playTime`, `lastPlayed`, `progress`, `stats`).
   Never rename these keys or a game's own save key (`voidborn.save.v1`, `starspire.save.v1`, `driftwood.save.v1`).
4. **Secrets never reach the browser.** DB credentials and OAuth secrets live only in
   `$lib/server` and Worker env. Anything a game needs from the DB goes through a server route.
5. **Signing in is optional.** Everything works anonymously; Google sign-in adds an account,
   a nickname and cloud saves (the games' localStorage keys, synced by `static/games/sync.js`).

## Engineering principles

- Strict TypeScript everywhere. No `any`, no non-null assertions in production code.
  (Game code in `static/games` is plain JS shipped as-is and is excluded from lint/format.)
- Simple architecture, explicit package boundaries, no premature abstractions or microservices.
- No vendor lock-in without a good reason (plain Postgres, standard OAuth, portable code).
- Every schema change ships with a Drizzle migration (`pnpm db:generate`). CI fails on drift.
- No secrets in the repo. Ever. Use `.env` locally, GitHub `production` environment in production.
- Test critical logic: data access, auth, server routes, the hub's contract with games (E2E).
- Implement only the current iteration (`docs/iterations.md`), but don't block future ones
  (accounts with cloud saves, multiplayer via Durable Objects).

## Repository map

```
apps/web                       SvelteKit app: hub UI, auth, server routes, PWA shell
apps/web/src/lib/games         Game catalogue (registry.ts) - one entry per game
apps/web/src/lib/hub           Hub stylesheet
apps/web/src/lib/server        Server-only code: env, auth, DB access (never imported by the client)
apps/web/src/worker            Worker entry: site gate, DRIFTWOOD multiplayer and online puzzles (Durable Objects)
apps/web/static/games/<id>     The games themselves (static HTML/CSS/JS)
apps/web/static/games/puzzle-kit  Shared shell for puzzle games: daily puzzle, streaks, Star Path, quests, themes
apps/web/static/wiki/<id>      Game wikis: guide pages for games we play with friends (listed in src/lib/wikis.ts)
packages/database              Drizzle schema, migrations, client. The ONLY place with SQL.
docs/                          Product, architecture, iterations, development
docker/                        Local infrastructure (Postgres init scripts)
```

- `apps/web` must not import `drizzle-orm`/`postgres` directly - use `@windowling/database`
  (enforced by ESLint `no-restricted-imports`).
- SvelteKit refuses to bundle `$lib/server` into client code - keep secrets there.

## Adding a game

1. Put the game in `apps/web/static/games/<id>/` (it may link back with `../../index.html`,
   which redirects to `/`).
   Load `<script src="../presence.js"></script>` so the hub can count its players, and
   `<script src="../sync.js"></script>` as the first script in `<head>` (cloud saves), followed by
   `<script src="../music.js"></script>` (background music: a game with music of its own mutes it
   while `GCMusic.gameMusic` is false and keeps its sound effects; other games get a generated playlist) and
   `<script src="../fullscreen.js"></script>` (full screen: puzzle-kit games get a top-bar button, other games
   put a `data-gcfull` button in their settings). Save to
   `<id>.save.v1` / `gamecenter.stats.<id>` so the progress follows a signed-in player.
2. Add an entry to `GAMES` in `apps/web/src/lib/games/registry.ts` (texts in cs + en, `path`,
   `statsKey`, cover colours).
3. Make it playable on phones (touch input, small screens) - or, for mouse + keyboard games,
   set `desktopOnly: true` and load `js/desktop-only.js`-style redirect (see DRIFTWOOD) - and extend `apps/web/e2e/app.test.ts`
   so it launches without page errors (desktop and mobile projects). Tag the game's tests with
   `{ tag: '@<id>' }`: CI then runs only them for a PR that changes just the game.
4. If it loads anything external, update the CSP in `apps/web/svelte.config.js`.

A **puzzle game** loads `../puzzle-kit/kit.js` + `kit.css` and calls `Kit.game({ id, title, diffs,
generate(seed, diff), create(el, puzzle, saved, api), rules })`; its catalogue entry goes in
`apps/web/src/lib/games/puzzles.ts` (`group: 'puzzle'` and a library `category`). Generators must be deterministic from the
seed (daily puzzles and Path levels are the same for everyone) and give a unique solution; test
them in Node before shipping. Add it to `apps/web/e2e/puzzles.test.ts`. For online play add
`online: { kind: 'race' }` and an instance `progress()` (0..1), or `kind: 'turn'` and play
through `opts.net` (see `docs/architecture.md`, Online puzzles). A game played only online with
2-8 people sets `onlineOnly: true, online: { kind: 'live', min, coop? }`, loads
`../puzzle-kit/live.js` and runs as a pure function of the room's act log (`KitLive.run`); a real-time
action game adds `fast: true, max` and runs an integer-only 30 Hz simulation with rollback
(`../puzzle-kit/action.js` + `touch.js`, `KitAction.run`; check it with `KitAction.replay` in Node). Leaderboards come for free
(daily, levels, `metric: 'score'` or `ranked: true` free modes); keep diffs whose puzzles differ
per game (random deals) unranked.

## Commands

```bash
pnpm install               # install
pnpm setup:local           # .env + local secrets, Docker Postgres, migrations (idempotent)
pnpm dev                   # http://localhost:5173 (no site password)
pnpm preview               # http://localhost:8787, production Worker, site password "windowling"
pnpm db:migrate            # apply migrations
pnpm check                 # lint + format:check + typecheck + test + build (run before pushing)
pnpm test                  # unit + DB integration tests (Vitest)
pnpm test:e2e              # Playwright against the built Worker in workerd
pnpm db:generate --name x  # create a migration after editing packages/database/src/schema
```

## Workflow

- Work from a GitHub issue in the current iteration's milestone.
- Branch from `master`: `feat/<topic>`, `fix/<topic>`, `chore/<topic>`, `docs/<topic>`.
- Conventional Commits (`feat(web): add game tile`). PRs are squash-merged; the
  PR title must be a Conventional Commit (CI checks it). release-please derives versions.
- Run `pnpm check` before pushing. CI must be green before merge; `master` deploys to production.
- Update the relevant docs in the same PR when architecture, workflow or env vars change.

## Gotchas

- Cloudflare Workers: DB clients are per request (`acquireDatabase` in `apps/web/src/lib/server/db.ts`).
  Never cache I/O objects in module scope for production code paths.
- The site is behind a password (`src/worker/gate.ts`, the Worker entry). Static assets go
  through it (`run_worker_first`); SvelteKit hooks never see static files. The adapter writes
  its worker to the paths in `wrangler.sveltekit.jsonc`, never to `wrangler.jsonc` `main`.
- Workers static assets serve `/games/<id>/index.html` as `/games/<id>/` (default `html_handling`).
- Assets are revalidated by default; `static/service-worker.js` is a kill switch that removes
  the old app's service worker and caches. Don't add a caching SW without versioning games.
- `/api/auth/*` is routed by path in `hooks.server.ts` (not Better Auth's origin-matching helper).
- Local scripts must run on Windows too: Node scripts, `fileURLToPath` (never `URL.pathname`),
  no shell-only syntax in package.json scripts.
- DRIFTWOOD multiplayer (`/api/driftwood/*`) and online puzzles (`/api/duel/*`) live in the Worker entry, not SvelteKit; their
  Durable Objects exist only in `pnpm preview`/production, not in `pnpm dev`. Changing DO
  classes needs a new `migrations` tag in `wrangler.jsonc`.
- Env is validated by `parseServerEnv` (`apps/web/src/lib/server/env.ts`). Add new vars there,
  to `.env.example`, and to `docs/development.md`.
- VOIDBORN has its own SemVer in `static/games/voidborn/js/version.js` (shown next to the FPS counter,
  in Settings and in the performance log). Bump it in every change to the game and add a line to the
  log comment there: PATCH = fixes and performance, MINOR = new content or features, MAJOR = a change
  that breaks existing saves.
- VOIDBORN rendering: draw repeated or soft shapes as cached sprites (`Sprites.*` + `drawImage`), not
  per-frame gradients, dashed lines, `shadowBlur` or changing paths; players' performance logs showed
  the time goes to the browser's canvas rasterization, not to the game's JavaScript.
