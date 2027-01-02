# LokiChess
LokiChess - a free, open source chess game for the browser.

**Play now: https://lokichess.com**

![A game of chess in the middlegame, with the turn and the evaluation above the board and the game buttons beside it](docs/screenshot.webp)

<img src="docs/screenshot-phone.webp" width="280" alt="The New game dialog on a phone, with Loki, a friend or learning to choose from">

More games by me: [Jiidu's Workshop](https://jiidu.github.io/workshop/#games).

## Features

- Play chess in your browser against Loki, a Stockfish 19 AI with five difficulty levels, or against a friend
- **Learn with Loki** (the Learn button): Loki coaches your game, asks "are you sure?" when you slip, gives hints step by step and reviews your biggest mistakes afterwards; includes lessons from how the pieces move to forks, pins and skewers
- Live evaluation, best-line display, hints and autoplay
- Recognises more than 100 openings, gambits and traps
- Chess clock with Fischer increments
- Copy the move log to the clipboard or download it as a text file (PGN format)
- Full chess rules: castling, en passant, promotion, and draws by stalemate, threefold repetition, the 50-move rule and insufficient material
- No installation, no build step and no external services: everything is served from this repository
- Open-source code under the GPL v3

For developers, see [DEVELOPER.md](DEVELOPER.md).

## License

Copyright (C) 2026 [JP Hakoluoto](https://github.com/jiidu)

LokiChess is free software: you can redistribute it and/or modify it
under the terms of the GNU General Public License as published by the
Free Software Foundation, either version 3 of the License, or
(at your option) any later version.

LokiChess is distributed in the hope that it will be useful, but
WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the GNU
General Public License for more details.

Copyright (c) 2026 JP Hakoluoto

The license includes **additional terms under Section 7 of the GPL v3**
(see the top of [LICENSE](LICENSE)). In short, if you fork, copy or
modify LokiChess you must:

1. **Credit the original project and its author** in your README, in the
   source file copyright notices and in the Credits/About view of the
   game, for example: *Based on LokiChess by JP Hakoluoto –
   https://github.com/jiidu/lokichess*.
2. **Mark modified versions** clearly as changed, with the date of the
   changes.
3. **Not imply endorsement**: do not present a modified version as the
   original or as created or endorsed by JP Hakoluoto.

## Third-Party Software

LokiChess uses the Stockfish chess engine through
[Stockfish.js](https://github.com/nmrugg/stockfish.js) 19 (lite,
single-threaded WASM build), included in the `engine/` directory.

Stockfish is free software distributed under the terms of the GNU
General Public License, version 3 or later.
Copyright © the Stockfish developers.
Stockfish.js is Copyright © Chess.com, LLC and Nathan Rugg, GPL v3.
The engine's license text is in [engine/Copying.txt](engine/Copying.txt).

Source code:

- https://github.com/official-stockfish/Stockfish
- https://github.com/nmrugg/stockfish.js

The Stockfish source code and its license remain subject to the
GNU General Public License version 3 or later. The additional terms
above do not apply to Stockfish.

The chess piece images in `chess_images/pieces/` are by
[Colin M.L. Burnett (Cburnett)](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces),
from Wikimedia Commons, used under the GNU GPL (they are also available
under the BSD license, GFDL and CC BY-SA 3.0).

## Music

The music in `chess_music/` is by JP Hakoluoto, made with
[Suno](https://suno.com).

## Contributions and Modified Versions

Ideas, code and media are all welcome! I make my projects in the hope that others will enjoy them and find them useful too, so feel free to join in. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

You are welcome to fork, modify, and distribute LokiChess in accordance
with the GNU GPLv3 license and the additional terms in [LICENSE](LICENSE).

## Contact

For questions about LokiChess or commercial support, open an
[issue](https://github.com/jiidu/lokichess/issues).
