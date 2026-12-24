# Architecture

## Overview

```
                    Browser                                        Cloudflare Worker
┌───────────────────────────────────────────┐        ┌──────────────────────────────────────┐
│ Hub  /            (SvelteKit page)        │  HTTP  │ SvelteKit server (apps/web)          │
│  catalogue · stats · language · account   │◄──────►│  hooks: env → db → Better Auth       │
│                                           │        │  /api/auth/*  (Google OAuth)         │
│ Game /games/<id>/ (static HTML/CSS/JS)    │        │  /api/health                         │
│  own logic + localStorage save            │        │  /api/driftwood/*, /api/duel/* → DOs │
└───────────────────────────────────────────┘        └──────────────────┬───────────────────┘
          localStorage: gamecenter.lang,                                │ TCP (postgres.js)
          gamecenter.stats.<id>, <game save>                 ┌──────────▼──────────┐
                                                             │ PostgreSQL          │
                                                             │ Docker / Neon       │
                                                             │ (via Hyperdrive)    │
                                                             └─────────────────────┘
```

## Pieces

### Hub - `apps/web`

- `src/routes/+page.svelte` - the hub (Svelte 5 runes). Reads stats from `localStorage` in
  `onMount`, draws the aurora background and game covers on canvases, handles ←/→/Enter,
  launches a game by navigating to its `path`.
- `src/routes/+page.server.ts` - passes only `{ user: { name, image } | null, googleEnabled }`
  to the page. Nothing secret is serialised.
- `src/lib/games/registry.ts` - typed catalogue (`GAMES`, `CATEGORIES`, `cover()`).
- `src/lib/auth-client.ts` - Better Auth browser client (`signIn.social`, `signOut`).
- `src/routes/index.html/+server.ts` - 308 to `/`, because games link back via
  `../../index.html`.
- `static/service-worker.js` - kill switch for the old app's service worker: clears caches,
  unregisters, reloads open tabs once.
- `static/tajne/ruzek/` - a hidden single page at `/tajne/ruzek` (a trainer's site, plain
  HTML + `assets/`, kept as its author wrote it): nothing links to it and it is `noindex`. It is open without the site password (gate `OPEN_PATHS`), so it can
  be shown to friends; files it needs go under `/tajne/ruzek/`.
- `static/wiki/<id>/` - game wikis: self-contained guide pages for games we play with friends
  (not games of the library), kept as their authors wrote them, behind the site password like
  the games. `src/lib/wikis.ts` lists them on the hub's "Game wikis" tab (`/#wiki`) with their
  pages per language (the card opens the hub's language) and outside links (e.g. the Fandom
  wiki); a wiki links back to `/#wiki`. Like every static file they get no SvelteKit CSP. The
  English Gray Zone Warfare guide (`static/wiki/gzw/en/`) is generated from the Czech one by
  `node apps/web/scripts/wiki-gzw-en.mjs`, which fails and names the text when the authors change
  a Czech sentence it has no translation for.

### Games - `apps/web/static/games/<id>/`

Shipped as static assets, untouched by the build. The contract with the hub is browser-only:

| Key                     | Owner       | Content                                                     |
| ----------------------- | ----------- | ----------------------------------------------------------- |
| `gamecenter.lang`       | hub + games | `cs` or `en`                                                |
| `gamecenter.stats.<id>` | game        | `{ playTime (s), lastPlayed (ms), progress (0..1), stats }` |
| e.g. `voidborn.save.v1` | game        | the game's own save - never read or migrated by the hub     |

Games must work on phones too: VOIDBORN reads touch input (a floating stick anywhere on the
play field + a dash button, in `js/main.js` `Input`) next to keyboard and gamepad; its logic,
balance and save format are unchanged. It is also being prepared for the app stores: safe areas,
the Back button, haptics and the PWA manifest live in `js/platform.js` (see
[voidborn-mobile.md](voidborn-mobile.md)).

