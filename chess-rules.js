/*
 * chess-rules.js - LokiChess rules engine
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 *
 * Pure functions with no DOM access, so the same code runs in the browser
 * (functions become globals) and in Node.js tests (module.exports).
 *
 * Board: 8x8 array of strings ('wK', 'bP', '' ...). Row 0 = rank 8, column 0 = file a.
 * Move:  { r, c, type } where type is 'normal' | 'enPassant' | 'castleK' | 'castleQ'.
 */
(function (root) {
    'use strict';

    const FILES = 'abcdefgh';
    const KNIGHT_STEPS = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
    const KING_STEPS = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
    const ROOK_DIRS = [[-1,0],[1,0],[0,-1],[0,1]];
    const BISHOP_DIRS = [[-1,-1],[-1,1],[1,-1],[1,1]];

    const inBounds = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
    const opponent = color => (color === 'w' ? 'b' : 'w');
    const cloneBoard = state => state.map(row => [...row]);
    const toAlgebraic = (r, c) => FILES[c] + (8 - r);

    /* ---------- Move generation ---------- */

    // Moves for the piece on (r, c), ignoring checks and castling.
    function getPseudoMoves(r, c, state, epTarget) {
        const piece = state[r][c];
        if (!piece) return [];
        const color = piece[0], type = piece[1], moves = [];
        const addMove = (tr, tc) => {
            if (!inBounds(tr, tc)) return false;
            const target = state[tr][tc];
            if (target && target[0] === color) return false;
            moves.push({ r: tr, c: tc, type: 'normal' });
            return !target;
        };

        if (type === 'P') {
            const dir = color === 'w' ? -1 : 1, startRow = color === 'w' ? 6 : 1;
            if (inBounds(r + dir, c) && !state[r + dir][c]) {
                moves.push({ r: r + dir, c, type: 'normal' });
                if (r === startRow && !state[r + 2 * dir][c]) moves.push({ r: r + 2 * dir, c, type: 'normal' });
            }
            for (const dc of [-1, 1]) {
                const tr = r + dir, tc = c + dc;
                if (!inBounds(tr, tc)) continue;
                const target = state[tr][tc];
                if (target && target[0] !== color) moves.push({ r: tr, c: tc, type: 'normal' });
                else if (!target && epTarget && epTarget[0] === tr && epTarget[1] === tc) {
                    const victim = state[r][tc];
                    if (victim === opponent(color) + 'P') moves.push({ r: tr, c: tc, type: 'enPassant' });
                }
            }
        } else if (type === 'N') {
            KNIGHT_STEPS.forEach(([dr, dc]) => addMove(r + dr, c + dc));
        } else if (type === 'K') {
            KING_STEPS.forEach(([dr, dc]) => addMove(r + dr, c + dc));
        } else {
            const dirs = [];
            if (type === 'R' || type === 'Q') dirs.push(...ROOK_DIRS);
            if (type === 'B' || type === 'Q') dirs.push(...BISHOP_DIRS);
            dirs.forEach(([dr, dc]) => {
                let tr = r + dr, tc = c + dc;
                while (addMove(tr, tc)) { tr += dr; tc += dc; }
            });
        }
        return moves;
    }

    // True if any piece of attackerColor attacks (r, c). Works for empty squares too,
    // so it is also correct for the squares a castling king passes through.
    function isSquareAttacked(r, c, attackerColor, state) {
        if (!inBounds(r, c)) return false;
        // Pawns attack diagonally forward from their own point of view.
        const pawnRow = attackerColor === 'w' ? r + 1 : r - 1;
        for (const dc of [-1, 1]) {
            if (inBounds(pawnRow, c + dc) && state[pawnRow][c + dc] === attackerColor + 'P') return true;
        }
        for (const [dr, dc] of KNIGHT_STEPS) {
            if (inBounds(r + dr, c + dc) && state[r + dr][c + dc] === attackerColor + 'N') return true;
        }
        for (const [dr, dc] of KING_STEPS) {
            if (inBounds(r + dr, c + dc) && state[r + dr][c + dc] === attackerColor + 'K') return true;
        }
        const slides = (dirs, types) => dirs.some(([dr, dc]) => {
            let tr = r + dr, tc = c + dc;
            while (inBounds(tr, tc)) {
                const p = state[tr][tc];
                if (p) return p[0] === attackerColor && types.includes(p[1]);
                tr += dr; tc += dc;
            }
            return false;
        });
        return slides(ROOK_DIRS, 'RQ') || slides(BISHOP_DIRS, 'BQ');
    }

    function findKing(color, state) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (state[r][c] === color + 'K') return [r, c];
            }
        }
        return null;
    }

    function isKingInCheck(color, state) {
        const king = findKing(color, state);
        if (!king) return false; // Possible after the Revolver extra
        return isSquareAttacked(king[0], king[1], opponent(color), state);
    }

    // Legal moves for the piece on (r, c), including castling.
    function getLegalMoves(r, c, state, cRights, epTarget) {
        const piece = state[r][c];
        if (!piece) return [];
        const color = piece[0];
        const legal = [];

        getPseudoMoves(r, c, state, epTarget).forEach(m => {
            const temp = cloneBoard(state);
            if (m.type === 'enPassant') temp[r][m.c] = '';
            temp[m.r][m.c] = temp[r][c];
            temp[r][c] = '';
            if (!isKingInCheck(color, temp)) legal.push(m);
        });

        const rank = color === 'w' ? 7 : 0;
        if (piece[1] === 'K' && cRights && r === rank && c === 4 && !isKingInCheck(color, state)) {
            const enemy = opponent(color);
            const rook = color + 'R';
            const row = state[rank];
            if (cRights[color + 'K'] && row[7] === rook && !row[5] && !row[6] &&
                !isSquareAttacked(rank, 5, enemy, state) && !isSquareAttacked(rank, 6, enemy, state)) {
                legal.push({ r: rank, c: 6, type: 'castleK' });
            }
            if (cRights[color + 'Q'] && row[0] === rook && !row[1] && !row[2] && !row[3] &&
                !isSquareAttacked(rank, 3, enemy, state) && !isSquareAttacked(rank, 2, enemy, state)) {
                legal.push({ r: rank, c: 2, type: 'castleQ' });
            }
        }
        return legal;
    }

    // Every legal move for one side: [{ from: [r, c], move }].
    function getAllLegalMoves(color, state, cRights, epTarget) {
        const all = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (state[r][c] && state[r][c][0] === color) {
                    getLegalMoves(r, c, state, cRights, epTarget).forEach(move => all.push({ from: [r, c], move }));
                }
            }
        }
        return all;
    }

    function hasAnyLegalMove(color, state, cRights, epTarget) {
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                if (state[r][c] && state[r][c][0] === color &&
                    getLegalMoves(r, c, state, cRights, epTarget).length > 0) return true;
            }
        }
        return false;
    }

    const isPromotion = (piece, move) => piece[1] === 'P' && (move.r === 0 || move.r === 7);

    /* ---------- Applying moves ---------- */

    // Returns the position after the move without changing the inputs.
    function applyMove(state, from, move, promoPiece, cRights) {
        const [fr, fc] = from;
        const { r: tr, c: tc, type } = move;
        const board = cloneBoard(state);
        const piece = board[fr][fc];
        const color = piece[0];
        const rights = { ...cRights };

        let captured = board[tr][tc];
        if (type === 'enPassant') { captured = board[fr][tc]; board[fr][tc] = ''; }
        if (type === 'castleK') { board[fr][7] = ''; board[fr][5] = color + 'R'; }
        if (type === 'castleQ') { board[fr][0] = ''; board[fr][3] = color + 'R'; }

        board[tr][tc] = isPromotion(piece, move) ? color + (promoPiece || 'Q') : piece;
        board[fr][fc] = '';

        if (piece[1] === 'K') { rights[color + 'K'] = false; rights[color + 'Q'] = false; }
        // A rook leaving its corner, or anything landing on a corner (a capture), ends that right.
        const corners = { '7,7': 'wK', '7,0': 'wQ', '0,7': 'bK', '0,0': 'bQ' };
        [[fr, fc], [tr, tc]].forEach(([r, c]) => {
            const key = corners[r + ',' + c];
            if (key) rights[key] = false;
        });

        const enPassantTarget = (piece[1] === 'P' && Math.abs(tr - fr) === 2) ? [(fr + tr) / 2, fc] : null;

        return {
            state: board,
            castlingRights: rights,
            enPassantTarget,
            piece,
            captured: captured || '',
            isCapture: !!captured,
            resetsHalfmoveClock: piece[1] === 'P' || !!captured
        };
    }

    /* ---------- Notation ---------- */

    // Standard Algebraic Notation for a legal move, e.g. exd5, Nbd2, e8=Q+, O-O#.
    function moveToSAN(state, from, move, promoPiece, cRights, epTarget) {
        const [fr, fc] = from;
        const piece = state[fr][fc];
        const color = piece[0], type = piece[1];
        let san;

        if (move.type === 'castleK') san = 'O-O';
        else if (move.type === 'castleQ') san = 'O-O-O';
        else {
            const isCapture = !!state[move.r][move.c] || move.type === 'enPassant';
            const target = toAlgebraic(move.r, move.c);
            if (type === 'P') {
                san = (isCapture ? FILES[fc] + 'x' : '') + target;
                if (isPromotion(piece, move)) san += '=' + (promoPiece || 'Q');
            } else {
                // Other pieces of the same kind that could also reach the target square.
                const rivals = [];
                for (let r = 0; r < 8; r++) {
                    for (let c = 0; c < 8; c++) {
                        if ((r !== fr || c !== fc) && state[r][c] === piece &&
                            getLegalMoves(r, c, state, cRights, epTarget).some(m => m.r === move.r && m.c === move.c)) {
                            rivals.push([r, c]);
                        }
                    }
                }
                let disambiguation = '';
                if (rivals.length) {
                    if (!rivals.some(([, c]) => c === fc)) disambiguation = FILES[fc];
                    else if (!rivals.some(([r]) => r === fr)) disambiguation = String(8 - fr);
                    else disambiguation = toAlgebraic(fr, fc);
                }
                san = type + disambiguation + (isCapture ? 'x' : '') + target;
            }
        }

        const after = applyMove(state, from, move, promoPiece, cRights);
        const enemy = opponent(color);
        if (isKingInCheck(enemy, after.state)) {
            san += hasAnyLegalMove(enemy, after.state, after.castlingRights, after.enPassantTarget) ? '+' : '#';
        }
        return san;
    }

    // Find the legal move matching a SAN string (used for tests and opening validation).
    function sanToMove(san, state, turn, cRights, epTarget) {
        const clean = s => s.replace(/[+#!?]/g, '');
        for (const { from, move } of getAllLegalMoves(turn, state, cRights, epTarget)) {
            const promos = isPromotion(state[from[0]][from[1]], move) ? ['Q', 'R', 'B', 'N'] : [undefined];
            for (const promo of promos) {
                if (clean(moveToSAN(state, from, move, promo, cRights, epTarget)) === clean(san)) {
                    return { from, move, promo };
                }
            }
        }
        return null;
    }

    /* ---------- FEN ---------- */

    function toFEN(state, turn, cRights, epTarget, halfmoveClock = 0, fullmoveNumber = 1) {
        const rows = state.map(row => {
            let out = '', empty = 0;
            row.forEach(p => {
                if (!p) { empty++; return; }
                if (empty) { out += empty; empty = 0; }
                out += p[0] === 'w' ? p[1] : p[1].toLowerCase();
            });
            return out + (empty || '');
        });

        // Only advertise castling rights that still make sense on the board; the
        // Switcharoo and Revolver extras can move kings and rooks without a move.
        let castling = '';
        if (state[7][4] === 'wK') {
            if (cRights.wK && state[7][7] === 'wR') castling += 'K';
            if (cRights.wQ && state[7][0] === 'wR') castling += 'Q';
        }
        if (state[0][4] === 'bK') {
            if (cRights.bK && state[0][7] === 'bR') castling += 'k';
            if (cRights.bQ && state[0][0] === 'bR') castling += 'q';
        }

        const ep = epTarget ? toAlgebraic(epTarget[0], epTarget[1]) : '-';
        return `${rows.join('/')} ${turn} ${castling || '-'} ${ep} ${halfmoveClock} ${fullmoveNumber}`;
    }

    function parseFEN(fen) {
        const [placement, turn = 'w', castling = '-', ep = '-', half = '0', full = '1'] = fen.trim().split(/\s+/);
        const state = placement.split('/').map(rank => {
            const row = [];
            for (const ch of rank) {
                if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) row.push('');
                else row.push((ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase());
            }
            return row;
        });
        if (state.length !== 8 || state.some(row => row.length !== 8)) throw new Error('Invalid FEN: ' + fen);
        return {
            state,
            turn,
            castlingRights: { wK: castling.includes('K'), wQ: castling.includes('Q'), bK: castling.includes('k'), bQ: castling.includes('q') },
            enPassantTarget: ep === '-' ? null : [8 - parseInt(ep[1], 10), FILES.indexOf(ep[0])],
            halfmoveClock: parseInt(half, 10) || 0,
            fullmoveNumber: parseInt(full, 10) || 1
        };
    }

    /* ---------- Draw rules ---------- */

    // Position identity for threefold repetition (FIDE: same placement, side to move,
    // castling rights and en passant possibility).
    function positionKey(state, turn, cRights, epTarget) {
        let ep = '-';
        if (epTarget) {
            const canCapture = getAllLegalMoves(turn, state, cRights, epTarget).some(m => m.move.type === 'enPassant');
            if (canCapture) ep = toAlgebraic(epTarget[0], epTarget[1]);
        }
        return toFEN(state, turn, cRights, null).split(' ').slice(0, 3).join(' ') + ' ' + ep;
    }

    // Neither side can ever checkmate: K v K, K+minor v K, or only same-coloured bishops.
    function isInsufficientMaterial(state) {
        const minors = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const p = state[r][c];
                if (!p || p[1] === 'K') continue;
                if (p[1] === 'P' || p[1] === 'R' || p[1] === 'Q') return false;
                minors.push({ type: p[1], squareColor: (r + c) % 2 });
            }
        }
        if (minors.length <= 1) return true;
        return minors.every(m => m.type === 'B') && minors.every(m => m.squareColor === minors[0].squareColor);
    }

    /* ---------- Testing helper ---------- */

    // Counts leaf nodes of the legal move tree; compared against published perft values.
    function perft(state, turn, cRights, epTarget, depth) {
        if (depth === 0) return 1;
        let nodes = 0;
        for (const { from, move } of getAllLegalMoves(turn, state, cRights, epTarget)) {
            const promos = isPromotion(state[from[0]][from[1]], move) ? ['Q', 'R', 'B', 'N'] : ['Q'];
            for (const promo of promos) {
                if (depth === 1) { nodes++; continue; }
                const next = applyMove(state, from, move, promo, cRights);
                nodes += perft(next.state, opponent(turn), next.castlingRights, next.enPassantTarget, depth - 1);
            }
        }
        return nodes;
    }

    const api = {
        toAlgebraic, opponent, cloneBoard,
        getPseudoMoves, isSquareAttacked, findKing, isKingInCheck,
        getLegalMoves, getAllLegalMoves, hasAnyLegalMove,
        applyMove, moveToSAN, sanToMove,
        toFEN, parseFEN, positionKey, isInsufficientMaterial, perft
    };

    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else Object.assign(root, api);
})(typeof window !== 'undefined' ? window : globalThis);
