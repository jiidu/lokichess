/*
 * coach.js - LokiChess coaching logic for the Learn with Loki mode
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 *
 * Pure functions with no DOM or engine access: they turn Stockfish's output into
 * judgements and explanations. The player is always White and Loki is Black.
 *
 * Position: { state, turn, castlingRights, enPassantTarget }, as in chess-rules.js.
 * Score:    { type: 'cp' | 'mate', value }, from the side to move, as in UCI.
 */
(function (root) {
    'use strict';

    const isNode = typeof module !== 'undefined' && module.exports;
    const rules = isNode ? require('./chess-rules.js') : root;
    const { PIECE_NAMES, PIECE_VALUES } = rules;

    const PLAYER = 'w';
    const LOKI = 'b';

    // Beyond ten pawns the game is decided, so a bigger number teaches nothing:
    // going from +15 to +11 must not count as a mistake.
    const MAX_SCORE_CP = 1000;

    // Capturing order in an exchange: the king goes last although its material value is 0.
    const KING_EXCHANGE_VALUE = 100;
    const MINOR_PIECE_VALUE = 3;
    const FORK_MIN_TARGETS = 2;

    // interruptLossCp: smallest loss in centipawns that Loki interrupts for (one pawn is 100).
    // opponent: how well Loki plays, a key of DIFFICULTY_LEVELS in game-state.js.
    const COACH_LEVELS = {
        beginner: { opponent: 'puppy', interruptLossCp: 200, showsThreats: true, showsContinuation: false },
        hobbyist: { opponent: 'loki', interruptLossCp: 100, showsThreats: false, showsContinuation: true }
    };
    // Mistakes from this size on are kept for the review after the game.
    const REVIEW_LOSS_CP = 100;
    // Differences this small are within the noise of a short search.
    const GOOD_MOVE_LOSS_CP = 50;

    /* ---------- Engine output ---------- */

    // Depth, score and best line of a UCI "info" line, or null if it has no score.
    function parseEngineInfo(line) {
        const scoreMatch = line.match(/ score (cp|mate) (-?\d+)/);
        if (!scoreMatch) return null;
        const pvMatch = line.match(/ pv (.+)/);
        return {
            score: { type: scoreMatch[1], value: parseInt(scoreMatch[2], 10) },
            pv: pvMatch ? pvMatch[1].trim().split(/\s+/) : []
        };
    }

    function scoreToCentipawns(score) {
        if (score.type === 'mate') return score.value > 0 ? MAX_SCORE_CP : -MAX_SCORE_CP;
        return Math.max(-MAX_SCORE_CP, Math.min(MAX_SCORE_CP, score.value));
    }

    const isMateInOne = score => score.type === 'mate' && score.value === 1;

    // Centipawns the player lost with a move. The first score is from the player's side
    // (before the move), the second from Loki's side (after it).
    function centipawnLoss(scoreBefore, scoreAfter) {
        const loss = scoreToCentipawns(scoreBefore) + scoreToCentipawns(scoreAfter);
        return Math.max(0, loss);
    }

    // A missed mate in one is always worth a stop, even if the player is still winning.
    function shouldInterrupt(scoreBefore, lossCp, level) {
        return isMateInOne(scoreBefore) || lossCp >= level.interruptLossCp;
    }

    // About as good as the best move. When there was a mate in one, only a mate will do.
    function isGoodAlternative(scoreBefore, lossCp) {
        return !isMateInOne(scoreBefore) && lossCp <= GOOD_MOVE_LOSS_CP;
    }

    /* ---------- Board analysis ---------- */

    function exchangeValue(piece) {
        return piece[1] === 'K' ? KING_EXCHANGE_VALUE : PIECE_VALUES[piece[1]];
    }

    // Square of the cheapest piece that can legally capture on (row, col), or null.
    function findCheapestAttacker(row, col, attackerColor, state) {
        let cheapest = null;
        rules.forEachPiece(state, (fromRow, fromCol, piece) => {
            if (piece[0] !== attackerColor) return;
            if (cheapest && exchangeValue(piece) >= exchangeValue(cheapest.piece)) return;
            const canCapture = rules.getLegalMoves(fromRow, fromCol, state, null, null)
                .some(move => move.r === row && move.c === col);
            if (canCapture) cheapest = { piece, square: [fromRow, fromCol] };
        });
        return cheapest;
    }

    // Material the attacker wins by starting captures on (row, col), when both sides always
    // capture with their cheapest piece and stop when it no longer pays. 0 if nothing.
    function captureGain(row, col, attackerColor, state) {
        const attacker = findCheapestAttacker(row, col, attackerColor, state);
        if (!attacker) return 0;

        const board = rules.cloneBoard(state);
        board[row][col] = attacker.piece;
        board[attacker.square[0]][attacker.square[1]] = '';
        const recaptureGain = captureGain(row, col, rules.opponent(attackerColor), board);
        return Math.max(0, exchangeValue(state[row][col]) - recaptureGain);
    }

    // Squares of the given side's pieces that the opponent could win right now.
    function findThreatenedPieces(color, state) {
        const threatened = [];
        rules.forEachPiece(state, (row, col, piece) => {
            if (piece[0] !== color || piece[1] === 'K') return;
            if (captureGain(row, col, rules.opponent(color), state) > 0) threatened.push([row, col]);
        });
        return threatened;
    }

    // "Knight on e5"
    function describePiece(state, row, col) {
        return `${PIECE_NAMES[state[row][col][1]]} on ${rules.toAlgebraic(row, col)}`;
    }

    function findMove(position, uci) {
        return uci ? rules.uciToMove(uci, position.state, position.castlingRights, position.enPassantTarget) : null;
    }

    function positionAfter(position, { from, move, promotion }) {
        const result = rules.applyMove(position.state, from, move, promotion, position.castlingRights);
        return {
            state: result.state,
            turn: rules.opponent(position.turn),
            castlingRights: result.castlingRights,
            enPassantTarget: result.enPassantTarget
        };
    }

    function moveNotation(position, { from, move, promotion }) {
        return rules.moveToSAN(position.state, from, move, promotion, position.castlingRights, position.enPassantTarget);
    }

    // The first moves of an engine line in SAN; stops at a move that is not legal.
    function lineToSAN(position, uciMoves, maxMoves) {
        const notations = [];
        let current = position;
        for (const uci of uciMoves.slice(0, maxMoves)) {
            const found = findMove(current, uci);
            if (!found) break;
            notations.push(moveNotation(current, found));
            current = positionAfter(current, found);
        }
        return notations;
    }

    /* ---------- Explaining mistakes ---------- */

    // Each finder returns { focus, text } or null. `focus` is the gentle nudge shown first,
    // `text` the full reason. They only claim what can be checked on the board.

    function findAllowedMate({ scoreAfter }) {
        if (scoreAfter.type !== 'mate' || scoreAfter.value <= 0) return null;
        const text = scoreAfter.value === 1
            ? 'Loki can checkmate you on the next move!'
            : `Loki can force checkmate in ${scoreAfter.value} moves.`;
        return { focus: 'Is your King safe?', text };
    }

    function findMissedMate({ scoreBefore }) {
        if (!isMateInOne(scoreBefore)) return null;
        return { focus: "There is something even better: look at Loki's King!", text: 'You had checkmate in one move.' };
    }

    function findLostPiece({ position, played, after, reply }) {
        if (!reply) return null;
        const { r: row, c: col } = reply.move;
        const victim = after.state[row][col];
        if (!victim) return null;

        // Losing a rook after taking a queen is not what went wrong.
        const takenByPlayer = position.state[played.move.r][played.move.c];
        const alreadyWon = takenByPlayer ? PIECE_VALUES[takenByPlayer[1]] : 0;
        if (captureGain(row, col, LOKI, after.state) <= alreadyWon) return null;

        const piece = describePiece(after.state, row, col);
        const attacker = PIECE_NAMES[after.state[reply.from[0]][reply.from[1]][1]];
        const isDefended = rules.isSquareAttacked(row, col, PLAYER, after.state);
        const text = isDefended
            ? `Loki's ${attacker} can take your ${piece}. It is defended, but the trade costs you more than Loki.`
            : `Loki's ${attacker} can take your ${piece}, and nothing defends it.`;
        return { focus: `Take another look at your ${piece}.`, text };
    }

    // Player's pieces that the piece on (row, col) attacks and that are worth attacking.
    function findForkTargets(row, col, state) {
        const attackerValue = exchangeValue(state[row][col]);
        return rules.getPseudoMoves(row, col, state, null).filter(({ r, c }) => {
            const target = state[r][c];
            if (!target) return false;
            const isLoose = PIECE_VALUES[target[1]] >= MINOR_PIECE_VALUE && !rules.isSquareAttacked(r, c, PLAYER, state);
            return exchangeValue(target) > attackerValue || isLoose;
        });
    }

    function findAllowedFork({ after, reply }) {
        if (!reply) return null;
        const { r: row, c: col } = reply.move;
        const { state } = positionAfter(after, reply);
        if (captureGain(row, col, PLAYER, state) > 0) return null;

        const targets = findForkTargets(row, col, state);
        if (targets.length < FORK_MIN_TARGETS) return null;

        const names = targets.slice(0, FORK_MIN_TARGETS).map(({ r, c }) => describePiece(state, r, c));
        const attacker = PIECE_NAMES[state[row][col][1]];
        return {
            focus: `Watch Loki's ${attacker}.`,
            text: `Fork! Loki's ${attacker} can go to ${rules.toAlgebraic(row, col)} and attack ` +
                `your ${names.join(' and your ')} at the same time.`
        };
    }

    function findMissedCapture({ position, best }) {
        if (!best) return null;
        const { r: row, c: col } = best.move;
        if (!position.state[row][col] || captureGain(row, col, PLAYER, position.state) <= 0) return null;
        return {
            focus: "Is one of Loki's pieces up for grabs?",
            text: `You missed a chance to take Loki's ${describePiece(position.state, row, col)}.`
        };
    }

    // Most serious first; the first one that applies is shown.
    const MISTAKE_FINDERS = [
        { kind: 'allowed-mate', find: findAllowedMate },
        { kind: 'missed-mate', find: findMissedMate },
        { kind: 'lost-piece', find: findLostPiece },
        { kind: 'allowed-fork', find: findAllowedFork },
        { kind: 'missed-capture', find: findMissedCapture }
    ];
    // Reasons about the position before the move; Loki's reply does not illustrate them.
    const MISSED_CHANCE_KINDS = ['missed-mate', 'missed-capture'];

    // Why a move was a mistake. `before` and `after` are the engine's { score, pv } for the
    // position before the move and after it. Returns { kind, focus, text, reply }.
    function explainMistake(position, played, before, after) {
        const positionAfterMove = positionAfter(position, played);
        const context = {
            position,
            played,
            after: positionAfterMove,
            scoreBefore: before.score,
            scoreAfter: after.score,
            best: findMove(position, before.pv[0]),
            reply: findMove(positionAfterMove, after.pv[0])
        };

        for (const { kind, find } of MISTAKE_FINDERS) {
            const finding = find(context);
            if (!finding) continue;
            return { kind, ...finding, reply: MISSED_CHANCE_KINDS.includes(kind) ? null : context.reply };
        }

        // No rule applies: show the answer instead of making up a reason.
        const text = context.reply
            ? `Loki's strongest answer is ${moveNotation(positionAfterMove, context.reply)}.`
            : 'There was a stronger move.';
        return { kind: 'unclear', focus: 'There is a stronger move here.', text, reply: context.reply };
    }

    /* ---------- Hints ---------- */

    // The idea behind a good move without naming the move, for the first hint.
    function describeIdea(position, { from, move, promotion }) {
        const { state } = position;
        const piece = state[from[0]][from[1]];
        const notation = moveNotation(position, { from, move, promotion });

        if (notation.endsWith('#')) return 'You can checkmate Loki right now!';
        if (notation.includes('=')) return 'One of your Pawns is ready for a promotion.';
        if (state[move.r][move.c] && captureGain(move.r, move.c, PLAYER, state) > 0) {
            return "You can win material. Which of Loki's pieces is not safe?";
        }
        const isInDanger = findThreatenedPieces(PLAYER, state).some(([row, col]) => row === from[0] && col === from[1]);
        if (isInDanger) return 'One of your pieces is in danger. Can you save it?';
        if (move.type.startsWith('castle')) return 'Think about the safety of your King.';
        if (notation.endsWith('+')) return "Look for a check that makes Loki's King uncomfortable.";
        const isUndeveloped = 'NB'.includes(piece[1]) && from[0] === state.length - 1;
        if (isUndeveloped) return 'One of your Knights or Bishops is still at home. Bring it into play!';
        return 'Look for a calm move that improves your position.';
    }

    /* ---------- Review ---------- */

    // The most expensive mistakes, in the order they were played.
    function selectReviewMoments(mistakes, maxMoments) {
        return [...mistakes]
            .sort((first, second) => second.lossCp - first.lossCp)
            .slice(0, maxMoments)
            .sort((first, second) => first.ply - second.ply);
    }

    const api = {
        COACH_LEVELS,
        REVIEW_LOSS_CP,
        GOOD_MOVE_LOSS_CP,
        parseEngineInfo,
        centipawnLoss,
        shouldInterrupt,
        isGoodAlternative,
        captureGain,
        findThreatenedPieces,
        describePiece,
        findMove,
        positionAfter,
        moveNotation,
        lineToSAN,
        explainMistake,
        describeIdea,
        selectReviewMoments
    };

    if (isNode) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
