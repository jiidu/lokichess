// Coaching logic tests: judging moves, finding threats and explaining mistakes.
const test = require('node:test');
const assert = require('node:assert/strict');
const rules = require('../chess-rules.js');
const coach = require('../coach.js');

const cp = value => ({ type: 'cp', value });
const mate = value => ({ type: 'mate', value });

function explain(fen, playedUci, before, after) {
    const position = rules.parseFEN(fen);
    return coach.explainMistake(position, coach.findMove(position, playedUci), before, after);
}

function threatenedSquares(fen) {
    return coach.findThreatenedPieces('w', rules.parseFEN(fen).state).map(([row, col]) => rules.toAlgebraic(row, col));
}

function idea(fen, uci) {
    const position = rules.parseFEN(fen);
    return coach.describeIdea(position, coach.findMove(position, uci));
}

test('engine info lines are parsed, lines without a score are ignored', () => {
    assert.deepEqual(coach.parseEngineInfo('info depth 9 score cp -35 nodes 10 pv e7e5 g1f3'),
        { score: cp(-35), pv: ['e7e5', 'g1f3'] });
    assert.deepEqual(coach.parseEngineInfo('info depth 3 score mate 2 pv a1a8').score, mate(2));
    assert.equal(coach.parseEngineInfo('info depth 12 currmove e2e4 currmovenumber 1'), null);
});

test('centipawn loss compares both sides and ignores decided positions', () => {
    assert.equal(coach.centipawnLoss(cp(50), cp(250)), 300);
    assert.equal(coach.centipawnLoss(cp(50), cp(-80)), 0);
    assert.equal(coach.centipawnLoss(cp(1500), cp(-1100)), 0);
    assert.equal(coach.centipawnLoss(cp(0), mate(2)), 1000);
    assert.equal(coach.centipawnLoss(mate(3), cp(0)), 1000);
});

test('levels interrupt at different losses, and always for a missed mate in one', () => {
    const { beginner, hobbyist } = coach.COACH_LEVELS;
    assert.equal(coach.shouldInterrupt(cp(0), 150, beginner), false);
    assert.equal(coach.shouldInterrupt(cp(0), 150, hobbyist), true);
    assert.equal(coach.shouldInterrupt(mate(1), 0, beginner), true);
});

test('a good alternative loses little, but does not replace a mate in one', () => {
    assert.equal(coach.isGoodAlternative(cp(100), 40), true);
    assert.equal(coach.isGoodAlternative(cp(100), 80), false);
    assert.equal(coach.isGoodAlternative(mate(1), 0), false);
});

test('threats: undefended pieces and bad trades, not fair trades', () => {
    assert.deepEqual(threatenedSquares('4k3/8/8/3r4/8/3N4/8/4K3 w - - 0 1'), ['d3']);
    assert.deepEqual(threatenedSquares('4k3/8/8/3r4/8/3N4/4P3/4K3 w - - 0 1'), []);
    assert.deepEqual(threatenedSquares('4k3/8/8/4p3/3R4/4P3/8/4K3 w - - 0 1'), ['d4']);
});

test('threats: a pinned attacker cannot capture', () => {
    // The bishop on e7 is pinned to its king by the rook on e1.
    assert.deepEqual(threatenedSquares('4k3/4b3/8/8/7N/8/8/4R1K1 w - - 0 1'), []);
});

test('explains an undefended piece', () => {
    const result = explain('4k3/8/8/3r4/8/8/5N2/4K3 w - - 0 1', 'f2d3',
        { score: cp(-150), pv: ['e1e2'] }, { score: cp(550), pv: ['d5d3'] });
    assert.equal(result.kind, 'lost-piece');
    assert.match(result.focus, /Knight on d3/);
    assert.match(result.text, /Rook can take your Knight on d3, and nothing defends it/);
    assert.ok(result.reply);
});

test('explains a fork', () => {
    const result = explain('4k3/8/8/8/1n6/8/P7/R3K3 w - - 0 1', 'a2a3',
        { score: cp(200), pv: ['e1d2'] }, { score: cp(300), pv: ['b4c2', 'e1d2'] });
    assert.equal(result.kind, 'allowed-fork');
    assert.match(result.text, /Knight can go to c2/);
    assert.match(result.text, /Rook on a1/);
    assert.match(result.text, /King on e1/);
});

test('explains allowed mates, missed mates and missed captures', () => {
    const quiet = { score: cp(0), pv: ['e1e2'] };
    const start = '3qk3/8/8/3r4/8/2N5/8/4K3 w - - 0 1';
    assert.equal(explain(start, 'e1f1', quiet, { score: mate(1), pv: ['d5d1'] }).kind, 'allowed-mate');
    assert.equal(explain(start, 'e1f1', { score: mate(1), pv: ['c3d5'] }, { score: cp(0), pv: [] }).kind, 'missed-mate');

    const missed = explain('4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'e1f1',
        { score: cp(300), pv: ['c3d5'] }, { score: cp(200), pv: ['d5d8'] });
    assert.equal(missed.kind, 'missed-capture');
    assert.match(missed.text, /Rook on d5/);
    assert.equal(missed.reply, null);
});

test('does not make up a reason when no rule applies', () => {
    const result = explain(rules.toFEN(rules.parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR').state, 'w',
        { wK: true, wQ: true, bK: true, bQ: true }, null), 'f2f3',
    { score: cp(30), pv: ['e2e4'] }, { score: cp(90), pv: ['e7e5'] });
    assert.equal(result.kind, 'unclear');
    assert.equal(result.text, "Loki's strongest answer is e5.");
});

test('ideas describe the move without naming it', () => {
    assert.match(idea('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1', 'a1a8'), /checkmate/);
    assert.match(idea('4k3/8/8/3r4/8/2N5/8/4K3 w - - 0 1', 'c3d5'), /win material/);
    assert.match(idea('4k3/8/8/8/8/8/5PPP/4K2R w K - 0 1', 'e1g1'), /safety of your King/);
    assert.match(idea('4k3/8/8/8/8/8/PPPPPPPP/RNBQKBNR w KQ - 0 1', 'g1f3'), /Bring it into play/);
});

test('engine lines are written in SAN and stop at an illegal move', () => {
    const position = rules.parseFEN('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    assert.deepEqual(coach.lineToSAN(position, ['e2e4', 'e7e5', 'g1f3', 'b8c6'], 3), ['e4', 'e5', 'Nf3']);
    assert.deepEqual(coach.lineToSAN(position, ['e2e4', 'e2e4'], 3), ['e4']);
});

test('review picks the biggest mistakes in playing order', () => {
    const mistakes = [{ ply: 2, lossCp: 100 }, { ply: 8, lossCp: 900 }, { ply: 4, lossCp: 300 }];
    assert.deepEqual(coach.selectReviewMoments(mistakes, 2).map(mistake => mistake.ply), [4, 8]);
});
