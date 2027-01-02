# LokiChess – Developer Documentation

This guide is for developers who want to understand, run or change LokiChess. For a player-facing description, see [README.md](README.md).

## Contents

- [Overview](#overview)
- [Tech stack and dependencies](#tech-stack-and-dependencies)
- [Repository structure](#repository-structure)
- [Runtime move flow](#runtime-move-flow)
- [Running locally](#running-locally)
- [Key modules](#key-modules)
- [Testing, release and deployment](#testing-release-and-deployment)
- [Contributing](#contributing)
- [Known issues](#known-issues)
- [Ideas for further development](#ideas-for-further-development)

## Overview

LokiChess is a single-page browser chess game by JP Hakoluoto with no dependencies to install (v0.11.2). It is the page (`index.html`, `style.css`), one script for each feature of the game (such as `board.js`, `moves.js` and `stockfish.js`), the dialogs and icons (`menus.js`, `icons.js`), a rules engine (`chess-rules.js`), a coaching module (`coach.js`, `learn-mode.js`) and data files for openings and lessons, with Stockfish 19 as the AI opponent. It is served as static files from GitHub Pages at [lokichess.com](https://lokichess.com). License: GPL-3.0-or-later with additional attribution terms (see [LICENSE](LICENSE)).

Features:

- **Game modes:** Player vs Loki (Stockfish), local Player vs Player and Learn with Loki, a coached game with lessons and a review.
- **AI opponent "Loki":** five difficulty levels, live evaluation and best-line display, hints, and an autoplay mode where Loki plays both sides.
- **Opening recognition:** names the opening from a 113-entry ECO-style library, for as long as the game follows one of its lines.
- **Full rules:** castling, en passant, promotion with under-promotion, and draws by stalemate, threefold repetition, the 50-move rule and insufficient material.
- **Chess clock:** six time controls, including Fischer increments.
- **Move log export:** the copy and download buttons in the Move Log panel copy the game to the clipboard or download it as a `.txt` file. The text is in PGN format (headers, moves, result; Extras as `{comments}`), so chess programs can import it.
- **Presentation:** six board themes, six textures, particle background, synthesized sound effects, eight music tracks, undo, and drag-and-drop or tap-to-move on desktop and mobile.

## Tech stack and dependencies

There is no framework and no build step: plain HTML, CSS and ES6+ JavaScript run directly in the browser. Everything is served from this repository, so the game makes no requests to third-party servers.

| Dependency | Location | Used for | Notes |
| --- | --- | --- | --- |
| [Stockfish.js 19](https://github.com/nmrugg/stockfish.js) (lite, single-threaded WASM) | `engine/stockfish-19-lite-single.{js,wasm}` (~1.9 MB) | AI moves, evaluation, hints | Started as a Web Worker and spoken to over UCI. Needs no cross-origin isolation headers, so it runs on GitHub Pages. Needs iOS 16+ or a comparable modern browser |
| Piece images (Cburnett) | `chess_images/pieces/*.svg` | Board pieces | Paths built by `pieceImageUrl()` |
| Music | `chess_music/*.mp3` (8 files, ~38 MB) | Background music | |
| Node.js 18+ | development only | `npm test` | No npm packages are installed |

Browser APIs used: Web Workers, Web Audio (`AudioContext` oscillators for all sound effects), `<audio>`, Canvas 2D (particles and confetti), `localStorage` (settings), and pointer/touch events for drag-and-drop.

If the engine fails to start, the worker's `onerror` clears `stockfish` and the game still runs: `triggerAIMove()` falls back to `makeFallbackAIMove()`, which plays a random legal move.

To upgrade the engine, take the `stockfish-NN-lite-single.js` and `.wasm` files from the [`stockfish` npm package](https://www.npmjs.com/package/stockfish) (`npm pack stockfish`, files in `bin/`), put them in `engine/` and update the path in `initStockfish()`.

## Repository structure

The markup is in `index.html` and the styles in `style.css`. The game logic has one script for each feature, and `game-state.js` holds the named constants (difficulty levels, timings, sizes) and the game state that they share. The chess rules live in `chess-rules.js`, which has no DOM access and is shared with the tests.

```
lokichess/
├── index.html                    # markup, and the order in which the scripts load
├── style.css                     # all styles
├── game-state.js                 # the constants, the state of the game and small helpers
├── settings.js                   # the settings, saved in localStorage
├── clock.js                      # the chess clock
├── effects.js                    # background particles and confetti
├── audio.js                      # sound effects, themes and music
├── side-panels.js                # the speech bubble, the opening names and the side panels
├── extras.js                     # Drunk Loki, Switcharoo and Revolver
├── game-flow.js                  # new game, autoplay, undo, hints and the AI log
├── move-log.js                   # the move log, the score and the export in PGN format
├── board.js                      # drawing the board, and moving by dragging and tapping
├── moves.js                      # making a move and ending the game
├── stockfish.js                  # the Stockfish engine in a Web Worker, spoken to over UCI
├── main.js                       # starts the game when the other scripts are loaded
├── chess-rules.js                # rules engine: move generation, SAN, FEN, draws, perft
├── menus.js                      # New game, Menu and Loki's tricks dialogs
├── icons.js                      # ICONS: the SVG icon set of the interface
├── coach.js                      # coaching logic: judging moves, threats, explanations, hint ideas
├── learn-mode.js                 # Learn with Loki interface: coach panel, lessons, review
├── lessons.js                    # CHESS_LESSONS: lesson texts, positions and solutions
├── openings.js                   # CHESS_OPENINGS: SAN move string -> opening name/description
├── engine/                       # Stockfish.js 19 lite single-threaded build + its license
├── chess_images/
│   ├── favicon.png
│   ├── logo1.png
│   └── pieces/                   # wK.svg … bP.svg
├── chess_music/
│   └── music1.mp3 … music8.mp3
├── test/
│   ├── rules.test.js             # perft, castling, SAN, FEN, draws, opening library
│   ├── coach.test.js             # coaching logic
│   ├── icons.test.js             # every icon that the interface uses exists
│   └── lessons.test.js           # every lesson step can be solved
├── package.json                  # only for `npm test`; no dependencies
├── robots.txt, sitemap.xml       # SEO
├── .github/workflows/static.yml  # tests, then GitHub Pages deploy
├── README.md
└── LICENSE                       # GPL-3.0 + Section 7 additional terms
```

`icons.js`, `openings.js`, `lessons.js`, `chess-rules.js`, `coach.js`, `menus.js` and `learn-mode.js` are loaded first, and then the game scripts from `game-state.js` to `main.js`. All are plain `<script>` tags that share one global scope, so a file can use a constant of another file while it loads only if that file comes before it. `CHESS_OPENINGS` and the rules functions (`getLegalMoves`, `applyMove`, `moveToSAN`, `toFEN` …) become globals; in Node.js `chess-rules.js` exports the same functions through `module.exports`. `main.js` starts the game by calling `initMenus()`, `initStockfish()`, `initParticles()`, `loadSettings()` and `resetGame()`, in that order.

All game state is held in top-level `let` variables rather than in a class or store. The most important ones:

| Variable | Shape | Meaning |
| --- | --- | --- |
| `boardState` | 8×8 array of strings | `'wK'`, `'bP'`, `''`… Row 0 = rank 8, column 0 = file a |
| `turn` | `'w'` \| `'b'` | Side to move |
| `castlingRights` | `{wK, wQ, bK, bQ}` booleans | Cleared when the king or a rook leaves its start square, or a rook is captured there |
| `enPassantTarget` | `[r, c]` or `null` | Square skipped by the last double pawn push |
| `moveHistory` | string array | SAN of every move, used for the move log and opening matching |
| `halfmoveClock` | number | Plies since the last capture or pawn move (50-move rule, FEN) |
| `positionHistory` | string array | `positionKey()` after every move (threefold repetition) |
| `gameResult`, `gameTermination` | `'1-0'` \| `'0-1'` \| `'1/2-1/2'` \| `'*'`, string | Set by `setGameResult()` when a game ends; used in the exported move log |
| `extrasLog` | `[{ply, text}]` | Switcharoo and Revolver events, exported as PGN comments |
| `gameStateHistory` | array of snapshots | Written by `saveGameState()` before every change; drives undo |
| `activeMode` | `'ai'` \| `'pvp'` \| `'learn'` | Mode of the running game; chosen in the New game dialog and set by `startNewGame()`. `learn` is not saved |
| `engineRequest` | request or `null` | The running Stockfish search, see `requestEngineSearch()` |
| `activeExercise` | exercise or `null` | The lesson step or review position on the board in place of the game |
| `isDrunkAI`, `isSwitcharooActive`, `isRevolverActive` | booleans | Extras modes |
| `whiteTime`, `blackTime`, `clockIncrement` | seconds | Clock state |

## Runtime move flow

Human moves and Stockfish moves are both validated by `getLegalMoves()` and applied by `executeMove()`, which then hands the turn to the AI when needed.

```mermaid
flowchart LR
    P["Player move<br/>(drag or tap)"] --> L["getLegalMoves<br/>validates the move"]
    L --> E["executeMove<br/>moveToSAN + applyMove"]
    E --> U["Board + UI update<br/>log, clock, openings"]
    E -- "AI's turn or autoplay" --> T["triggerAIMove<br/>FEN + UCI go"]
    T --> S["Stockfish worker<br/>returns bestmove"]
    S --> A["animateAIMove<br/>UCI to board move"]
    A --> L
```

## Running locally

Serve the folder with any static HTTP server; nothing needs installing or building.

```bash
git clone https://github.com/jiidu/lokichess.git
cd lokichess
python3 -m http.server 8000      # or: npx serve .
# open http://localhost:8000
```

Use a server rather than opening `index.html` as a `file://` URL: browsers do not start Web Workers or load WASM from `file://`. No internet connection is needed.

Run the tests with `npm test` (Node.js 18+, nothing to install).

Debugging tips:

- Every function and state variable is global, so you can inspect and drive the game from the DevTools console (`boardState`, `boardToFEN()`, `triggerAIMove()`). `parseFEN(fen)` returns a position you can assign to `boardState`, `turn`, `castlingRights` and `enPassantTarget` to set one up.
- Saved settings live under the `localStorage` key `lokichess_settings`; delete it to return to defaults.
- Browsers block audio until the first click or tap, which is why `startMusicFirstTime()` is bound to the first `click`/`touchstart`.
- Test mobile behaviour with DevTools device emulation and on a real iOS device; v0.8.12 changed iOS touch handling. Phones get a fixed-width viewport: `width=600` in portrait, so the board fills the screen, and `width=1100` in landscape (set by a small script next to the tag). A `@media (max-width: 720px)` block at the end of the stylesheet gives the 600px layout: the game bar and then the side panels move below the board, and the dialogs rise from the bottom edge. In low windows, such as a phone on its side, the header, turn and clocks move to the right of the board. `--control-height` and `--control-font` set the size of the controls: because the phone layouts are wider than the screen, touch screens use larger values, so that a button is at least 44 real pixels high. Desktop browsers ignore the viewport tag.

## Key modules

Each feature has a file of its own.

| Area | Main functions | File |
| --- | --- | --- |
| Constants, state and helpers | `DIFFICULTY_LEVELS`, `byId`, `isLearnMode`, `addAILogMessage` | `game-state.js` |
| Settings | `SETTINGS_FIELDS`, `saveSettings`, `loadSettings`, `onDifficultyChange` | `settings.js` |
| Clock | `initClocks`, `tickClock`, `updateClockUI`, `handleTimeout` | `clock.js` |
| Effects | `initParticles`, confetti | `effects.js` |
| Audio | `TONE_EFFECTS`, `playSound`, `changeMusicTrack`, `playRandomTrack` | `audio.js` |
| Openings and side panels | `checkAndAnnounceOpening`, `findOpening`, `showSpeechBubble`, `toggleSidePanels` | `side-panels.js` |
| Extras | `offerDrink`, `executeSwitcharoo`, `activateRevolver`, `fireRevolver` | `extras.js` |
| Game lifecycle | `resetGame`, `saveGameState`, `undoMove`, `requestHint` | `game-flow.js` |
| Move log and export | `rebuildMoveLogUI`, `buildPGN`, `copyMoveLog`, `downloadMoveLog` | `move-log.js` |
| Rendering and input | `drawBoard`, `startDrag`, `endDrag`, `handleSquareClick`, `playPlayerMove` | `board.js` |
| Move execution | `executeMove`, `endGameIfOver`, `getDrawReason`, `triggerGameOver` | `moves.js` |
| Engine (Stockfish) | `initStockfish`, `requestEngineSearch`, `handleEngineMessage`, `triggerAIMove`, `animateAIMove`, `boardToFEN` | `stockfish.js` |

### Menus and icons (`menus.js`, `icons.js`)

- The New game dialog holds its own copies of the difficulty, level and clock choices (`NEW_GAME_FIELDS`). `startNewGame()` writes them to the settings, so closing the dialog leaves the running game alone. The Learn button opens the same dialog with Learn chosen.
- The Menu has a tab for each group of settings (`data-tab`, `data-tab-panel`).
- *Loki's tricks* (Drunk Loki, Switcharoo and Revolver) are an easter egg that opens from the logo in the header (`openTricks()`), except in the learn mode.
- To add an icon, draw it on a 24 × 24 grid in `ICONS` and use it with `<span data-icon="name"></span>`.

### Rules engine (`chess-rules.js`)

| Function | Purpose |
| --- | --- |
| `getPseudoMoves(r, c, state, ep)` | Moves as `{r, c, type}` ignoring checks; `type` is `normal`, `enPassant`, `castleK` or `castleQ` |
| `isSquareAttacked(r, c, color, state)` | Looks outward from the square for pawns, knights, kings and sliders, so it is correct for empty squares too |
| `getLegalMoves(r, c, state, rights, ep)` | Filters pseudo moves by playing each on a copy, then adds castling (king on e-file, rook on its corner, path empty, king not in check, f/g or d/c not attacked) |
| `applyMove(state, from, move, promo, rights)` | Returns the new board, castling rights and en passant square without mutating its input |
| `moveToSAN(...)` / `sanToMove(...)` | Standard Algebraic Notation with file for pawn captures, disambiguation (`Nbd2`, `R1a3`), `=Q`, `+` and `#` |
| `toFEN(...)` / `parseFEN(fen)` | FEN with real halfmove and fullmove counters; castling rights are only written if king and rook are on their squares |
| `parseUCIMove(uci)` / `uciToMove(uci, ...)` | UCI string as coordinates / as a legal `{from, move, promotion}` |
| `positionKey(...)`, `isInsufficientMaterial(state)` | Draw detection |
| `perft(state, turn, rights, ep, depth)` | Leaf count for testing |

The rules engine checks the human side and validates Stockfish's moves; Stockfish does its own search.

### Executing a move

`executeMove(from, move, promoPiece)` is the single place where a move is applied, for both humans and the AI. In order, it:

1. Saves a snapshot for undo (`saveGameState()`).
2. Computes the SAN with `moveToSAN()` and the new position with `applyMove()`, and updates the halfmove clock.
3. Appends the notation to `moveHistory`, refreshes the material score and adds the clock increment.
4. Calls `checkAndAnnounceOpening()`.
5. Switches `turn`, records the position for repetition, then detects checkmate or stalemate via `playerHasLegalMoves()` and other draws via `getDrawReason()`.
6. Schedules the AI reply (250 ms) or the next autoplay move (600 ms). In the learn mode `continueLearnGame()` decides instead when Loki may reply.

While an exercise is on the board, `executeMove()` passes the move to `playExerciseMove()` and the game itself is not touched.

### Stockfish integration

The search settings live in `DIFFICULTY_LEVELS`, `ANALYSIS_SEARCH` and `DRUNK_SEARCH` at the top of the script. Every search goes through `requestEngineSearch({ fen, search, onInfo, onBestMove, onCancel })`, which sends `setoption name Skill Level`, `position fen` and `go depth D movetime T`. Stockfish runs one search at a time: a new request sends `stop` to the running one, whose late `bestmove` is ignored. Loki's moves (`triggerAIMove()`), hints and the coach's analysis each pass their own callbacks. `cancelLokisTurn()` must be called before the position is replaced (new game, undo, exercises).

| Level | Key | Depth | Move time | Skill |
| --- | --- | --- | --- | --- |
| Toddler Loki | `toddler` | 1 | 100 ms | 0 |
| Puppy Loki | `puppy` | 1 | 150 ms | 3 |
| Loki | `loki` | 3 | 400 ms | 7 |
| Senior Loki (default) | `senior` | 12 | 1,500 ms | 20 |
| GM Loki | `gm` | 18 | 3,000 ms | 20 |
| Drunk Loki (one move) | — | 1 | 200 ms | 0 |
| Hints and autoplay for White | — | 18 | 2,500 ms | 20 |
| Coach analysis | — | 14 | 1,000 ms | 20 |

### Learn with Loki

`coach.js` holds the logic (no DOM, no engine) and `learn-mode.js` the interface. The player is always White.

1. `startLearnTurn()` marks threatened pieces (beginners only) and analyses the position while the player thinks.
2. After the player's move, `reviewPlayerMove()` analyses the new position. The difference between the two scores, limited to ±10 pawns, is the loss of the move.
3. If the loss reaches the level's limit in `COACH_LEVELS` (beginner 200, hobbyist 100 centipawns; the level also sets how well Loki plays, `opponent`), or a mate in one was missed, Loki waits and asks whether to retry, explain or play on.
4. `explainMistake()` tries the rules in `MISTAKE_FINDERS` in order: allowed mate, missed mate, lost piece, fork, missed capture. If none applies, only Loki's strongest answer is shown: never add a reason that cannot be checked on the board.
5. Mistakes of 100 centipawns or more are collected, and the three biggest become exercises after the game.

Lessons and the review share one exercise mechanism (`startExercise()`); the game is suspended meanwhile. To add a lesson step, add it to `lessons.js` in the format described there; `npm test` checks that it can be solved. Solved step ids are saved in `localStorage` under `lokichess_lessons`.

### Opening library

`openings.js` maps a space-separated move sequence to a display text:

```js
"e4 e5 Nf3 Nc6 Bb5": "📖 Ruy Lopez (Spanish Opening)\nOne of the oldest and most deeply analyzed openings in chess history!",
```

After each move, as long as the game is no longer than the longest key, `checkAndAnnounceOpening()` picks the longest key that matches the start of `moveHistory.join(' ')` on whole moves. To add an opening, add a line in that format using correct SAN, including `+` and `#`; `npm test` replays every key and fails on illegal moves or wrong notation.

## Testing, release and deployment

Every push to `main` runs the tests and, if they pass, deploys the whole repository to GitHub Pages; there is no build step.

**Automated tests.** `npm test` runs `test/*.test.js` with Node's built-in test runner:

- perft counts for seven reference positions (start position, Kiwipete and positions 3–6 from the [Chess Programming Wiki](https://www.chessprogramming.org/Perft_Results)), which cover castling, en passant, promotion and pins;
- regression tests for castling through attacked squares and lost castling rights;
- SAN, FEN and draw-rule cases;
- a replay of every line in `openings.js`;
- the coaching logic, and that every lesson step can be solved.

**Deployment.** `.github/workflows/static.yml` runs on push to `main`, on pull requests (tests only) or by manual dispatch. The `test` job runs `npm test`; the `deploy` job, which needs it, uploads `.` as the Pages artifact and deploys it with `actions/deploy-pages`. Deployments are serialised (`concurrency: pages`, no cancellation).

**Branching.** Work is done on `dev` and merged to `main` through pull requests. Merging to `main` is the release.

**Versioning.** The version string is hard-coded in the About tab of the Menu (`<span class="credits-val version">v0.11.2</span>`), and repeated in `package.json` and in the JSON-LD `softwareVersion`. Bump them by hand in the same commit as the change and put the version in the commit message (e.g. "Improved mobile controls, v0.8.12").

**Manual test checklist before merging to `main`:**

- [ ] Play a game against Loki on each difficulty; the AI replies and the evaluation panel updates
- [ ] Castling on both sides, en passant, promotion (including under-promotion via the modal)
- [ ] `npm test` passes
- [ ] Checkmate, stalemate, threefold repetition, insufficient material and clock timeout end the game correctly
- [ ] Undo in AI mode (reverts two plies) and in PvP mode, including after game over
- [ ] Hint, autoplay start/stop, Drunk Loki, Switcharoo, Revolver
- [ ] New game: every opponent starts the right game, and closing the dialog keeps the running game and its clock
- [ ] Learn with Loki: a blunder is questioned, Try again / Show me why / Play it anyway work, hints come in three steps, a lesson can be solved and left, and the review opens after a lost game
- [ ] An opening is announced (e.g. 1.e4 e5 2.Nf3 Nc6 3.Bb5 → Ruy Lopez)
- [ ] the Move Log buttons copy the game and download a `.txt` file, on desktop and mobile
- [ ] Settings persist after reload; music and sounds respect their toggles
- [ ] Drag, click and tap moves on desktop, Android and iOS

## Contributing

Fork the repo, branch from `dev`, run `npm test`, bump the version, and open a pull request to `dev`. Keep chess rules in `chess-rules.js` and coaching logic in `coach.js` (pure functions, no DOM), and UI code in the file of its feature.

LokiChess is GPL-3.0-or-later with additional terms under Section 7 (see the top of [LICENSE](LICENSE)). Forks and modified versions must keep a visible credit to the original project and its author ("Based on LokiChess by JP Hakoluoto – https://github.com/jiidu/lokichess") in the README, the source file headers and the in-game credits (the About tab); they must be marked as modified, with the date; and they must not imply that they are the original or endorsed by the author.

Code conventions:

- Pieces are two-letter codes: colour + type (`'wQ'`, `'bN'`).
- Coordinates are `[row, col]` with row 0 = rank 8; use `toAlgebraic(r, c)` for display.
- Call `saveGameState()` before any board change so undo keeps working.
- New state that undo must restore goes into both `captureGameState()` and `restoreGameState()`.
- New settings go into `SETTINGS_FIELDS`; `saveSettings()` and `loadSettings()` read that list.

## Known issues

| Issue | Where | Effect | Suggested fix |
| --- | --- | --- | --- |
| Switcharoo and Revolver can create positions that are illegal in chess (pawns on the back rank, the side not to move in check) | `executeSwitcharoo`, `fireRevolver` | Stockfish's behaviour in such positions is undefined; it may play odd moves or stop answering | Reject swaps that create illegal positions, or restart the engine with `ucinewgame` afterwards |
| Draws by repetition and the 50-move rule are applied automatically, not claimed | `getDrawReason` | Differs from over-the-board rules, where a player must claim them | Offer a "Claim draw" button instead |
| Music is ~38 MB of MP3 in Git history | `chess_music/` | Clones are large; every replaced track grows the history | Re-encode at a lower bitrate, or move to Git LFS (needs `lfs: true` in the deploy checkout) |
| The default engine is the lite network | `engine/` | Weaker than full Stockfish 19, still far beyond human strength | The full single-threaded build is ~99 MB, too large for a quick page load |

## Ideas for further development

- Browser end-to-end tests (for example with Playwright) for drag, tap, promotion and the Extras.
- PGN/FEN import.
