/*
 * extras.js - LokiChess: Drunk Loki, Switcharoo and Revolver
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Extras: Drunk Loki, Switcharoo and Revolver
 * ===================================================================== */

const EXTRAS_LOG_COLOR = '#e67e22';
const REVOLVER_LOG_COLOR = '#e74c3c';

function offerDrink() {
    closeDialog('tricks-dialog');
    isDrunkAI = true;
    playSound('drink');
    byId('info').textContent = `Turn: ${colorName(turn)} (Loki is drunk 🍹)`;
    addAILogMessage("🍹 You offered Loki a drink! (Loki is drunk)", EXTRAS_LOG_COLOR);
}

function activateSwitcharoo() {
    closeDialog('tricks-dialog');
    isSwitcharooActive = true;
    isRevolverActive = false;
    switcharooFirstPiece = null;
    document.body.classList.add('switcharoo-mode');
    document.body.classList.remove('revolver-mode');
}

function activateRevolver() {
    closeDialog('tricks-dialog');
    isRevolverActive = true;
    isSwitcharooActive = false;
    document.body.classList.add('revolver-mode');
    document.body.classList.remove('switcharoo-mode');
}

function clearExtraModes() {
    isSwitcharooActive = false;
    isRevolverActive = false;
    switcharooFirstPiece = null;
    document.body.classList.remove('switcharoo-mode', 'revolver-mode');
}

// Redraw after an extra has changed the board outside the normal move flow.
function finishExtraAction() {
    updateScoreDisplay();
    clearExtraModes();
    drawBoard();
}

function executeSwitcharoo(row1, col1, row2, col2) {
    saveGameState();
    playSound('switcharoo');

    const firstPiece = boardState[row1][col1];
    boardState[row1][col1] = boardState[row2][col2];
    boardState[row2][col2] = firstPiece;

    const square1 = toAlgebraic(row1, col1);
    const square2 = toAlgebraic(row2, col2);
    extrasLog.push({ ply: moveHistory.length, text: `Switcharoo: ${square1} and ${square2} swapped` });
    addAILogMessage(`🔄 Switcharoo! ${square1} swapped with ${square2}`, EXTRAS_LOG_COLOR);

    finishExtraAction();
}

// Switcharoo by tapping: the first tap picks a piece, the second swaps it.
function handleSwitcharooClick(row, col) {
    if (!switcharooFirstPiece) {
        if (boardState[row][col]) {
            switcharooFirstPiece = [row, col];
            drawBoard();
        }
        return;
    }

    const [firstRow, firstCol] = switcharooFirstPiece;
    if (firstRow !== row || firstCol !== col) {
        executeSwitcharoo(firstRow, firstCol, row, col);
    } else {
        switcharooFirstPiece = null;
        drawBoard();
    }
}

// Sends the piece flying off the board; the CSS class animates the transform.
function animateShotPiece(row, col) {
    const pieceElement = document.querySelector(`.piece[data-r="${row}"][data-c="${col}"]`);
    if (!pieceElement) return;

    const flyX = (Math.random() - 0.5) * 600;
    const flyY = -500;
    const rotation = (Math.random() - 0.5) * 1080;
    pieceElement.classList.add('shot-fly');
    pieceElement.style.transform = `translate(${flyX}px, ${flyY}px) rotate(${rotation}deg)`;
}

function removeShotPiece(row, col, piece) {
    boardState[row][col] = '';
    const square = toAlgebraic(row, col);
    extrasLog.push({ ply: moveHistory.length, text: `Revolver: ${PIECE_NAMES[piece[1]]} on ${square} shot` });
    addAILogMessage(`BANG! ${piece} at ${square} was eliminated!`, REVOLVER_LOG_COLOR);

    const isKing = piece[1] === 'K';
    if (isKing) setGameResult(resultForWinner(opponent(piece[0])), 'king shot with the Revolver');

    finishExtraAction();

    if (isKing && piece[0] === turn) {
        triggerGameOver(false, "You shot your own King! Better luck next time!");
    } else if (isKing) {
        triggerGameOver(true, "Target King eliminated! Instant Victory!");
    }
}

function fireRevolver(row, col) {
    const piece = boardState[row][col];
    if (!piece) return;

    saveGameState();
    playSound('gunshot');
    animateShotPiece(row, col);
    setTimeout(() => removeShotPiece(row, col, piece), REVOLVER_SHOT_DURATION_MS);
}
