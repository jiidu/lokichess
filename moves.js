/*
 * moves.js - LokiChess: making a move and ending the game
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Move execution and game end
 * ===================================================================== */

function playMoveSound(inCheck, isCapture) {
    if (inCheck) playSound('check');
    else if (isCapture) playSound('capture');
    else playSound('move');
}

function showTurnInfo(inCheck) {
    const checkText = inCheck ? ' (CHECK!)' : '';
    const drunkText = isDrunkAI ? ' (Loki is drunk 🍹)' : '';
    byId('info').textContent = `Turn: ${colorName(turn)}${checkText}${drunkText}`;
}

function scheduleNextAIMove() {
    if (isAutoplayActive) {
        aiMoveTimer = setTimeout(() => triggerAIMove(turn === 'w'), AUTOPLAY_MOVE_DELAY_MS);
    } else if (isAIMode() && turn === 'b') {
        aiMoveTimer = setTimeout(() => triggerAIMove(false), AI_REPLY_DELAY_MS);
    }
}

// Drops Loki's coming move and any analysis, before the position changes under them.
function cancelLokisTurn() {
    clearTimeout(aiMoveTimer);
    cancelEngineSearches();
}

function stopGame() {
    stopAutoplay();
    stopClock();
}

// The side to move (turn) has been checkmated.
function announceCheckmate() {
    const winner = opponent(turn);
    setGameResult(resultForWinner(winner), 'checkmate');
    byId('info').textContent = `Game Over! ${colorName(winner)} won!`;

    if (!isAIMode()) {
        triggerGameOver(true, `${colorName(winner)} won by Checkmate!`);
    } else if (winner === 'w') {
        triggerGameOver(true, "Checkmate! You won!");
    } else {
        triggerGameOver(false, "Good attempt! Better luck next time!");
    }
}

function announceDraw(reason) {
    setGameResult('1/2-1/2', reason);
    if (reason === 'stalemate') {
        byId('info').textContent = "Game Over! Draw by Stalemate.";
        triggerGameOver(false, "Game ended in a Stalemate!");
    } else {
        byId('info').textContent = `Game Over! Draw by ${reason}.`;
        triggerGameOver(false, `Game ended in a draw by ${reason}!`);
    }
}

// Ends the game if the side to move is mated or the position is drawn; returns true if it did.
function endGameIfOver(inCheck) {
    if (!playerHasLegalMoves(turn)) {
        stopGame();
        if (inCheck) announceCheckmate();
        else announceDraw('stalemate');
        return true;
    }

    const drawReason = getDrawReason();
    if (drawReason) {
        stopGame();
        announceDraw(drawReason);
        return true;
    }
    return false;
}

// The single place where a move is applied, for both the player and Loki.
function executeMove(from, move, promoPiece = 'Q') {
    if (activeExercise) {
        playExerciseMove({ from, move, promotion: promoPiece });
        return;
    }
    saveGameState();
    currentHint = null;
    hasFirstMoveBeenMade = true;

    const piece = boardState[from[0]][from[1]];
    const promotionPiece = isPromotionMove(piece, move.r) ? promoPiece : 'Q';

    // Notation must be computed on the position before the move.
    const notation = moveToSAN(boardState, from, move, promotionPiece, castlingRights, enPassantTarget);
    const result = applyMove(boardState, from, move, promotionPiece, castlingRights);

    boardState = result.state;
    castlingRights = result.castlingRights;
    enPassantTarget = result.enPassantTarget;
    halfmoveClock = result.resetsHalfmoveClock ? 0 : halfmoveClock + 1;

    moveHistory.push(notation);
    rebuildMoveLogUI();
    updateScoreDisplay();
    addClockIncrement(turn);
    checkAndAnnounceOpening();

    turn = opponent(turn);
    updateClockUI();
    positionHistory.push(positionKey(boardState, turn, castlingRights, enPassantTarget));

    const inCheck = isKingInCheck(turn, boardState);
    playMoveSound(inCheck, result.isCapture);

    const isGameOver = endGameIfOver(inCheck);
    if (!isGameOver) showTurnInfo(inCheck);
    drawBoard();

    if (isLearnMode()) continueLearnGame({ from, move, promotion: promotionPiece }, isGameOver);
    else if (!isGameOver) scheduleNextAIMove();
}

function playerHasLegalMoves(color) {
    return hasAnyLegalMove(color, boardState, castlingRights, enPassantTarget);
}

// Automatic draws other than stalemate; returns a reason or null.
function getDrawReason() {
    if (isInsufficientMaterial(boardState)) return "insufficient material";
    if (halfmoveClock >= FIFTY_MOVE_RULE_PLIES) return "the 50-move rule";

    const currentPosition = positionHistory[positionHistory.length - 1];
    const timesSeen = positionHistory.filter(key => key === currentPosition).length;
    if (timesSeen >= REPETITIONS_FOR_DRAW) return "threefold repetition";
    return null;
}

function triggerGameOver(isVictory, message) {
    stopClock();
    playSound(isVictory ? 'victory' : 'defeat');

    byId('gameover-title').textContent = isVictory ? "Victory!" : "Game Over";
    byId('gameover-msg').textContent = message;
    showModal('gameover-modal');
    if (isVictory) launchConfetti();
}

function closeGameOverModal() {
    hideModal('gameover-modal');
    resetGame();
}
