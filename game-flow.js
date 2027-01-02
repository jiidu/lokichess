/*
 * game-flow.js - LokiChess: new game, autoplay, undo, hints and the AI log
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * New game and autoplay
 * ===================================================================== */

// While Loki plays both sides, a stop button takes the place of the hint button.
function setAutoplayButtons(active) {
    byId('autoplay-btn').disabled = active;
    byId('hint-btn').hidden = active;
    byId('stop-autoplay-btn').hidden = !active;
}

function requestAutoplay() {
    closeDialog('menu-dialog');
    showModal('autoplay-confirm-modal');
}

function confirmAutoplay(shouldStart) {
    hideModal('autoplay-confirm-modal');
    if (!shouldStart) return;
    isAutoplayActive = true;
    setAutoplayButtons(true);
    triggerAIMove(turn === 'w');
}

function stopAutoplay() {
    isAutoplayActive = false;
    setAutoplayButtons(false);
}

function resetGame() {
    cancelLokisTurn();
    stopAutoplay();
    clearExtraModes();
    isDrunkAI = false;
    lastAnnouncedOpening = "";
    openingHistoryMap = {};
    hideModal('gameover-modal');
    setHintButtonBusy(false);

    boardState = cloneBoard(STARTING_POSITION);
    turn = 'w';
    selectedPos = null;
    validMoves = [];
    castlingRights = { wK: true, wQ: true, bK: true, bQ: true };
    enPassantTarget = null;
    moveHistory = [];
    gameStateHistory = [];
    halfmoveClock = 0;
    positionHistory = [positionKey(boardState, turn, castlingRights, enPassantTarget)];
    gameResult = '*';
    gameTermination = '';
    extrasLog = [];
    gameStartDate = new Date();
    currentHint = null;
    currentTurnAIAnalysis = { score: "", desc: "", pv: "" };
    activeThinkingElement = null;

    if (byId('music-track').value === 'shuffle') playRandomTrack();

    byId('info').textContent = "Turn: White";
    byId('ai-log-content').innerHTML = "<div class='ai-log-entry'>Game started.</div>";
    byId('move-log-content').textContent = "Game started.";

    initClocks();
    updateScoreDisplay();
    drawBoard();
    showSpeechBubble(pickRandom(GREETINGS));
    resetLearnMode();
}

/* =====================================================================
 * Undo
 * ===================================================================== */

// Everything undo must restore. New game state belongs here and in restoreGameState().
function captureGameState() {
    return {
        boardState: cloneBoard(boardState),
        turn,
        castlingRights: { ...castlingRights },
        enPassantTarget: enPassantTarget ? [...enPassantTarget] : null,
        moveHistory: [...moveHistory],
        halfmoveClock,
        positionHistory: [...positionHistory],
        extrasLog: extrasLog.map(entry => ({ ...entry })),
        openingHistoryMap: { ...openingHistoryMap },
        whiteTime,
        blackTime,
        hasFirstMoveBeenMade
    };
}

function saveGameState() {
    gameStateHistory.push(captureGameState());
}

function restoreGameState(snapshot) {
    boardState = snapshot.boardState;
    turn = snapshot.turn;
    castlingRights = snapshot.castlingRights;
    enPassantTarget = snapshot.enPassantTarget;
    moveHistory = snapshot.moveHistory;
    halfmoveClock = snapshot.halfmoveClock;
    positionHistory = snapshot.positionHistory;
    extrasLog = snapshot.extrasLog;
    openingHistoryMap = snapshot.openingHistoryMap;
    whiteTime = snapshot.whiteTime;
    blackTime = snapshot.blackTime;
    hasFirstMoveBeenMade = snapshot.hasFirstMoveBeenMade;
    gameResult = '*';
    gameTermination = '';
}

function undoMove() {
    if (activeExercise) {
        restartExercise();
        return;
    }
    cancelLokisTurn();
    stopAutoplay();
    clearExtraModes();
    currentHint = null;
    lastAnnouncedOpening = "";
    byId('speech-bubble').style.display = 'none';
    hideModal('gameover-modal');

    // Against Loki, undo takes back Loki's reply as well, so it is the player's turn again.
    const steps = (isAIMode() && turn === 'w' && gameStateHistory.length >= 2) ? 2 : 1;
    if (gameStateHistory.length < steps) return;

    let snapshot;
    for (let i = 0; i < steps; i++) {
        snapshot = gameStateHistory.pop();
    }
    restoreGameState(snapshot);

    showTurnInfo(isKingInCheck(turn, boardState));

    if (getTimeControl() !== 'none') {
        isClockActive = true;
        startClockTimer();
    }

    updateClockUI();
    rebuildMoveLogUI();
    updateScoreDisplay();
    drawBoard();
    if (isLearnMode()) startLearnTurn();
}