### Site gate - `apps/web/src/worker`

The deployed Worker entry (`wrangler.jsonc` `main`) is `src/worker/index.ts`: it checks the
site password and only then hands the request to the SvelteKit worker built by
adapter-cloudflare (aliased as `sveltekit-worker`; the adapter writes it to the paths in
`wrangler.sveltekit.jsonc`). `assets.run_worker_first` routes static files through it too,
so the static games are protected. A correct password sets an HTTP-only cookie (30 days)
signed with the password hash.

### Live players - `presence`

Every game page and the hub (as game `hub`) load `static/games/presence.js`. While the tab is
visible it POSTs `/api/presence` (`{ client, game, visitor }`: a random per-tab id and a random
per-browser id kept in `gamecenter.visitor`) every 25 s and says goodbye on
`pagehide` / when hidden (`sendBeacon`). The server records the tab in the `presence` table,
with `user_id` taken from the Better Auth session (null = anonymous), and prunes rows older than
60 s. `GET /api/presence` returns, per game, distinct signed-in players and anonymous tabs; the
hub polls it every 15 s. The visitor id is upserted into the `visitor` table (first / last seen,
the account once signed in), so the response also carries `site`: people online now (distinct
account, else browser), visitors in the last 30 days and in total, and the number of accounts.
No personal data beyond the user link; presence rows live for a minute.

### Full screen - `static/games/fullscreen.js`

Every game page loads `fullscreen.js` (after `music.js`). Any element with `data-gcfull`
toggles full screen: the puzzle kit puts one in its top bar, VOIDBORN, STARSPIRE and DRIFTWOOD in
their settings, Vesnička next to its sound button. `GCFull.mode` says what the button does:

- `api`: the Fullscreen API on the whole page (Android, desktop, iPad). Turned on, it follows the
  player to the next game in the same tab (`sessionStorage` `gamecenter.fullscreen`): a new page
  starts in a window and switches back on the first tap, since browsers require a user gesture.
- `home`: iPhone Safari has full screen only for videos, so the button explains Add to Home
  Screen; the script adds the hub's manifest and Apple app tags to the game page, so the icon
  opens the whole Game Center as an app without the browser bars.
- `null`: already running as an app (`display-mode: standalone|fullscreen`), no button.

### Background music - `static/games/music.js`

The hub and every game page load `music.js` (after `sync.js`). The synced key
`gamecenter.music` (`{ src: 'game' | 'own' | 'off', url, vol, side }`) chooses the music:

- `game` (default): VOIDBORN, STARSPIRE, DRIFTWOOD and Vesnička (`vesnicka/js/hudba.js`: two
  tracks per season and two for the night in `vesnicka/hudba/`, loudness-matched to −18 LUFS, played
  where the shared 5-minute season clock stands and cross-faded) play their own music; the puzzle games get
  a generated playlist (`music-gen.js`, Web Audio, four tracks per game seeded by its id, the
  same for everyone; no audio files).
- `own`: a YouTube, SoundCloud or Spotify link plays in a small player card on every page
  (the services' official embeds; their players must stay visible while playing, hiding the
  card pauses). The hub CSP allows their scripts and frames.
- `off`: only the games' sound effects.

