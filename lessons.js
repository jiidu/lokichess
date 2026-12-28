// lessons.js - Lessons for the Learn with Loki mode
// Part of LokiChess, Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
// Licensed under the GNU GPL v3 or later with additional terms (see LICENSE).
//
// White (the player) is always to move. A step has one of two goals:
//   captureAll: true  - capture every black piece; Black does not move
//   line: [...]       - play these moves in SAN; every second move is Black's reply
// A step's id is stored in the player's progress, so do not change it.
// `npm test` checks that every step can be solved.
const CHESS_LESSONS = [
    {
        title: '♟️ How the pieces move',
        steps: [
            {
                id: 'move-rook',
                text: 'The Rook moves in straight lines, as far as it likes. Capture both Pawns!',
                fen: '8/8/8/3p3p/8/8/8/3R4 w - - 0 1',
                captureAll: true
            },
            {
                id: 'move-bishop',
                text: 'The Bishop moves diagonally, so it always stays on squares of the same colour. Capture both Pawns!',
                fen: '8/4p3/8/6p1/8/8/8/2B5 w - - 0 1',
                captureAll: true
            },
            {
                id: 'move-queen',
                text: 'The Queen is a Rook and a Bishop in one: the strongest piece. Capture all the Pawns!',
                fen: '8/8/3p4/8/8/p6p/8/3Q4 w - - 0 1',
                captureAll: true
            },
            {
                id: 'move-knight',
                text: 'The Knight moves in an L: two squares one way and one to the side. It can jump over other pieces!',
                fen: '8/8/5p2/3p4/8/2p5/8/1N6 w - - 0 1',
                captureAll: true
            },
            {
                id: 'move-king',
                text: 'The King moves one square in any direction, but never to a square that is under attack.',
                fen: '8/8/8/3p4/8/4p3/8/4K3 w - - 0 1',
                captureAll: true
            },
            {
                id: 'move-pawn',
                text: 'A Pawn moves forward one square, or two from its starting square. It captures diagonally!',
                fen: '8/8/2p5/3p4/8/8/4P3/8 w - - 0 1',
                captureAll: true
            }
        ]
    },
    {
        title: '✨ Special moves',
        steps: [
            {
                id: 'special-castling',
                text: 'Castling hides the King and wakes up the Rook. Move the King two squares towards the Rook.',
                fen: '4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1',
                line: ['O-O']
            },
            {
                id: 'special-promotion',
                text: 'A Pawn that reaches the last rank becomes another piece. Promote it to a Queen!',
                fen: '7k/4P3/8/8/8/8/8/4K3 w - - 0 1',
                line: ['e8=Q+']
            },
            {
                id: 'special-en-passant',
                text: 'Loki just moved a Pawn two squares, right next to yours. You can capture it as if it had moved only one: en passant!',
                fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
                line: ['exd6']
            }
        ]
    },
    {
        title: '👑 Check and checkmate',
        steps: [
            {
                id: 'mate-escape',
                text: 'Your King is in check! You can move it, block the check or capture the attacker. Capture is best here.',
                fen: '4r1k1/5ppp/8/1B6/8/8/3P1P2/3QKR2 w - - 0 1',
                line: ['Bxe8']
            },
            {
                id: 'mate-back-rank',
                text: "Loki's King is trapped behind its own Pawns. Give checkmate on the back rank!",
                fen: '6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1',
                line: ['Ra8#']
            },
            {
                id: 'mate-ladder',
                text: 'Two Rooks work like a ladder: one guards a rank, the other gives check on the next. Checkmate!',
                fen: '4k3/7R/8/8/8/8/8/R5K1 w - - 0 1',
                line: ['Ra8#']
            },
            {
                id: 'mate-queen',
                text: 'The Queen needs a helper: put her next to the King, protected by yours. Checkmate!',
                fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1',
                line: ['Qg7#']
            },
            {
                id: 'mate-not-stalemate',
                text: 'Be careful: if Loki has no legal move but is not in check, it is stalemate, a draw. Find the checkmate!',
                fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1',
                line: ['Qc8#']
            },
            {
                id: 'mate-smothered',
                text: "Loki's King is surrounded by its own pieces. Only one piece can jump in: smothered mate!",
                fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
                line: ['Nf7#']
            }
        ]
    },
    {
        title: '⚔️ Tactics',
        steps: [
            {
                id: 'tactic-free-piece',
                text: 'Before every move, ask: is anything undefended? Take the free piece!',
                fen: '4k3/pp3ppp/8/3n4/8/8/PP3PPP/3RK3 w - - 0 1',
                line: ['Rxd5']
            },
            {
                id: 'tactic-knight-fork',
                text: 'A fork attacks two pieces at once. Attack the King and the Rook with your Knight, then collect the Rook!',
                fen: 'r3k3/ppp2ppp/8/3N4/8/8/PPP2PPP/4K3 w - - 0 1',
                line: ['Nxc7+', 'Kd8', 'Nxa8']
            },
            {
                id: 'tactic-pawn-fork',
                text: 'Even a Pawn can fork. Attack both Knights with one move!',
                fen: '4k3/ppp2ppp/8/2n1n3/8/8/PPPP1PPP/2B1KB2 w - - 0 1',
                line: ['d4']
            },
            {
                id: 'tactic-pin',
                text: "Loki's Knight is pinned: if it moved, your Bishop would hit the King. Attack it with a Pawn!",
                fen: '4k3/ppp2ppp/2n5/1B6/3P4/8/PPP2PPP/4K3 w - - 0 1',
                line: ['d5']
            },
            {
                id: 'tactic-skewer',
                text: 'A skewer attacks a valuable piece with another one behind it. Check the King, then take the Queen!',
                fen: '4q3/8/8/4k3/8/8/6K1/R7 w - - 0 1',
                line: ['Re1+', 'Kd6', 'Rxe8']
            },
            {
                id: 'tactic-discovered-attack',
                text: 'Your Knight blocks your Rook. Move it with a discovered check, and attack the Queen at the same time!',
                fen: '4k3/6pp/q7/8/4N3/8/6PP/4R1K1 w - - 0 1',
                line: ['Nc5+', 'Kf7', 'Nxa6']
            }
        ]
    }
];
