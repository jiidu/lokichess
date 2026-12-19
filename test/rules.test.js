// Rules engine tests. Run with: npm test (Node.js 18+, no dependencies)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const R = require('../chess-rules.js');

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

function perftFEN(fen, depth) {
    const p = R.parseFEN(fen);
    return R.perft(p.state, p.turn, p.castlingRights, p.enPassantTarget, depth);
}

// Reference values: https://www.chessprogramming.org/Perft_Results
const PERFT_CASES = [
    { name: 'start position', fen: START, counts: [20, 400, 8902, 197281] },
    { name: 'Kiwipete', fen: 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', counts: [48, 2039, 97862] },
    { name: 'position 3', fen: '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', counts: [14, 191, 2812, 43238] },
    { name: 'position 4', fen: 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', counts: [6, 264, 9467] },
    { name: 'position 4 mirrored', fen: 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1', counts: [6, 264, 9467] },
    { name: 'position 5', fen: 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', counts: [44, 1486, 62379] },
    { name: 'position 6', fen: 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', counts: [46, 2079, 89890] }
];

for (const { name, fen, counts } of PERFT_CASES) {
    test(`perft: ${name}`, () => {
        counts.forEach((expected, i) => assert.equal(perftFEN(fen, i + 1), expected, `depth ${i + 1}`));
    });
}

function castlingMoves(fen) {
    const p = R.parseFEN(fen);
    const king = R.findKing(p.turn, p.state);
    return R.getLegalMoves(king[0], king[1], p.state, p.castlingRights, p.enPassantTarget)
        .filter(m => m.type.startsWith('castle')).map(m => m.type).sort();
}

test('castling: a pawn attacking f1 forbids O-O', () => {
    assert.deepEqual(castlingMoves('4k3/8/8/8/8/8/4p3/R3K2R w KQ - 0 1'), []);
    assert.deepEqual(castlingMoves('4k3/8/8/8/8/8/6p1/R3K2R w KQ - 0 1'), ['castleQ']);
});

test('castling: an attacked d1 forbids O-O-O, an attacked b1 does not', () => {
    assert.deepEqual(castlingMoves('3rk3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), ['castleK']);
    assert.deepEqual(castlingMoves('1r2k3/8/8/8/8/8/8/R3K2R w KQ - 0 1'), ['castleK', 'castleQ']);
});

test('castling: needs the rook on its corner even if the right is still set', () => {
    assert.deepEqual(castlingMoves('4k3/8/8/8/8/8/8/4K2R w KQ - 0 1'), ['castleK']);
});

test('castling rights are lost when a rook is captured on its corner', () => {
    const p = R.parseFEN('r3k2r/8/8/8/8/8/6B1/R3K2R w KQkq - 0 1');
    // Bg2xa8 captures the black queenside rook.
    const after = R.applyMove(p.state, [6, 6], { r: 0, c: 0, type: 'normal' }, 'Q', p.castlingRights);
    assert.equal(after.castlingRights.bQ, false);
    assert.equal(after.castlingRights.bK, true);
});

function san(fen, from, to, promo) {
    const p = R.parseFEN(fen);
    const sq = s => [8 - +s[1], s.charCodeAt(0) - 97];
    const [fr, fc] = sq(from), [tr, tc] = sq(to);
    const move = R.getLegalMoves(fr, fc, p.state, p.castlingRights, p.enPassantTarget).find(m => m.r === tr && m.c === tc);
    assert.ok(move, `${from}-${to} should be legal`);
    return R.moveToSAN(p.state, [fr, fc], move, promo, p.castlingRights, p.enPassantTarget);
}

test('SAN: pawn captures include the file', () => {
    assert.equal(san('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2', 'e4', 'd5'), 'exd5');
});

test('SAN: en passant', () => {
    assert.equal(san('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'e5', 'd6'), 'exd6');
});

test('SAN: disambiguation by file, rank and square', () => {
    assert.equal(san('4k3/8/8/8/8/8/3P4/RN2K1N1 w - - 0 1', 'b1', 'c3'), 'Nc3');
    assert.equal(san('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1', 'b1', 'd2'), 'Nbd2');
    assert.equal(san('4k3/8/8/8/R7/8/8/R3K3 w - - 0 1', 'a1', 'a2'), 'R1a2');
    assert.equal(san('4k3/8/8/8/8/Q7/8/Q1Q1K3 w - - 0 1', 'a1', 'b2'), 'Qa1b2');
});

test('SAN: promotion, check and mate', () => {
    assert.equal(san('7k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7', 'e8', 'Q'), 'e8=Q+');
    assert.equal(san('7k/4P3/8/8/8/8/8/4K3 w - - 0 1', 'e7', 'e8', 'N'), 'e8=N');
    assert.equal(san('6k1/5ppp/8/8/8/8/8/R3K3 w Q - 0 1', 'a1', 'a8'), 'Ra8#');
    assert.equal(san('4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', 'e1', 'c1'), 'O-O-O');
});

test('FEN round trip and safe castling field', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 3 17';
    const p = R.parseFEN(fen);
    assert.equal(R.toFEN(p.state, p.turn, p.castlingRights, p.enPassantTarget, 3, 17), fen);
    // Rights without a rook on the corner are not written to the FEN.
    const q = R.parseFEN('4k3/8/8/8/8/8/8/4K2R w KQ - 0 1');
    assert.equal(R.toFEN(q.state, q.turn, q.castlingRights, null).split(' ')[2], 'K');
});

test('insufficient material', () => {
    const ins = fen => R.isInsufficientMaterial(R.parseFEN(fen).state);
    assert.equal(ins('4k3/8/8/8/8/8/8/4K3 w - - 0 1'), true);
    assert.equal(ins('4k3/8/8/8/8/8/8/4KN2 w - - 0 1'), true);
    assert.equal(ins('4k3/8/8/8/8/8/8/2B1KB2 w - - 0 1'), false); // opposite-coloured bishops
    assert.equal(ins('4kb2/8/8/8/8/8/8/4K1B1 w - - 0 1'), true);   // f8 and g1: same colour
    assert.equal(ins('4k3/8/8/8/8/8/8/4KNN1 w - - 0 1'), false);
    assert.equal(ins('4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'), false);
});

test('repetition key ignores an en passant square that cannot be used', () => {
    const p = R.parseFEN('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    assert.equal(R.positionKey(p.state, p.turn, p.castlingRights, p.enPassantTarget).endsWith(' -'), true);
});

test('every opening in openings.js is a legal line written in correct SAN', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'openings.js'), 'utf8');
    const openings = vm.runInNewContext(src + '\n;CHESS_OPENINGS');
    const problems = [];
    for (const line of Object.keys(openings)) {
        let p = R.parseFEN(START);
        for (const token of line.split(' ')) {
            const found = R.sanToMove(token, p.state, p.turn, p.castlingRights, p.enPassantTarget);
            const written = found && R.moveToSAN(p.state, found.from, found.move, found.promo, p.castlingRights, p.enPassantTarget);
            if (!found || written !== token) {
                problems.push(`"${line}": ${token}${written ? ` (should be ${written})` : ' is illegal'}`);
                break;
            }
            const next = R.applyMove(p.state, found.from, found.move, found.promo, p.castlingRights);
            p = { state: next.state, turn: R.opponent(p.turn), castlingRights: next.castlingRights, enPassantTarget: next.enPassantTarget };
        }
    }
    assert.deepEqual(problems, []);
});
