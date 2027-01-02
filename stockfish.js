/*
 * stockfish.js - LokiChess: the Stockfish engine in a Web Worker, spoken to over UCI
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Stockfish engine (Web Worker, spoken to over UCI)
 * ===================================================================== */

// Stockfish runs one search at a time, so every search goes through here.
// A request is { fen, search, onBestMove(moveStr), onInfo(info)?, onCancel()? };
// a new request cancels the one before it, whose late answer is then ignored.
function requestEngineSearch(request) {
    cancelEngineSearches();
    if (engineRequest) queuedEngineRequest = request;
    else startEngineSearch(request);
}

function startEngineSearch(request) {
    const { fen, search } = request;
    engineRequest = request;
    stockfish.postMessage("setoption name Skill Level value " + search.skill);
    stockfish.postMessage("position fen " + fen);
    stockfish.postMessage(`go depth ${search.depth} movetime ${search.moveTime}`);
}

function cancelRequest(request) {
    request.isCancelled = true;
    if (request.onCancel) request.onCancel();
}

// A stopped search still sends its "bestmove", so it stays in engineRequest until then.
function cancelEngineSearches() {
    if (queuedEngineRequest) {
        cancelRequest(queuedEngineRequest);
        queuedEngineRequest = null;
    }
    if (engineRequest && !engineRequest.isCancelled) {
        cancelRequest(engineRequest);
        if (stockfish) stockfish.postMessage("stop");
    }
}

function handleEngineFailure() {
    stockfish = null;
    aiReady = false;
    cancelEngineSearches();
    engineRequest = null;
}

function describeAdvantage(centipawns) {
    const leader = centipawns > 0 ? 'White' : 'Black';
    const size = Math.abs(centipawns);
    if (size > DECISIVE_ADVANTAGE_CP) return `${leader} has a decisive winning advantage.`;
    if (size > STRONG_ADVANTAGE_CP) return `${leader} has a strong tactical advantage.`;
    if (size > SLIGHT_ADVANTAGE_CP) return `${leader} is slightly better.`;
    return "Position is evenly balanced.";
}

// Score and plain-language description of an engine score, from White's point of view.
function describeScore({ type, value }) {
    if (isDrunkAI) {
        return { score: "🍹 Drunk Eval", desc: "Loki is dizzy from the drink and plays randomly!" };
    }

    // Stockfish scores from the side to move, so flip the sign when Black is to move.
    const whiteValue = turn === 'b' ? -value : value;

    if (type === 'mate') {
        const winner = whiteValue > 0 ? 'White' : 'Black';
        return { score: `Mate in ${Math.abs(whiteValue)}`, desc: `${winner} has forced Checkmate!` };
    }
    const pawns = (whiteValue / 100).toFixed(2);
    return { score: (whiteValue >= 0 ? "+" : "") + pawns, desc: describeAdvantage(whiteValue) };
}

function showMoveAnalysis({ score, pv }) {
    const { score: scoreText, desc } = describeScore(score);
    const bestLine = pv.length ? `Best line: ${pv.slice(0, BEST_LINE_PREVIEW_MOVES).join(' ')}...` : "";
    currentTurnAIAnalysis = { score: scoreText, desc, pv: bestLine };
    updateAILogDisplay();
}

function playAIMove(moveStr) {
    // In autoplay Loki explains White's moves too, as it plays them for the player.
    if (isAutoplayActive && turn === 'w') {
        showSpeechBubble(generateMoveReason(moveStr, "Loki"));
    }
    appendAIFinalMove(moveStr);
    if (moveStr) animateAIMove(moveStr);
}

function handleEngineInfo(line) {
    if (!engineRequest || engineRequest.isCancelled || !engineRequest.onInfo) return;
    const info = parseEngineInfo(line);
    if (info) engineRequest.onInfo(info);
}

function handleEngineBestMove(line) {
    const finishedRequest = engineRequest;
    engineRequest = null;
    if (queuedEngineRequest) {
        const nextRequest = queuedEngineRequest;
        queuedEngineRequest = null;
        startEngineSearch(nextRequest);
    }
    if (finishedRequest && !finishedRequest.isCancelled) finishedRequest.onBestMove(line.split(' ')[1]);
}

function handleEngineMessage(event) {
    const line = typeof event === 'object' ? event.data : event;
    if (line === 'readyok' || line === 'uciok') aiReady = true;
    if (line.startsWith('info depth')) handleEngineInfo(line);
    if (line.startsWith('bestmove')) handleEngineBestMove(line);
}

function initStockfish() {
    try {
        // Stockfish 19 (lite, single-threaded WASM), served from this repository.
        // Needs no cross-origin isolation headers, so it works on GitHub Pages.
        stockfish = new Worker('engine/stockfish-19-lite-single.js');
        stockfish.onerror = function (error) {
            console.warn("Engine failed to start, using random fallback moves:", error.message || error);
            handleEngineFailure();
        };
        stockfish.onmessage = handleEngineMessage;
        stockfish.postMessage("uci");
        stockfish.postMessage("isready");
    } catch (error) {
        console.warn("Engine worker could not be created:", error);
        stockfish = null;
    }
}

// Picks the search settings for this move and records which Loki is playing it.
function chooseAISearch(forceMaster) {
    if (forceMaster) {
        lastExecutingAIType = "GM Loki";
        return ANALYSIS_SEARCH;
    }
    if (isDrunkAI) {
        // Drunk Loki plays only one bad move.
        isDrunkAI = false;
        lastExecutingAIType = DRUNK_LOKI_NAME;
        return DRUNK_SEARCH;
    }
    lastExecutingAIType = getActiveDifficultyName();
    return getActiveDifficultySearch();
}

function triggerAIMove(forceMaster = false) {
    if (!aiReady || !stockfish) {
        aiMoveTimer = setTimeout(makeFallbackAIMove, FALLBACK_MOVE_DELAY_MS);
        return;
    }

    const search = chooseAISearch(forceMaster);
    activeThinkingElement = createAILogEntry();
    updateAILogDisplay();
    requestEngineSearch({ fen: boardToFEN(), search, onInfo: showMoveAnalysis, onBestMove: playAIMove });
}

// Moves the piece on the board, then plays the move unless the position changed meanwhile.
function animateAndExecute(from, move, promotion) {
    const boardBefore = boardState;
    animateMove(from[0], from[1], move.r, move.c, () => {
        if (boardState === boardBefore) executeMove(from, move, promotion);
    });
}

function animateAIMove(moveStr) {
    const found = uciToMove(moveStr, boardState, castlingRights, enPassantTarget);
    if (found) animateAndExecute(found.from, found.move, found.promotion);
}

// Plays a random legal move when the engine is not available.
function makeFallbackAIMove() {
    const allMoves = getAllLegalMoves(turn, boardState, castlingRights, enPassantTarget);
    if (allMoves.length === 0) return;

    const choice = pickRandom(allMoves);
    animateAndExecute(choice.from, choice.move);
}

function boardToFEN() {
    // Full move number counts from 1 and goes up after every Black move.
    const fullmoveNumber = Math.floor(moveHistory.length / 2) + 1;
    return toFEN(boardState, turn, castlingRights, enPassantTarget, halfmoveClock, fullmoveNumber);
}