/* =====================================================================
 * Hints and the AI log
 * ===================================================================== */

function setHintButtonBusy(busy) {
    const hintButton = byId('hint-btn');
    hintButton.classList.toggle('active-hint', busy);
    hintButton.querySelector('[data-icon]').innerHTML = busy ? '<span class="spinner"></span>' : iconHTML('hint');
}

// A short explanation of a move in plain language, for hints and the AI log.
function generateMoveReason(moveStr, prefix = "Loki") {
    const { fromRow, fromCol, toRow, toCol } = parseUCIMove(moveStr);
    const piece = boardState[fromRow][fromCol];
    const targetPiece = boardState[toRow][toCol];
    const pieceType = piece ? piece[1] : 'P';
    const pieceName = PIECE_NAMES[pieceType] || 'Piece';
    const destination = toAlgebraic(toRow, toCol);

    if (targetPiece) {
        const targetName = PIECE_NAMES[targetPiece[1]] || 'piece';
        return `${prefix} advises capturing opponent's ${targetName} at ${destination} for a material gain!`;
    }
    if (CENTER_INDICES.includes(toRow) && CENTER_INDICES.includes(toCol)) {
        return `${prefix} advises moving ${pieceName} to ${destination} to claim strong central control!`;
    }
    if (piece && pieceType === 'K' && Math.abs(toCol - fromCol) === 2) {
        return `${prefix} advises castling the King for safety and activating the Rook!`;
    }
    if (piece && pieceType === 'N') {
        return `${prefix} advises developing Knight to ${destination} for active piece placement!`;
    }
    if (piece && pieceType === 'B') {
        return `${prefix} advises deploying Bishop to ${destination} controlling key diagonals!`;
    }
    return `${prefix} advises moving ${pieceName} to ${destination} to optimize positional pressure!`;
}

function requestHint() {
    if (isLearnMode()) {
        requestCoachHint();
        return;
    }
    if (engineRequest || !aiReady || !stockfish) return;
    setHintButtonBusy(true);

    const hintEntry = createAILogEntry();
    hintEntry.innerHTML = `<div><span class="spinner"></span> Loki calculating best hint...</div>`;
    scrollAILogToBottom();

    requestEngineSearch({
        fen: boardToFEN(),
        search: ANALYSIS_SEARCH,
        onBestMove: moveStr => {
            setHintButtonBusy(false);
            showHintMove(moveStr, hintEntry);
        },
        onCancel: () => {
            setHintButtonBusy(false);
            hintEntry.remove();
        }
    });
}

function showHintMove(moveStr, hintEntry) {
    if (!moveStr) return;
    const { fromRow, fromCol, toRow, toCol } = parseUCIMove(moveStr);
    currentHint = { from: [fromRow, fromCol], to: [toRow, toCol] };

    const reasonText = generateMoveReason(moveStr, "Loki");
    showSpeechBubble(reasonText);

    hintEntry.innerHTML = `<div><strong>Hint Ready:</strong></div>` +
        `<div style="color:#ffeb3b; margin-top:4px;">${reasonText}</div>`;
    scrollAILogToBottom();
    drawBoard();
}

// The evaluation, best line and other analysis lines of an AI log entry.
function analysisHTML() {
    const { score, desc, pv } = currentTurnAIAnalysis;
    return {
        score: score ? `<div class="ai-eval-score">Eval: ${score}</div>` : '',
        description: desc ? `<div class="ai-eval-text">${desc}</div>` : '',
        bestLine: pv ? `<div class="ai-pv-line">${pv}</div>` : ''
    };
}

function updateAILogDisplay() {
    if (!activeThinkingElement) return;

    const analysis = analysisHTML();
    activeThinkingElement.innerHTML = `
        <div><span class="spinner"></span> <strong>${lastExecutingAIType}</strong> analyzing...</div>
        ${analysis.score}
        ${analysis.description}
        ${analysis.bestLine}
    `;
    scrollAILogToBottom();
}

function appendAIFinalMove(moveStr) {
    const moveNumber = Math.floor(moveHistory.length / 2) + 1;
    const analysis = analysisHTML();
    const finalHTML = `
        <div><strong>Move ${moveNumber} [${lastExecutingAIType}]:</strong></div>
        ${analysis.score}
        <div style="margin-top:4px; color:#ddd;">${generateMoveReason(moveStr, lastExecutingAIType)}</div>
        ${analysis.bestLine}
    `;

    // Replace the "analyzing..." entry if there is one.
    const entry = activeThinkingElement || createAILogEntry();
    entry.innerHTML = finalHTML;
    activeThinkingElement = null;
    scrollAILogToBottom();
}
