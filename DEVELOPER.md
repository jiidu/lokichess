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

LokiChess is a single-page browser chess game with no dependencies to install (v0.8.12). It is one `index.html` plus an openings data file, with Stockfish as the AI opponent. It is served as static files from GitHub Pages at [lokichess.com](https://lokichess.com). License: GPL-3.0.

Features:

- **Game modes:** Player vs Loki (Stockfish) and local Player vs Player.
- **AI opponent "Loki":** five difficulty levels, live evaluation and best-line display, hints, and an autoplay mode where Loki plays both sides.
- **Opening recognition:** names the opening during the first 16 plies from a 113-entry ECO-style library.
- **Chess clock:** six time controls, including Fischer increments.
- **Twists ("Extras" menu):** *Drunk Loki* (one weak, near-random move), *Switcharoo* (swap any two pieces) and *Revolver* (shoot a piece off the board).
- **Presentation:** six board themes, six textures, particle background, synthesized sound effects, eight music tracks, undo, and drag-and-drop or tap-to-move on desktop and mobile.

## Tech stack and dependencies

There is no framework, package manager or build step: plain HTML, CSS and ES6+ JavaScript run directly in the browser. Three things are loaded at runtime:

| Dependency | Loaded from | Used for | Notes |
| --- | --- | --- | --- |
| [Stockfish.js 10.0.2](https://github.com/official-stockfish/Stockfish) | cdnjs (`stockfish.js/10.0.2`) | AI moves, evaluation, hints | Fetched as a blob and started as a Web Worker; spoken to over UCI |
| Piece images | Wikimedia Commons SVGs | Board pieces | URLs in `PIECE_IMAGES`; no local copy |
| Music | `chess_music/*.mp3` (8 files, ~38 MB) | Background music | Served from this repo |

Browser APIs used: Web Workers, Web Audio (`AudioContext` oscillators for all sound effects), `<audio>`, Canvas 2D (particles and confetti), `localStorage` (settings), and pointer/touch events for drag-and-drop.

If the Stockfish download fails, the game still runs: `triggerAIMove()` falls back to `makeFallbackAIMove()`, which plays a random legal move.

## Repository structure

Almost all logic lives in `index.html` (about 2,500 lines): CSS at the top, then the markup, then one inline `<script>` holding the game logic.

```
lokichess/
├── index.html                    # the whole app: styles, markup, game logic
├── openings.js                   # CHESS_OPENINGS: move string -> opening name/description
├── chess_images/
│   ├── favicon.png
│   └── logo1.png
├── chess_music/
│   └── music1.mp3 … music8.mp3
├── .github/workflows/static.yml  # GitHub Pages deploy
├── README.md
└── LICENSE                       # GPL-3.0
```

`openings.js` is loaded with a plain `<script>` tag before the main script, so `CHESS_OPENINGS` is a global. The main script ends by calling `initStockfish()`, `initParticles()`, `loadSettings()` and `resetGame()`, in that order.

All game state is held in top-level `let` variables rather than in a class or store. The most important ones:

| Variable | Shape | Meaning |
| --- | --- | --- |
| `boardState` | 8×8 array of strings | `'wK'`, `'bP'`, `''`… Row 0 = rank 8, column 0 = file a |
| `turn` | `'w'` \| `'b'` | Side to move |
| `castlingRights` | `{wK, wQ, bK, bQ}` booleans | Cleared when the king or a rook leaves its start square |
| `enPassantTarget` | `[r, c]` or `null` | Square skipped by the last double pawn push |
| `moveHistory` | string array | Simplified SAN, used for the move log and opening matching |
| `gameStateHistory` | array of snapshots | Written by `saveGameState()` before every change; drives undo |
| `isDrunkAI`, `isSwitcharooActive`, `isRevolverActive` | booleans | Extras modes |
| `whiteTime`, `blackTime`, `clockIncrement` | seconds | Clock state |

## Runtime move flow

Human moves and Stockfish moves are both validated by `getLegalMoves()` and applied by `executeMove()`, which then hands the turn to the AI when needed.

```mermaid
flowchart LR
    P["Player move<br/>(drag or tap)"] --> L["getLegalMoves<br/>validates the move"]
    L --> E["executeMove<br/>single state change"]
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

Use a server rather than opening `index.html` as a `file://` URL: music loading and the Stockfish blob worker are more reliable over HTTP. An internet connection is still needed for Stockfish (cdnjs) and the piece images (Wikimedia).

Debugging tips:

- Every function and state variable is global, so you can inspect and drive the game from the DevTools console (`boardState`, `boardToFEN()`, `triggerAIMove()`).
- Saved settings live under the `localStorage` key `lokichess_settings`; delete it to return to defaults.
- Browsers block audio until the first click or tap, which is why `startMusicFirstTime()` is bound to the first `click`/`touchstart`.
- Test mobile behaviour with DevTools device emulation and on a real iOS device; v0.8.12 changed iOS touch handling.

## Key modules

The script is organised by feature. Approximate line numbers refer to `index.html` at v0.8.12.

| Area | Main functions | Lines |
| --- | --- | --- |
| Settings | `saveSettings`, `loadSettings`, `onDifficultyChange` | 890–964 |
| Clock | `initClocks`, `startClockTimer`, `updateClockUI`, `handleTimeout` | 966–1062 |
| Effects and audio | `initParticles`, `playSound`, `changeMusicTrack`, `playRandomTrack` | 1064–1260 |
| Openings | `checkAndAnnounceOpening`, `showSpeechBubble` | 1261–1308 |
| Extras | `offerDrink`, `activateSwitcharoo`, `executeSwitcharoo`, `activateRevolver` | 1372–1430 |
| Engine (Stockfish) | `initStockfish`, `triggerAIMove`, `animateAIMove`, `makeFallbackAIMove`, `boardToFEN` | 1490–1573, 2294–2392 |
| Game lifecycle | `resetGame`, `saveGameState`, `undoMove`, `requestHint` | 1575–1730 |
| Rendering and input | `drawBoard`, `startDrag`, `endDrag`, `handleSquareClick`, `animateMove` | 1821–2143 |
| Move execution | `executeMove`, `selectPromotion`, `triggerGameOver` | 2144–2292 |
| Move generation | `getPseudoMoves`, `getLegalMoves`, `isSquareAttacked`, `isKingInCheck`, `playerHasLegalMoves` | 2394–2496 |

### Move generation

`getPseudoMoves()` produces moves as `{r, c, type}`, where `type` is `normal`, `enPassant`, `castleK` or `castleQ`. `getLegalMoves()` filters them by playing each on a copy of the board and rejecting any that leave the king in check, then adds castling. The rules engine is only used for the human side and for validating Stockfish's moves; Stockfish does its own search.

### Executing a move

`executeMove(from, move, promoPiece)` is the single place where a move is applied, for both humans and the AI. In order, it:

1. Saves a snapshot for undo (`saveGameState()`).
2. Updates the board, en passant square and castling rights, and promotes pawns.
3. Appends the notation to `moveHistory`, refreshes the material score and adds the clock increment.
4. Calls `checkAndAnnounceOpening()`.
5. Switches `turn`, then detects checkmate or stalemate via `playerHasLegalMoves()`.
6. Schedules the AI reply (250 ms) or the next autoplay move (600 ms).

### Stockfish integration

`triggerAIMove()` sends `setoption name Skill Level`, `position fen <boardToFEN()>` and `go depth D movetime T`. `info depth` lines update the evaluation panel; the `bestmove` line either shows a hint or is played through `animateAIMove()` → `executeMove()`.

| Level | Key | Depth | Move time | Skill |
| --- | --- | --- | --- | --- |
| Toddler Loki | `toddler` | 1 | 100 ms | 0 |
| Puppy Loki | `puppy` | 1 | 150 ms | 3 |
| Loki | `loki` | 3 | 400 ms | 7 |
| Senior Loki (default) | `senior` | 12 | 1,500 ms | 20 |
| GM Loki | `gm` | 18 | 3,000 ms | 20 |
| Drunk Loki (one move) | — | 1 | 200 ms | 0 |
| Hints and autoplay for White | — | 18 | 2,500 ms | 20 |

### Opening library

`openings.js` maps a space-separated move sequence to a display text:

```js
"e4 e5 Nf3 Nc6 Bb5": "📖 Ruy Lopez (Spanish Opening)\nOne of the oldest and most deeply analyzed openings in chess history!",
```

After each move during the first 16 plies, `checkAndAnnounceOpening()` picks the longest key that prefixes `moveHistory.join(' ')`. To add an opening, add a line in that format; keys must match the notation `executeMove()` produces (see [Known issues](#known-issues)).

## Testing, release and deployment

Every push to `main` deploys the whole repository to GitHub Pages; there is no build step and no automated test suite.

**Deployment.** `.github/workflows/static.yml` runs on push to `main` or by manual dispatch. It checks out the repo, uploads `.` as the Pages artifact and deploys it with `actions/deploy-pages`. Deployments are serialised (`concurrency: pages`, no cancellation).

**Branching.** Work is done on `dev` and merged to `main` through pull requests. Merging to `main` is the release.

**Versioning.** The version string is hard-coded in the header (`<span class="version">v0.8.12</span>`). Bump it by hand in the same commit as the change and put the version in the commit message (e.g. "Improved mobile controls, v0.8.12").

**Manual test checklist before merging to `main`:**

- [ ] Play a game against Loki on each difficulty; the AI replies and the evaluation panel updates
- [ ] Castling on both sides, en passant, promotion (including under-promotion via the modal)
- [ ] Checkmate, stalemate and clock timeout end the game correctly
- [ ] Undo in AI mode (reverts two plies) and in PvP mode, including after game over
- [ ] Hint, autoplay start/stop, Drunk Loki, Switcharoo, Revolver
- [ ] An opening is announced (e.g. 1.e4 e5 2.Nf3 Nc6 3.Bb5 → Ruy Lopez)
- [ ] Settings persist after reload; music and sounds respect their toggles
- [ ] Drag and tap moves on desktop, Android and iOS

The rules engine (`getPseudoMoves`, `getLegalMoves`, `boardToFEN`) is self-contained enough to unit test: perft counts from known positions compared against published values would catch most move-generation bugs.

## Contributing

Fork the repo, branch from `dev`, keep the single-file structure, bump the version in the header, and open a pull request to `dev`.

LokiChess is GPL-3.0. If you distribute a modified version, state clearly that it has been modified and do not imply that it is created or endorsed by the original author (see [README.md](README.md)).

Code conventions:

- Pieces are two-letter codes: colour + type (`'wQ'`, `'bN'`).
- Coordinates are `[row, col]` with row 0 = rank 8; use `toAlgebraic(r, c)` for display.
- Call `saveGameState()` before any board change so undo keeps working.
- New settings must be added to both `saveSettings()` and `loadSettings()`.

## Known issues

| Issue | Where | Effect | Suggested fix |
| --- | --- | --- | --- |
| Pawn captures are logged without the file (`xd5` instead of `exd5`); no disambiguation (`Nbd2`) or `+` | `executeMove` notation | 31 of 113 opening keys contain a pawn capture and can never match | Generate proper SAN |
| Queenside castling checks c1/c8 twice and never d1/d8 for attacks | `getLegalMoves`, castling block | King may castle through an attacked square | Check column 3 instead of the second column 2 |
| Castling rights are not cleared when a rook is captured on its start square | `executeMove` | Castling can conjure a rook that no longer exists | Also clear rights when the target square is a rook corner |
| No 50-move rule, threefold repetition or insufficient-material draws; FEN always ends `0 1` | `executeMove`, `boardToFEN` | Games can run forever; Stockfish gets wrong move counters | Track the halfmove clock, fullmove number and position history |
| "Senior Loki (d8)" label, but the code uses depth 12 | difficulty `<select>` vs `triggerAIMove` | Misleading label | Align label and code |
| Music selector lists tracks 1–5 only | `#music-track` options | Tracks 6–8 only play in shuffle | Add the missing options |
| Engine and piece images come from third-party CDNs | `initStockfish`, `PIECE_IMAGES` | Game degrades offline or if a CDN changes | Vendor the files into the repo |

## Ideas for further development

- Extract the script into ES modules (rules, engine, UI) to make testing and review easier.
- Add a unit test harness with perft tests for the rules engine.
- PGN/FEN import and export.
- Upgrade to a current Stockfish WASM build.
