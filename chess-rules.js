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

    const BOARD_SIZE = 8;
    const FILES = 'abcdefgh';

    // Rows as seen from each side; row 0 is rank 8 (Black's back rank).
    const BACK_RANK_ROW = { w: 7, b: 0 };
    const PAWN_START_ROW = { w: 6, b: 1 };
    const PAWN_DIRECTION = { w: -1, b: 1 };

    // Columns of the king and rooks at the start, and where castling puts them.
    const KING_START_COL = 4;
    const KINGSIDE_ROOK_COL = 7;
    const QUEENSIDE_ROOK_COL = 0;
    const KINGSIDE_KING_TARGET_COL = 6;
    const KINGSIDE_ROOK_TARGET_COL = 5;
    const QUEENSIDE_KING_TARGET_COL = 2;
    const QUEENSIDE_ROOK_TARGET_COL = 3;

    const PIECE_NAMES = { P: 'Pawn', N: 'Knight', B: 'Bishop', R: 'Rook', Q: 'Queen', K: 'King' };
    const PIECE_VALUES = { P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0 };

    const PROMOTION_PIECES = ['Q', 'R', 'B', 'N'];
    const DEFAULT_PROMOTION = 'Q';

    // Plies a pawn moves on its double step; used to detect an en passant chance.
    const DOUBLE_PAWN_STEP = 2;

    const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
    const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const ROOK_DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const BISHOP_DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];

    // Corner square of each castling right; a move from or to it ends that right.
    const CASTLING_CORNERS = [
        { row: 7, col: 7, right: 'wK' },
        { row: 7, col: 0, right: 'wQ' },
        { row: 0, col: 7, right: 'bK' },
        { row: 0, col: 0, right: 'bQ' }
    ];

    const pieceColor = piece => piece[0];
    const pieceType = piece => piece[1];

    function inBounds(row, col) {
        return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
    }

    function opponent(color) {
        return color === 'w' ? 'b' : 'w';
    }

    function cloneBoard(state) {
        return state.map(row => [...row]);
    }

    function toAlgebraic(row, col) {
        return FILES[col] + (BOARD_SIZE - row);
    }

    function isPromotion(piece, move) {
        const lastRow = BOARD_SIZE - 1;
        return pieceType(piece) === 'P' && (move.r === 0 || move.r === lastRow);
    }

    // Calls visit(row, col, piece) for every occupied square.
    function forEachPiece(state, visit) {
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                const piece = state[row][col];
                if (piece) visit(row, col, piece);
            }
        }
    }

    /* ---------- Move generation ---------- */

    function getPawnMoves(row, col, color, state, enPassantTarget) {
        const moves = [];
        const direction = PAWN_DIRECTION[color];
        const oneStepRow = row + direction;

        if (inBounds(oneStepRow, col) && !state[oneStepRow][col]) {
            moves.push({ r: oneStepRow, c: col, type: 'normal' });

            const twoStepRow = row + 2 * direction;
            if (row === PAWN_START_ROW[color] && !state[twoStepRow][col]) {
                moves.push({ r: twoStepRow, c: col, type: 'normal' });
            }
        }

        for (const sideStep of [-1, 1]) {
            const targetRow = oneStepRow;
            const targetCol = col + sideStep;
            if (!inBounds(targetRow, targetCol)) continue;

            const target = state[targetRow][targetCol];
            if (target && pieceColor(target) !== color) {
                moves.push({ r: targetRow, c: targetCol, type: 'normal' });
                continue;
            }

            const isEnPassantSquare = !target && enPassantTarget &&
                enPassantTarget[0] === targetRow && enPassantTarget[1] === targetCol;
            // The pawn captured en passant stands beside us, not on the target square.
            const victim = state[row][targetCol];
            if (isEnPassantSquare && victim === opponent(color) + 'P') {
                moves.push({ r: targetRow, c: targetCol, type: 'enPassant' });
            }
        }
        return moves;
    }

    // Single steps (knight, king): each target is taken if empty or an enemy piece.
    function getStepMoves(row, col, color, state, steps) {
        const moves = [];
        for (const [rowStep, colStep] of steps) {
            const targetRow = row + rowStep;
            const targetCol = col + colStep;
            if (!inBounds(targetRow, targetCol)) continue;

            const target = state[targetRow][targetCol];
            if (!target || pieceColor(target) !== color) {
                moves.push({ r: targetRow, c: targetCol, type: 'normal' });
            }
        }
        return moves;
    }

    // Sliding pieces (rook, bishop, queen): go along each direction until blocked.
    function getSlidingMoves(row, col, color, state, directions) {
        const moves = [];
        for (const [rowStep, colStep] of directions) {
            let targetRow = row + rowStep;
            let targetCol = col + colStep;
            while (inBounds(targetRow, targetCol)) {
                const target = state[targetRow][targetCol];
                if (target && pieceColor(target) === color) break;

                moves.push({ r: targetRow, c: targetCol, type: 'normal' });
                if (target) break;

                targetRow += rowStep;
                targetCol += colStep;
            }
        }
        return moves;
    }

    // Moves for the piece on (row, col), ignoring checks and castling.
    function getPseudoMoves(row, col, state, enPassantTarget) {
        const piece = state[row][col];
        if (!piece) return [];

        const color = pieceColor(piece);
        switch (pieceType(piece)) {
            case 'P': return getPawnMoves(row, col, color, state, enPassantTarget);
            case 'N': return getStepMoves(row, col, color, state, KNIGHT_STEPS);
            case 'K': return getStepMoves(row, col, color, state, KING_STEPS);
            case 'R': return getSlidingMoves(row, col, color, state, ROOK_DIRECTIONS);
            case 'B': return getSlidingMoves(row, col, color, state, BISHOP_DIRECTIONS);
            case 'Q': return getSlidingMoves(row, col, color, state, [...ROOK_DIRECTIONS, ...BISHOP_DIRECTIONS]);
            default: return [];
        }
    }

    // True if a slider of one of the given types attacks (row, col) along any direction.
    function isAttackedBySlider(row, col, attackerColor, state, directions, attackerTypes) {
        return directions.some(([rowStep, colStep]) => {
            let checkRow = row + rowStep;
            let checkCol = col + colStep;
            while (inBounds(checkRow, checkCol)) {
                const piece = state[checkRow][checkCol];
                if (piece) {
                    return pieceColor(piece) === attackerColor && attackerTypes.includes(pieceType(piece));
                }
                checkRow += rowStep;
                checkCol += colStep;
            }
            return false;
        });
    }

    function isAttackedByStepper(row, col, attackerPiece, state, steps) {
        return steps.some(([rowStep, colStep]) => {
            const checkRow = row + rowStep;
            const checkCol = col + colStep;
            return inBounds(checkRow, checkCol) && state[checkRow][checkCol] === attackerPiece;
        });
    }

    // True if any piece of attackerColor attacks (row, col). Works for empty squares too,
    // so it is also correct for the squares a castling king passes through.
    function isSquareAttacked(row, col, attackerColor, state) {
        if (!inBounds(row, col)) return false;

        // An attacking pawn stands one row behind the square, from its own point of view.
        const pawnRow = row - PAWN_DIRECTION[attackerColor];
        const attackedByPawn = [-1, 1].some(sideStep =>
            inBounds(pawnRow, col + sideStep) && state[pawnRow][col + sideStep] === attackerColor + 'P');

        return attackedByPawn ||
            isAttackedByStepper(row, col, attackerColor + 'N', state, KNIGHT_STEPS) ||
            isAttackedByStepper(row, col, attackerColor + 'K', state, KING_STEPS) ||
            isAttackedBySlider(row, col, attackerColor, state, ROOK_DIRECTIONS, 'RQ') ||
            isAttackedBySlider(row, col, attackerColor, state, BISHOP_DIRECTIONS, 'BQ');
    }

    function findKing(color, state) {
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                if (state[row][col] === color + 'K') return [row, col];
            }
        }
        return null;
    }

    function isKingInCheck(color, state) {
        const king = findKing(color, state);
        if (!king) return false; // Possible after the Revolver extra
        return isSquareAttacked(king[0], king[1], opponent(color), state);
    }

    // Plays the move on a copy of the board and checks that it does not leave our king in check.
    function leavesKingSafe(fromRow, fromCol, move, color, state) {
        const board = cloneBoard(state);
        if (move.type === 'enPassant') board[fromRow][move.c] = '';
        board[move.r][move.c] = board[fromRow][fromCol];
        board[fromRow][fromCol] = '';
        return !isKingInCheck(color, board);
    }

    // Castling moves for a king on its start square: rook in place, path empty,
    // and the king neither in check nor passing through or landing on an attacked square.
    function getCastlingMoves(color, state, castlingRights) {
        const rank = BACK_RANK_ROW[color];
        const row = state[rank];
        const rook = color + 'R';
        const enemy = opponent(color);
        const isSafe = col => !isSquareAttacked(rank, col, enemy, state);
        const moves = [];

        const kingsideOpen = row[KINGSIDE_ROOK_COL] === rook &&
            !row[KINGSIDE_ROOK_TARGET_COL] && !row[KINGSIDE_KING_TARGET_COL];
        if (castlingRights[color + 'K'] && kingsideOpen &&
            isSafe(KINGSIDE_ROOK_TARGET_COL) && isSafe(KINGSIDE_KING_TARGET_COL)) {
            moves.push({ r: rank, c: KINGSIDE_KING_TARGET_COL, type: 'castleK' });
        }

        // On the queenside the b-file square must also be empty, but it may be attacked.
        const queensideOpen = row[QUEENSIDE_ROOK_COL] === rook &&
            !row[QUEENSIDE_ROOK_COL + 1] && !row[QUEENSIDE_KING_TARGET_COL] && !row[QUEENSIDE_ROOK_TARGET_COL];
        if (castlingRights[color + 'Q'] && queensideOpen &&
            isSafe(QUEENSIDE_ROOK_TARGET_COL) && isSafe(QUEENSIDE_KING_TARGET_COL)) {
            moves.push({ r: rank, c: QUEENSIDE_KING_TARGET_COL, type: 'castleQ' });
        }
        return moves;
    }

    // Legal moves for the piece on (row, col), including castling.
    function getLegalMoves(row, col, state, castlingRights, enPassantTarget) {
        const piece = state[row][col];
        if (!piece) return [];

        const color = pieceColor(piece);
        const legal = getPseudoMoves(row, col, state, enPassantTarget)
            .filter(move => leavesKingSafe(row, col, move, color, state));

        const kingOnStartSquare = pieceType(piece) === 'K' &&
            row === BACK_RANK_ROW[color] && col === KING_START_COL;
        if (kingOnStartSquare && castlingRights && !isKingInCheck(color, state)) {
            legal.push(...getCastlingMoves(color, state, castlingRights));
        }
        return legal;
    }

    // Every legal move for one side: [{ from: [row, col], move }].
    function getAllLegalMoves(color, state, castlingRights, enPassantTarget) {
        const all = [];
        forEachPiece(state, (row, col, piece) => {
            if (pieceColor(piece) !== color) return;
            for (const move of getLegalMoves(row, col, state, castlingRights, enPassantTarget)) {
                all.push({ from: [row, col], move });
            }
        });
        return all;
    }

    // Stops at the first legal move found, so it is cheaper than getAllLegalMoves.
    function hasAnyLegalMove(color, state, castlingRights, enPassantTarget) {
        for (let row = 0; row < BOARD_SIZE; row++) {
            for (let col = 0; col < BOARD_SIZE; col++) {
                const piece = state[row][col];
                if (piece && pieceColor(piece) === color &&
                    getLegalMoves(row, col, state, castlingRights, enPassantTarget).length > 0) {
                    return true;
                }
            }
        }
        return false;
    }

    /* ---------- Applying moves ---------- */

    function moveCastlingRook(board, rank, color, moveType) {
        if (moveType === 'castleK') {
            board[rank][KINGSIDE_ROOK_COL] = '';
            board[rank][KINGSIDE_ROOK_TARGET_COL] = color + 'R';
        } else if (moveType === 'castleQ') {
            board[rank][QUEENSIDE_ROOK_COL] = '';
            board[rank][QUEENSIDE_ROOK_TARGET_COL] = color + 'R';
        }
    }

    function updateCastlingRights(castlingRights, piece, from, to) {
        const rights = { ...castlingRights };
        const color = pieceColor(piece);
        if (pieceType(piece) === 'K') {
            rights[color + 'K'] = false;
            rights[color + 'Q'] = false;
        }
        // A rook leaving its corner, or anything landing on a corner (a capture), ends that right.
        for (const corner of CASTLING_CORNERS) {
            const touchesCorner = [from, to].some(([row, col]) => row === corner.row && col === corner.col);
            if (touchesCorner) rights[corner.right] = false;
        }
        return rights;
    }

    // Returns the position after the move without changing the inputs.
    function applyMove(state, from, move, promotionPiece, castlingRights) {
        const [fromRow, fromCol] = from;
        const { r: toRow, c: toCol, type } = move;
        const board = cloneBoard(state);
        const piece = board[fromRow][fromCol];
        const color = pieceColor(piece);

        let captured = board[toRow][toCol];
        if (type === 'enPassant') {
            captured = board[fromRow][toCol];
            board[fromRow][toCol] = '';
        }
        moveCastlingRook(board, fromRow, color, type);

        board[toRow][toCol] = isPromotion(piece, move)
            ? color + (promotionPiece || DEFAULT_PROMOTION)
            : piece;
        board[fromRow][fromCol] = '';

        const isDoublePawnPush = pieceType(piece) === 'P' && Math.abs(toRow - fromRow) === DOUBLE_PAWN_STEP;
        const enPassantTarget = isDoublePawnPush ? [(fromRow + toRow) / 2, fromCol] : null;

        return {
            state: board,
            castlingRights: updateCastlingRights(castlingRights, piece, from, [toRow, toCol]),
            enPassantTarget,
            piece,
            captured: captured || '',
            isCapture: !!captured,
            resetsHalfmoveClock: pieceType(piece) === 'P' || !!captured
        };
    }

    /* ---------- Notation ---------- */

    // File, rank or full square needed to tell this piece apart from others that
    // could make the same move (Nbd2, R1a3, Qh4e1); empty when there are none.
    function getDisambiguation(state, from, move, castlingRights, enPassantTarget) {
        const [fromRow, fromCol] = from;
        const piece = state[fromRow][fromCol];
        const rivals = [];

        forEachPiece(state, (row, col, other) => {
            const isSameSquare = row === fromRow && col === fromCol;
            if (isSameSquare || other !== piece) return;
            const reachesTarget = getLegalMoves(row, col, state, castlingRights, enPassantTarget)
                .some(rivalMove => rivalMove.r === move.r && rivalMove.c === move.c);
            if (reachesTarget) rivals.push([row, col]);
        });

        if (rivals.length === 0) return '';
        if (!rivals.some(([, col]) => col === fromCol)) return FILES[fromCol];
        if (!rivals.some(([row]) => row === fromRow)) return String(BOARD_SIZE - fromRow);
        return toAlgebraic(fromRow, fromCol);
    }

    // SAN without the check or mate suffix.
    function moveToBareSAN(state, from, move, promotionPiece, castlingRights, enPassantTarget) {
        if (move.type === 'castleK') return 'O-O';
        if (move.type === 'castleQ') return 'O-O-O';

        const [fromRow, fromCol] = from;
        const piece = state[fromRow][fromCol];
        const isCapture = !!state[move.r][move.c] || move.type === 'enPassant';
        const target = toAlgebraic(move.r, move.c);

        if (pieceType(piece) === 'P') {
            const captureFile = isCapture ? FILES[fromCol] + 'x' : '';
            const promotion = isPromotion(piece, move) ? '=' + (promotionPiece || DEFAULT_PROMOTION) : '';
            return captureFile + target + promotion;
        }

        const disambiguation = getDisambiguation(state, from, move, castlingRights, enPassantTarget);
        return pieceType(piece) + disambiguation + (isCapture ? 'x' : '') + target;
    }

    // Standard Algebraic Notation for a legal move, e.g. exd5, Nbd2, e8=Q+, O-O#.
    function moveToSAN(state, from, move, promotionPiece, castlingRights, enPassantTarget) {
        const san = moveToBareSAN(state, from, move, promotionPiece, castlingRights, enPassantTarget);

        const after = applyMove(state, from, move, promotionPiece, castlingRights);
        const enemy = opponent(pieceColor(state[from[0]][from[1]]));
        if (!isKingInCheck(enemy, after.state)) return san;

        const enemyCanMove = hasAnyLegalMove(enemy, after.state, after.castlingRights, after.enPassantTarget);
        return san + (enemyCanMove ? '+' : '#');
    }

    // Find the legal move matching a SAN string (used for tests and opening validation).
    function sanToMove(san, state, turn, castlingRights, enPassantTarget) {
        const stripAnnotations = text => text.replace(/[+#!?]/g, '');
        const wanted = stripAnnotations(san);

        for (const { from, move } of getAllLegalMoves(turn, state, castlingRights, enPassantTarget)) {
            const piece = state[from[0]][from[1]];
            const promotions = isPromotion(piece, move) ? PROMOTION_PIECES : [undefined];
            for (const promotion of promotions) {
                const candidate = moveToSAN(state, from, move, promotion, castlingRights, enPassantTarget);
                if (stripAnnotations(candidate) === wanted) {
                    return { from, move, promo: promotion };
                }
            }
        }
        return null;
    }

    // A UCI move such as "e7e8q" as board coordinates.
    function parseUCIMove(moveStr) {
        const rankToRow = digit => BOARD_SIZE - parseInt(digit, 10);
        return {
            fromRow: rankToRow(moveStr[1]),
            fromCol: FILES.indexOf(moveStr[0]),
            toRow: rankToRow(moveStr[3]),
            toCol: FILES.indexOf(moveStr[2]),
            promotion: moveStr.length > 4 ? moveStr[4].toUpperCase() : DEFAULT_PROMOTION
        };
    }

    // The legal move matching a UCI string as { from, move, promotion }, or null.
    function uciToMove(moveStr, state, castlingRights, enPassantTarget) {
        const { fromRow, fromCol, toRow, toCol, promotion } = parseUCIMove(moveStr);
        if (!inBounds(fromRow, fromCol)) return null; // "(none)" when there is no move
        const move = getLegalMoves(fromRow, fromCol, state, castlingRights, enPassantTarget)
            .find(candidate => candidate.r === toRow && candidate.c === toCol);
        return move ? { from: [fromRow, fromCol], move, promotion } : null;
    }

    /* ---------- FEN ---------- */

    // One board row in FEN: white pieces upper case, black lower case, runs of empty squares as digits.
    function rowToFEN(row) {
        let text = '';
        let emptyCount = 0;
        for (const piece of row) {
            if (!piece) {
                emptyCount++;
                continue;
            }
            if (emptyCount) {
                text += emptyCount;
                emptyCount = 0;
            }
            const letter = pieceType(piece);
            text += pieceColor(piece) === 'w' ? letter : letter.toLowerCase();
        }
        return text + (emptyCount || '');
    }

    // Only advertise castling rights that still make sense on the board; the
    // Switcharoo and Revolver extras can move kings and rooks without a move.
    function castlingToFEN(state, castlingRights) {
        let text = '';
        for (const color of ['w', 'b']) {
            const rank = BACK_RANK_ROW[color];
            if (state[rank][KING_START_COL] !== color + 'K') continue;

            const rook = color + 'R';
            const kingsideLetter = color === 'w' ? 'K' : 'k';
            const queensideLetter = color === 'w' ? 'Q' : 'q';
            if (castlingRights[color + 'K'] && state[rank][KINGSIDE_ROOK_COL] === rook) text += kingsideLetter;
            if (castlingRights[color + 'Q'] && state[rank][QUEENSIDE_ROOK_COL] === rook) text += queensideLetter;
        }
        return text || '-';
    }

    function toFEN(state, turn, castlingRights, enPassantTarget, halfmoveClock = 0, fullmoveNumber = 1) {
        const placement = state.map(rowToFEN).join('/');
        const castling = castlingToFEN(state, castlingRights);
        const enPassant = enPassantTarget ? toAlgebraic(enPassantTarget[0], enPassantTarget[1]) : '-';
        return `${placement} ${turn} ${castling} ${enPassant} ${halfmoveClock} ${fullmoveNumber}`;
    }

    function parseFENRow(rankText) {
        const row = [];
        for (const char of rankText) {
            if (/\d/.test(char)) {
                const emptyCount = Number(char);
                for (let i = 0; i < emptyCount; i++) row.push('');
            } else {
                const color = char === char.toUpperCase() ? 'w' : 'b';
                row.push(color + char.toUpperCase());
            }
        }
        return row;
    }

    function parseFEN(fen) {
        const fields = fen.trim().split(/\s+/);
        const [placement, turn = 'w', castling = '-', enPassant = '-', halfmove = '0', fullmove = '1'] = fields;

        const state = placement.split('/').map(parseFENRow);
        const isValidShape = state.length === BOARD_SIZE && state.every(row => row.length === BOARD_SIZE);
        if (!isValidShape) throw new Error('Invalid FEN: ' + fen);

        const enPassantTarget = enPassant === '-'
            ? null
            : [BOARD_SIZE - parseInt(enPassant[1], 10), FILES.indexOf(enPassant[0])];

        return {
            state,
            turn,
            castlingRights: {
                wK: castling.includes('K'),
                wQ: castling.includes('Q'),
                bK: castling.includes('k'),
                bQ: castling.includes('q')
            },
            enPassantTarget,
            halfmoveClock: parseInt(halfmove, 10) || 0,
            fullmoveNumber: parseInt(fullmove, 10) || 1
        };
    }

    /* ---------- Draw rules ---------- */

    // Position identity for threefold repetition (FIDE: same placement, side to move,
    // castling rights and en passant possibility).
    function positionKey(state, turn, castlingRights, enPassantTarget) {
        let enPassant = '-';
        if (enPassantTarget) {
            const canCaptureEnPassant = getAllLegalMoves(turn, state, castlingRights, enPassantTarget)
                .some(({ move }) => move.type === 'enPassant');
            if (canCaptureEnPassant) enPassant = toAlgebraic(enPassantTarget[0], enPassantTarget[1]);
        }
        const placementTurnAndCastling = toFEN(state, turn, castlingRights, null).split(' ').slice(0, 3).join(' ');
        return placementTurnAndCastling + ' ' + enPassant;
    }

    // Neither side can ever checkmate: K v K, K+minor v K, or only same-coloured bishops.
    function isInsufficientMaterial(state) {
        const minorPieces = [];
        let hasMatingMaterial = false;

        forEachPiece(state, (row, col, piece) => {
            const type = pieceType(piece);
            if (type === 'K') return;
            if (type === 'P' || type === 'R' || type === 'Q') {
                hasMatingMaterial = true;
                return;
            }
            minorPieces.push({ type, squareColor: (row + col) % 2 });
        });

        if (hasMatingMaterial) return false;
        if (minorPieces.length <= 1) return true;

        const onlyBishops = minorPieces.every(minor => minor.type === 'B');
        const allOnSameColor = minorPieces.every(minor => minor.squareColor === minorPieces[0].squareColor);
        return onlyBishops && allOnSameColor;
    }

    /* ---------- Testing helper ---------- */

    // Counts leaf nodes of the legal move tree; compared against published perft values.
    function perft(state, turn, castlingRights, enPassantTarget, depth) {
        if (depth === 0) return 1;

        let nodes = 0;
        for (const { from, move } of getAllLegalMoves(turn, state, castlingRights, enPassantTarget)) {
            const piece = state[from[0]][from[1]];
            const promotions = isPromotion(piece, move) ? PROMOTION_PIECES : [DEFAULT_PROMOTION];
            for (const promotion of promotions) {
                if (depth === 1) {
                    nodes++;
                    continue;
                }
                const next = applyMove(state, from, move, promotion, castlingRights);
                nodes += perft(next.state, opponent(turn), next.castlingRights, next.enPassantTarget, depth - 1);
            }
        }
        return nodes;
    }

    const api = {
        PIECE_NAMES,
        PIECE_VALUES,
        forEachPiece,
        toAlgebraic,
        opponent,
        cloneBoard,
        getPseudoMoves,
        isSquareAttacked,
        findKing,
        isKingInCheck,
        getLegalMoves,
        getAllLegalMoves,
        hasAnyLegalMove,
        applyMove,
        moveToSAN,
        sanToMove,
        parseUCIMove,
        uciToMove,
        toFEN,
        parseFEN,
        positionKey,
        isInsufficientMaterial,
        perft
    };

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = api;
    } else {
        Object.assign(root, api);
    }
})(typeof window !== 'undefined' ? window : globalThis);