Games mute only their music bus while `GCMusic.gameMusic` is false (`GCMusic.on` tells them
when it changes), so sound effects always play over the music. One music volume (`vol`, shown
as `GCMusic.level`, 1 at the default 70 %) applies to every game, and all music is matched to
the same loudness (about -48 dBFS RMS at the default, measured; below the games' effects): the
generated styles have per-style gains, the action games a factor on their music bus. Browsers start sound only after
a click, so a page continues the playlist with the first touch; the place in the playlist is
kept per tab (`sessionStorage`).

### Server - `apps/web/src/lib/server` and `hooks.server.ts`

Request lifecycle:

1. `getServerEnv()` - validated config (zod), cached.
2. Canonical host redirect (`www` → apex).
3. `acquireDatabase()` - per-request client on Workers, shared pool in dev.
4. `createAuth(db, env)` - Better Auth bound to that client (Google provider when configured).
5. `/api/auth/*` → Better Auth handler (routed by path).
6. Otherwise resolve the session → `locals.user` → route.
7. Release the DB client (`waitUntil(close)` on Workers).

### `packages/database`

Drizzle schema (`src/schema`), SQL migrations (`drizzle/`), `createDatabase()` (postgres.js)
and `checkDatabase()`. The only package that talks SQL. Today the schema is just Better Auth's
`user`, `session`, `account`, `verification`.

## Secrets

- Production secrets (`DATABASE_URL` via Hyperdrive, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_*`)
  exist only in the Worker env, uploaded by the Deploy workflow from the GitHub `production`
  environment. Locally they live in `.env` (git-ignored).
- They are read only in `$lib/server` (SvelteKit refuses to import it from client code) and
  never returned from `load` or an API route. The browser gets the session cookie only
  (HTTP-only, secure).
- Env errors never echo values.

## Security

- CSP (SvelteKit, nonces) on hub pages: scripts only from self; styles/fonts from self and
  Google Fonts; images from self and Google avatars; `connect-src 'self'`;
  `frame-ancestors 'none'`. Static game pages are plain assets without this header.
- Site gate: one shared password (PBKDF2 hash as a Worker secret, HMAC-signed pass cookie,
  1 s delay per wrong attempt, `noindex`); fails closed when the hash is missing.
- Better Auth: secure cookies on HTTPS, trusted origins, CSRF/origin checks.
- Future server routes for games validate input with zod and act only for `locals.user`.

## Cloudflare specifics

- `@sveltejs/adapter-cloudflare` → Worker + static assets. `nodejs_compat` for postgres.js.
- Per-request DB client (`max: 1`); **Hyperdrive** (binding `HYPERDRIVE`, caching off) pools
  connections to Neon. Plain Postgres TCP - any Postgres works.
- Static assets are revalidated by default (ETag), so a deploy is visible on the next load.

## Puzzle games - `apps/web/static/games/puzzle-kit`

Puzzle games share one static kit (`kit.js`, `kit.css`); a game supplies only a seeded
generator and its board (`Kit.game({...})`). The kit provides the shell and everything meant to
keep players coming back for weeks:

- **Daily puzzle**: seeded by date (`hash(id:daily:YYYY-MM-DD)`), same for every player, harder
  towards the weekend; streaks, a month calendar and a 60-day archive.
- **Star Path**: 120 seeded levels in six chapters, 1–3 stars (clean solve within par time).
- **Free play**: endless puzzles per difficulty. Ranks from XP, kit + game achievements, stats.
- **Weekly quests** shared by all puzzle games and **stardust** for themes
  (`gamecenter.puzzles` in localStorage).
- Storage: `<id>.save.v1` (game), `gamecenter.puzzles` (shared), `gamecenter.stats.<id>` (hub).
- Parts a game can switch off: `Kit.game({ daily: false, path: false, quests: false, perfect: false })`
  hides the daily puzzle, the Star Path, the weekly quests and the no-mistake achievements (cards,
  achievements, leaderboard tabs and hub stats follow). `versus: true` adds a **Score** card: who
  beat whom, from online results (by nickname) and `api.versus(id, name, 'w' | 'l' | 'd')` against
  computer players, kept in the game's save (`vs`). `freeTitle` / `freeNote` rename free play
  (Lodě: "Proti počítači"). `palette: { a, b, c, bg }` fixes the colours for a game with its own
  artwork (Lodě: night sea) and hides the theme picker there.
- Wording: `Kit.game({ wording })` picks the shell's words: `solve` (default: a puzzle is
  solved), `win` (board, card and two-player games: a game is won) or `play` (arcade and relax
  games: a run is finished). The catalogue's `statLabels` match (`labels`, `winLabels`, `doneLabels`).

Generators guarantee a unique solution (Sudoku: digging with a solution counter, graded by a
logic solver; Nonograms: line solver; Kakuro: combination solver with repair; Miny: no-guess
fields checked by a constraint solver; Mahjong: deals built by removing random free pairs in reverse; Šachy: mate-in-1/2 puzzles
found by `mateIn` search in positions from random lively games, opponent is an alpha-beta engine
in a Web Worker (`sachy/ai-worker.js`); Piškvorky: threat rules plus a VCF search); where uniqueness would need
guessing, they reveal a cell or line up front. Arcade puzzles (Pulsar, Fúze) end with
`api.failed({ score })` or `api.solved({ score, stars })`; the kit keeps best scores and lets a
game pause its timer.

## DRIFTWOOD multiplayer - `apps/web/src/worker/driftwood`

Shared worlds for up to 8 players, served by the Worker entry (behind the site gate) because
SvelteKit cannot hand a WebSocket to a Durable Object.

- `DriftwoodRoom` (SQLite-backed Durable Object, one per world, named by its 6-letter code):
  hibernatable WebSockets; keeps seed, mode, clock, harvested nodes (with regrow time),
  structures, items lying on the ground (taken first-come, first-served) and the last 40 chat lines, so a world can be re-joined later. Relays player
  states (~10/s) and chat. The longest-connected player is the host and keeps the clock.
- `DriftwoodLobby` (one instance): worlds somebody is playing in right now.
- `api.ts`: `GET/POST /api/driftwood/rooms`, `GET /api/driftwood/rooms/:code`,
  `GET /api/driftwood/rooms/:code/ws`. Creating and connecting are same-origin only.
- `protocol.ts`: every client message is parsed and bounded (sizes, coordinates, ids, text);
  unit-tested.
- Client: `static/games/driftwood/js/mp.js` wraps the game's own functions (world build,
  harvesting, building, saving, menus) without changing the game logic. Nickname in
  `driftwood.nick`, the player's own state per world in `driftwood.mp.<code>`; the solo save
  `driftwood.save.v1` is never touched by a multiplayer session.
- Per player (not shared): inventory, health, animals, skills, quests, explored map, chest
  contents and garden crops (kept in `driftwood.mp.<code>`), arrows in flight and fishing.
  Time is shared (sleeping moves it for everybody) and so is the weather, which is derived
  from the seed and the clock. New items and structures need no server change: the protocol
  only checks the shape of ids. `pnpm dev` has no Durable Objects - use `pnpm preview`.

## DRIFTWOOD game - `static/games/driftwood`

Plain scripts on Three.js r128 (`vendor/three.min.js`), loaded in order by `index.html`:
`data.js` (items, recipes, animals, skills, achievements), `world.js` (terrain, water and
vegetation shaders, sky, structures), `fx.js` (fire, smoke, fireflies, rain, weather),
`entities.js` (animals including the bear, arrows), `player.js` (movement, needs, fishing,
the bow, building), `quests.js` (4 story chapters, daily tasks, skills, ruins / wrecks /
bottles, explored map), `audio.js` (procedural sound and generative music), `ui.js`, `main.js`
(loop, saving), `drops.js`, `mp.js`. The solo save stays `driftwood.save.v1`: new fields are
merged into old saves, finished story steps are recognised from the old flags. E2E drives the
real game in a software WebGL renderer (`e2e/driftwood.test.ts`).

## Vesnička - `static/games/vesnicka`

An idle game outside the puzzle kit, plain scripts loaded by `index.html`: `data.js` (trades,
upgrades, creatures, perks, achievements, number formatting), `econ.js` (state, income, buying,
offline earnings, prestige, daily tasks, save; no DOM, so the balance can be simulated in Node),
`scene.js` (the village on a 2D canvas: parallax panorama, seasons, day and night by the
player's clock, buildings that grow with their count, creatures), `audio.js` (Web Audio
effects; the music is the generated playlist from `music.js`), `ui.js` and `main.js` (loop,
saving every 5 s and on leaving). Save `vesnicka.save.v1`, stats `gamecenter.stats.vesnicka`.
Time away is paid out when the game starts or the tab returns: `Econ.advance` integrates
income piecewise between season changes and spell ends, up to the offline cap. Seasons come
from the wall clock (`floor(now / 5 min) % 4`), so all players share them. `Econ.bestBuy`
ranks every purchase by payback time (average income over the four seasons in closed form);
the ⚡ best-buy button and the steward (bought for legends, which are then spent; the
chronicle counts legends earned in total) both use it, and the steward also buys while the
player is away (`Econ.offline` steps through the time in up to 240 slices). Prices follow the
number of purchases (`buys`, ×1.15 each), not of units: every mastery (`MILESTONES`, generated
from `MS_GAPS`, the purchases between two masteries, growing to 100 so that income cannot outrun
prices) doubles a trade's output and the units one purchase brings (twins: 1, 2, 4, 8…). Every
trade lifts all trades below it (`Econ.help`/`Econ.syn`). Spirit (`elan`, max 100, refills
with time, also while away) pays for the hourglass (15 minutes of current income) and the
harvest rush (×5 spells); spells of one kind multiply. The family tree (`TREE`, bought with
legends like the steward) adds income multipliers and helpers that buy the first trades when a
purchase costs at most 10 % of the purse (`Econ.autoBuy`, also while away). `Econ.load` merges
every save onto `fresh()`: an older save without `buys` gets `buysFor(0, owned)` per trade, and
`fin()` keeps every amount finite (≤ 10^300), so no NaN or Infinity reaches the screen. The save's `lb`
holds the leaderboard values: legends on `best:score` and `free:<category>:score` for fortune,
best income and apprentices (as log10 × 1000), buildings, creatures, taps, generations and
achievements (values are capped below the server's 10^10).
`NEWS` in `data.js` feeds the "what's new" popover, shown once per version (`seen.news`).
The game has an ending: handing the village over from generation `WIN_GEN` (65) on is the last
handover (`Econ.finale`/`Econ.win`: the legends are added, the village stays as it is and `won`
is saved). A window that cannot be dismissed offers a break or starting over (with a
confirmation). The break (`Econ.rest`, `paused`) marks every achievement, tree branch and upgrade
as done and every trade as built; while `won` is set nothing earns, buys or spawns, and the
village and stats stay to look at until the village is deleted.

The guild (`CECH` in `data.js`, `S.cech` in the save) is a chain of generators: each of the
8 ranks trains the rank below (`a` amounts with fractions, `b` bought, which sets prices and
seals), and the apprentices multiply all income by `(1 + pct)^log10(1 + apprentices)`. Over a
stretch with constant rates the amounts are an exact polynomial in time (`cechEvolve`), so
`Econ.advance` evolves the guild exactly per segment and integrates the income over the growing
multiplier with Simpson's rule; a big step and many small ones agree to 10^-4 %. Higher ranks
unlock with legends. `bestBuy` ranks guild purchases by the time the extra income repays the
price (`cechPayback`, searched over the polynomial), so the ⚡ button and the steward buy for the
guild too. The balance was tuned with a Node bot playing 21 days (an active and a casual
profile) against the version without the guild: the base game multiplies any income bonus many
times over by climbing the trades faster, so the guild starts at a few percent per tenfold and
grows with the chronicle.

## Online puzzles - `apps/web/src/worker/duel`

Every puzzle can be played online, served by the Worker entry like DRIFTWOOD multiplayer.

- `DuelRoom` (SQLite-backed Durable Object, one per room, 5-letter code). Three kinds:
  - **turn** (Šachy, Piškvorky, Tanky, Červíci, Dáma, Lodě, Člověče, Osadníci): two seats, the room keeps the move list and accepts a move
    only from the seat to move (`seatToMove`: colours swap every round). It also records the
    result (game end reported by the clients, resignation, draw by agreement, or a win claimed
    when the opponent has been gone 60 s) and handles rematches. The clients check the rules
    of the game; the room checks whose turn it is.
  - **race** (all other puzzles): up to 8 players. The host starts a round, the room hands
    out a fresh seed and a start time (3.5 s countdown) and records progress and finish times
    by its own clock.
    A player is identified by a private per-browser id (`gamecenter.pid`), so a reload or a
    dropped connection rejoins the same seat. Chat keeps the last 30 lines. An empty room
    deletes itself after a day (alarm).
  - **live** (Postřeh, Součty, Paprsky, Kresli a hádej; online-only games for 2-8 players): a race round plus an
    ordered act log. The room numbers every `act`, stamps it with its own clock (`at`, ms since the
    start, never decreasing) and sends it to everybody, the sender included. Acts live in the SQLite
    table `acts` (one round at a time); a player that joins or reloads mid-round gets the whole log in
    `welcome`. The room also logs `~on` / `~off` when a participant comes back or leaves (clients cannot
    send `~`), so games can react to it deterministically. Limits: 25 ms between one player's acts, 800
    per player and 4000 per round. The first `done` seals the log; the host may start the next round
    5 s later even if a sleeping phone never reports. At least 2 players start a round.
    Clients (`static/games/puzzle-kit/live.js`) run the game as a pure function of the log
    (`init` + `apply(state, act)`), time-based rules use `act.at`, so everybody sees the same state;
    each player reports their own score, and co-op games (`online.coop`) report the team score.
    Kresli a hádej streams the drawing as acts (stroke chunks of up to 40 points, 0..4095 per
    coordinate in two base64 characters, each chunk keyed and starting at the previous chunk's last
    point, so a resent duplicate is dropped and a lost one leaves a straight line); it creates its room
    with `fast: true` for the higher act limits. Guesses are acts too, with diacritics escaped to fit the
    act alphabet.
    `online.coop` and `online.unit` may be functions of the round's diff when a game has both a versus
    and a co-op mode (Věž z kostek). Věž z kostek is turn based on this log: a drop act runs a
    deterministic rigid-body simulation (`static/games/vez/physics.js`: only + - * / and `Math.sqrt`,
    no trigonometry, fixed iteration order) to rest, and carries a hash of the state it was sent from,
    so a client whose tower diverged notices it.
  - **live, fast** (action games: Světelné stopy, Sumo aréna, Vzdušný hokej, Barevná bitva, Tankový souboj, Obrana jádra, Panika na lodi, Dva na laně, Bašty, Minigolf, Bláznivá kuchyně): the same room created with `fast: true`
    (4000 acts per player, 16000 per round) and `max` players. An act is an input,
    `<tick base36>.<input>`; clients run a fixed-tick (30 Hz) integer-only simulation
    (`static/games/puzzle-kit/action.js`): an input applies at its proposed tick clamped to
    `[tick(at), tick(at) + 8]`, remote inputs are predicted (held) and late ones trigger a rollback
    to a stored snapshot and a re-simulation. `KitAction.replay` re-runs a log without the network
    (Node tests and the e2e consistency check). Touch controls live in `puzzle-kit/touch.js`.
    The room keeps the act counters in memory (rebuilt from SQL after a wake), so an act costs one insert.
  - **live, secret** (Sabotér): a live room created with `secret` (the hidden team's size by player
    count, from `online.secret`). Nothing hidden may come from the public seed or the act log, so the
    room keeps it (storage key `secret`, never in `round`): at the start it deals a random card to every
    player (`crypto.getRandomValues`) and sends each only their own `role` (the team also learns its
    mates; resent on `welcome`). Sealed boxes (`seal { box, v }`): one value per player, the log shows
    `~s.<box>` from the sealer; only the team may seal a value starting with `x`. The room opens a box
    once more than half of the players still in the game (online, not voted out) ask (`open`), with the
    values sorted (`~o.<box>.<a,b>`), so nobody learns who sealed what. Vote boxes (`v…`) open with
    `<voter>:<target>`, and a target with more than half of those players' votes is out: `~r.<id>.<1|0>`
    (team or not) comes right before the `~o`. The log is sealed only when most players have reported
    the end, and then the room sends every card (`deal`).
- `DuelLobby` (one instance): open rooms waiting for players, per game.
- `api.ts`: `GET /api/duel/rooms?game=<id>`, `POST /api/duel/rooms`,
  `GET /api/duel/rooms/:code`, `GET /api/duel/rooms/:code/ws` (same-origin only).
- `protocol.ts`: parses and bounds every client message; unit-tested.
- Client: the puzzle kit (online card, room with code/link and chat, play bar). A game opts in
  with `online: { kind: 'turn' | 'race', diffs? }` in `Kit.game`. Turn games get
  `opts.net` (`side`, `moves`, `send`, `onMove`, `end`, `resign`; a move is up to 320 characters and a
  game's moves up to 100 kB; Tanky sends the aim and the impact points, Červíci the whole turn result
  (explosions and every worm's position and health), so both terrains stay identical; Lodě keeps each fleet on its own device, a move carries the result of the opponent's last shot plus a new shot; Člověče rolls the die from the round seed and the turn number and sends only which pieces moved; Osadníci derives the island, the dice, the card deck and every robbery from the round seed, and a move is the list of one player's actions until play passes to the other, e.g. `D,T03,s30,E`); race games implement
  `progress()` (0..1) and use the normal `api.solved` / `api.failed`. Results go to
  `<id>.save.v1` (`stats.online`), the room link is `?duel=<code>`.

## Cloud saves and nicknames

Signed-in players keep their progress in their account; anonymous play is unchanged.

- Games keep writing `localStorage` and are not changed. `static/games/sync.js` (first
  script in every game page's `<head>` and in `app.html`) wraps `Storage.setItem/removeItem`
  to time-stamp writes of the synced keys (`SYNC_KEY_RE` in `src/lib/cloud.ts`: `gamecenter.lang`,
  `gamecenter.puzzles`, `gamecenter.stats.<id>`, `<id>.save.v1`, `driftwood.*`; not
  `gamecenter.pid`). Its bookkeeping is in `gamecenter.sync`.
- `GET/PUT /api/sync` (401 when signed out): table `game_save (user_id, key, data, t)`, one row
  per key with the value exactly as stored; `data` null marks a removed key. The server keeps
  the newest write per key (`t`, capped at server time + 5 min); 1 MB per value, 8 MB and
  200 keys per account.
- Merge on every page load, every 90 s and when a tab is shown again; changes are flushed when
  a tab is hidden or closed. Three-way per key: the account's value wins when it changed since
  this device last synced and the device did not write the key later. The first sync of a
  device with an account (progress made before signing in) keeps, per game, the side with more
  play time. Writes a game makes on start, before the account answered, do not count as new.
- A game page opened straight from a link reloads once when the account had newer progress
  (writes are frozen during the reload so the old in-memory state is not saved).
- `player_profile (user_id, nickname)`: picked in the hub after the first sign-in
  (`GET/POST /api/profile`, unique regardless of case). The hub copies it into
  `gamecenter.puzzles` (online puzzles) and `driftwood.nick`.

## Leaderboards

- Table `score (user_id, game, board, value)`: a signed-in player's best result per board.
  A board (`BOARD_RE` in `src/lib/cloud.ts`) only groups comparable results:
  `daily:<date>:time` (the same daily puzzle), `level:<n>:time` (the same Path level),
  `free:<diff>:time|score` (free play only in modes with fixed rules: `metric: 'score'` or
  `ranked: true` diffs), `online:wins`, `best:survive|floor|days` (VOIDBORN, STARSPIRE,
  DRIFTWOOD records), `best:score` (Vesnička's legends) and `total:played` (play time of every
  game). Time is better when lower,
  everything else when higher.
- The puzzle kit keeps its best result per board in its save (`lb`); `sync.js` sends changed
  results of all games (`lb`, the action games' records, `playTime`) to `POST /api/scores`
  after each sync. Results come from the browser, so the server only range-checks them. It
  skips single results it does not take (a game removed from the library, an unknown board)
  and stores the rest: browsers keep the saves of removed games for years.
- `GET /api/scores?game&board` is public: the top players (only players with a nickname), the
  asking player's place and the count. `GET /api/scores?game&player=<nickname>` returns all
  boards of one player in a game (Vesnička compares two players with it). Shown in every puzzle (Žebříčky, and from the result of a
  daily or level) and in the center for the selected game (record board or play time).
- `GET /api/rarity?game=voidborn` is public and cached for 5 minutes: how many signed-in players
  have each achievement, counted in SQL from their cloud saves (`keyCounts`: the properties of
  `achievements` in `voidborn.save.v1`; saves that are not valid JSON are skipped). VOIDBORN groups
  its achievements by rarity from it (by difficulty while fewer than 10 players have the game).

## Future: multiplayer

- **More multiplayer**: the same pattern as DRIFTWOOD (a Durable Object per room); identity
  from the Better Auth session and results written to Postgres when a game needs them.

## Decisions log

| Date       | Decision                                                | Why                                                                                                |
| ---------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 2026-10-04 | SvelteKit 2.x, TypeScript 5.9                           | Better Auth and tooling support.                                                                   |
| 2026-10-04 | postgres.js over TCP, not Neon HTTP driver              | Works with Docker, Neon, Hyperdrive, any Postgres; real transactions; no lock-in.                  |
| 2026-10-04 | E2E runs the built Worker in workerd (`wrangler dev`)   | Tests the real production runtime.                                                                 |
| 2026-10-04 | Hyperdrive in front of Neon, caching disabled           | Direct Worker→Neon TCP timed out; cached reads would be stale.                                     |
| 2026-10-22 | Life simulation replaced by Windowling Game Center      | Product pivot; DB wiped, old packages removed (history in git).                                    |
| 2026-10-22 | Hub in SvelteKit, games as untouched static pages       | Server-only secrets and a path to DB/multiplayer, without rewriting games.                         |
| 2026-10-22 | Google-only Better Auth, no anonymous users             | Anonymous play needs no account; localStorage holds progress until cloud saves.                    |
| 2026-10-22 | One shared site password in the Worker entry            | Invite-only for now; must also cover static games, which bypass SvelteKit hooks.                   |
| 2026-10-22 | Kill-switch service worker instead of a caching one     | Old SW would keep serving the removed app; games have no versioned assets for precaching.          |
| 2026-10-22 | DRIFTWOOD multiplayer in Durable Objects (Worker entry) | WebSockets need a DO; SQLite-backed DOs are on the free plan; no DB needed for world state.        |
| 2026-10-23 | Puzzle games on one shared static kit                   | Daily/streak/levels/quests once for all puzzles; games stay static and self-contained.             |
| 2026-12-24 | Live online games: an ordered act log, lockstep clients | Real-time and co-op games on the same room DO; no game rules on the server, same state everywhere. |
| 2026-10-23 | Online puzzles: one generic room DO for turns and races | One server for 13 games; the room enforces turn order and timing, the games keep rules.            |
| 2026-10-23 | Cloud saves mirror localStorage keys, newest write wins | Games stay untouched; one generic sync script for all games; per-key time stamps.                  |
| 2026-10-23 | Leaderboards per comparable board only                  | Fair rankings: same daily puzzle, same level, same rules; client-reported, range-checked.          |
