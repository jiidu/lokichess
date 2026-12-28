// Lesson tests: every step in lessons.js must be legal and solvable.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const rules = require('../chess-rules.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'lessons.js'), 'utf8');
const lessons = vm.runInNewContext(source + '\n;CHESS_LESSONS');
const steps = lessons.flatMap(lesson => lesson.steps);

// More than enough for the lessons; stops a search that cannot succeed.
const MAX_CAPTURE_MOVES = 8;

function hasBlackPieces(state) {
    return state.flat().some(piece => piece[0] === 'b');
}

// Breadth-first search with only White moving, as in the lesson itself.
function canCaptureAll(fen) {
    let boards = [rules.parseFEN(fen).state];
    const seen = new Set();
    for (let depth = 0; depth < MAX_CAPTURE_MOVES; depth++) {
        const next = [];
        for (const state of boards) {
            for (const { from, move } of rules.getAllLegalMoves('w', state, {}, null)) {
                const after = rules.applyMove(state, from, move, 'Q', {}).state;
                if (!hasBlackPieces(after)) return true;
                const key = JSON.stringify(after);
                if (seen.has(key)) continue;
                seen.add(key);
                next.push(after);
            }
        }
        boards = next;
    }
    return false;
}

function assertLineIsLegal({ id, fen, line }) {
    let { state, turn, castlingRights, enPassantTarget } = rules.parseFEN(fen);
    for (const san of line) {
        const found = rules.sanToMove(san, state, turn, castlingRights, enPassantTarget);
        assert.ok(found, `${id}: ${san} is not legal`);
        const written = rules.moveToSAN(state, found.from, found.move, found.promo, castlingRights, enPassantTarget);
        assert.equal(written, san, id);
        const after = rules.applyMove(state, found.from, found.move, found.promo, castlingRights);
        ({ state, castlingRights, enPassantTarget } = after);
        turn = rules.opponent(turn);
    }
}

test('lesson step ids are unique', () => {
    assert.equal(new Set(steps.map(step => step.id)).size, steps.length);
});

for (const step of steps) {
    test(`lesson ${step.id} can be solved`, () => {
        assert.equal(rules.parseFEN(step.fen).turn, 'w');
        if (step.captureAll) {
            assert.ok(canCaptureAll(step.fen));
        } else {
            assert.equal(step.line.length % 2, 1, 'the player makes the last move');
            assertLineIsLegal(step);
        }
    });
}
