/*
 * learn-mode.js - LokiChess: the Learn with Loki mode (coach panel, lessons and review)
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 *
 * Interface and game flow only. The coaching logic is in coach.js, the lessons are in
 * lessons.js, and the board is in board.js and the engine queue in stockfish.js.
 */

const COACH_SEARCH = { depth: 14, moveTime: 1000, skill: 20 };
const REVIEW_MOMENT_COUNT = 3;
const CONTINUATION_MOVES = 4;
const EXERCISE_REPLY_DELAY_MS = 600;
// Long enough to see where the wrong move went before it is taken back.
const EXERCISE_REVERT_DELAY_MS = 1200;
const LESSON_PROGRESS_STORAGE_KEY = 'lokichess_lessons';

const LEARN_GREETING = "Woof! I'm Loki, your coach. Make a move and I'll tell you if I spot a problem.\n" +
    'New to chess? Start with the lessons!';

// The coached game
let turnAnalysis = null;        // { fen, promise } of the engine's view before the player's move
let threatenedSquares = [];     // Player's pieces that Loki could win, highlighted for beginners
let hintStage = 0;              // How many hints have been given on this turn
let pendingMistake = null;      // The mistake the player is deciding about
let gameMistakes = [];          // Every mistake of the game, for the review
let coachFeedback = '';         // Comment on the player's last move

// Lessons and review: a position to solve in place of the game
let activeExercise = null;
let suspendedGame = null;       // The game to return to after the exercises

/* =====================================================================
 * Coach panel
 * ===================================================================== */

// Actions are { icon?, label, onClick, isPrimary? }. The icons are in icons.js.
function showCoach(text, actions) {
    byId('coach-text').textContent = text;
    const buttons = actions.map(({ icon, label, onClick, isPrimary }) => {
        const button = document.createElement('button');
        button.textContent = label;
        if (icon) button.insertAdjacentHTML('afterbegin', iconHTML(icon));
        button.classList.toggle('primary', !!isPrimary);
        button.addEventListener('click', onClick);
        return button;
    });
    byId('coach-actions').replaceChildren(...buttons);
}

function showGameCoach(text) {
    showCoach(text, [
        { icon: 'hint', label: 'Hint', onClick: requestCoachHint },
        { icon: 'lessons', label: 'Lessons', onClick: openLessonMenu }
    ]);
}

function getCoachLevel() {
    return COACH_LEVELS[byId('learn-level').value] || COACH_LEVELS.beginner;
}

function isThreatenedSquare(row, col) {
    return !activeExercise && threatenedSquares.some(square => isSquare(square, row, col));
}

function updateThreatenedSquares() {
    const isPlayerToMove = isLearnMode() && turn === 'w' && gameResult === '*';
    const showsThreats = isPlayerToMove && getCoachLevel().showsThreats;
    threatenedSquares = showsThreats ? findThreatenedPieces('w', boardState) : [];
}

function onLearnLevelChange() {
    updateThreatenedSquares();
    drawBoard();
}

function highlightMove({ from, move }) {
    currentHint = { from, to: [move.r, move.c] };
    drawBoard();
}

/* =====================================================================
 * Engine analysis
 * ===================================================================== */

// The engine's { score, pv } for a position, or null if it was cancelled or there is no engine.
function analysePosition(fen) {
    if (!stockfish || !aiReady) return Promise.resolve(null);
    return new Promise(resolve => {
        let latestInfo = null;
        requestEngineSearch({
            fen,
            search: COACH_SEARCH,
            onInfo: info => { latestInfo = info; },
            onBestMove: () => resolve(latestInfo),
            onCancel: () => resolve(null)
        });
    });
}

function getPosition() {
    return { state: boardState, turn, castlingRights, enPassantTarget };
}

function positionToFEN({ state, turn: sideToMove, castlingRights: rights, enPassantTarget: target }) {
    return toFEN(state, sideToMove, rights, target);
}

// Analysis of the position the player is thinking about. It starts when the turn does,
// so that it is usually ready by the time the player has moved.
async function getTurnAnalysis(position) {
    const fen = positionToFEN(position);
    if (!turnAnalysis || turnAnalysis.fen !== fen) {
        turnAnalysis = { fen, promise: analysePosition(fen) };
    }
    const request = turnAnalysis;
    const analysis = await request.promise;
    // Do not keep a cancelled analysis, so that the next caller tries again.
    if (!analysis && turnAnalysis === request) turnAnalysis = null;
    return analysis;
}

/* =====================================================================
 * The coached game
 * ===================================================================== */

// Called by resetGame() in every mode; leaves the panel hidden outside the learn mode.
function resetLearnMode() {
    document.body.classList.toggle('learn-mode', isLearnMode());
    activeExercise = null;
    suspendedGame = null;
    pendingMistake = null;
    gameMistakes = [];
    turnAnalysis = null;
    threatenedSquares = [];
    coachFeedback = LEARN_GREETING;
    updateReviewButton();
    hideModal('promotion-modal');
    pendingPromotionMove = null;
    if (isLearnMode()) startLearnTurn();
}

function describeThreats() {
    if (threatenedSquares.length === 0) return '';
    const names = threatenedSquares.map(([row, col]) => describePiece(boardState, row, col));
    return `⚠️ In danger: ${names.join(', ')}.`;
}

// The player is to move: show what is in danger and start analysing in the background.
function startLearnTurn() {
    pendingMistake = null;
    hintStage = 0;
    updateThreatenedSquares();
    drawBoard();
    showGameCoach([coachFeedback, describeThreats() || 'Your move.'].filter(Boolean).join('\n\n'));
    coachFeedback = '';
    getTurnAnalysis(getPosition());
}

// Called by executeMove() after every move of either side.
function continueLearnGame(played, isGameOver) {
    const isPlayersMove = turn === 'b';
    if (isPlayersMove) {
        threatenedSquares = [];
        drawBoard();
    }

    if (isGameOver) finishLearnGame(played, isPlayersMove);
    else if (isPlayersMove) reviewPlayerMove(played);
    else startLearnTurn();
}

function getPositionBeforeLastMove() {
    const snapshot = gameStateHistory[gameStateHistory.length - 1];
    return {
        state: snapshot.boardState,
        turn: snapshot.turn,
        castlingRights: snapshot.castlingRights,
        enPassantTarget: snapshot.enPassantTarget
    };
}

function recordMistake(mistake) {
    // The same position again means that the player retried; keep the first attempt.
    const isKnown = gameMistakes.some(known => positionToFEN(known.position) === positionToFEN(mistake.position));
    if (!isKnown) gameMistakes.push(mistake);
}

function createMistake(position, played, before, lossCp, explanation) {
    return {
        position,
        ply: moveHistory.length - 1,
        notation: moveNotation(position, played),
        best: findMove(position, before.pv[0]),
        scoreBefore: before.score,
        lossCp,
        explanation
    };
}

function praiseMove(position, played, before, lossCp) {
    const best = findMove(position, before.pv[0]);
    const isBest = best && moveNotation(position, best) === moveNotation(position, played);
    if (isBest) return '🌟 Excellent! That was my favourite move too.';
    if (lossCp <= GOOD_MOVE_LOSS_CP) return '👍 Good move!';
    return 'Okay, but there was something a little better.';
}

// Compares the engine's view before and after the player's move, and stops for a mistake.
async function reviewPlayerMove(played) {
    const boardAfterMove = boardState;
    const position = getPositionBeforeLastMove();
    showCoach('Hmm, let me look at that...', []);

    const before = await getTurnAnalysis(position);
    if (boardState !== boardAfterMove) return;
    const after = before && await analysePosition(boardToFEN());
    if (boardState !== boardAfterMove) return;

    if (!before || !after) {
        coachFeedback = "I can't check your moves right now.";
        scheduleNextAIMove();
        return;
    }

    const lossCp = centipawnLoss(before.score, after.score);
    const isInterrupted = shouldInterrupt(before.score, lossCp, getCoachLevel());
    if (!isInterrupted && lossCp < REVIEW_LOSS_CP) {
        coachFeedback = praiseMove(position, played, before, lossCp);
        showCoach(coachFeedback, []);
        scheduleNextAIMove();
        return;
    }

    const mistake = createMistake(position, played, before, lossCp, explainMistake(position, played, before, after));
    recordMistake(mistake);
    if (isInterrupted) {
        mistake.continuation = lineToSAN(getPosition(), after.pv, CONTINUATION_MOVES);
        pendingMistake = mistake;
        askAboutMistake();
    } else {
        coachFeedback = praiseMove(position, played, before, lossCp);
        scheduleNextAIMove();
    }
}

function askAboutMistake() {
    playSound('check');
    showCoach(`🤔 Are you sure about ${pendingMistake.notation}?\n${pendingMistake.explanation.focus}`, [
        { icon: 'undo', label: 'Try again', onClick: undoMove, isPrimary: true },
        { icon: 'search', label: 'Show me why', onClick: showMistakeReason },
        { icon: 'play', label: 'Play it anyway', onClick: keepMistake }
    ]);
}

function showMistakeReason() {
    const { explanation, continuation } = pendingMistake;
    const showsLine = getCoachLevel().showsContinuation && continuation.length > 0;
    const line = showsLine ? `\n\nPossible line: ${continuation.join(' ')}` : '';

    if (explanation.reply) highlightMove(explanation.reply);
    showCoach(explanation.text + line, [
        { icon: 'undo', label: 'Try again', onClick: undoMove, isPrimary: true },
        { icon: 'play', label: 'Play it anyway', onClick: keepMistake }
    ]);
}

function keepMistake() {
    pendingMistake = null;
    currentHint = null;
    drawBoard();
    showCoach("All right, let's see what happens!", []);
    scheduleNextAIMove();
}

// The first hint gives the idea, the second the piece and the third the move.
async function requestCoachHint() {
    if (activeExercise) {
        showExerciseHint();
        return;
    }
    if (turn !== 'w' || gameResult !== '*') return;

    const board = boardState;
    const position = getPosition();
    setHintButtonBusy(true);
    const analysis = await getTurnAnalysis(position);
    setHintButtonBusy(false);
    if (boardState !== board || activeExercise) return;

    const best = analysis && findMove(position, analysis.pv[0]);
    if (!best) {
        showGameCoach("I can't give a hint right now.");
        return;
    }

    hintStage++;
    if (hintStage === 1) {
        showGameCoach(`💡 ${describeIdea(position, best)}`);
    } else if (hintStage === 2) {
        currentHint = { from: best.from, to: null };
        drawBoard();
        showGameCoach(`💡 Move your ${describePiece(boardState, ...best.from)}. But where?`);
    } else {
        highlightMove(best);
        showGameCoach(`💡 I would play ${moveNotation(position, best)}.`);
    }
}

/* =====================================================================
 * End of the game and review
 * ===================================================================== */

function getReviewMoments() {
    return selectReviewMoments(gameMistakes, REVIEW_MOMENT_COUNT);
}

function updateReviewButton() {
    byId('gameover-review-btn').style.display = getReviewMoments().length > 0 ? 'inline-flex' : 'none';
}

async function finishLearnGame(played, isPlayersMove) {
    const board = boardState;
    updateReviewButton();
    showCoach('Good game! Woof!', [{ icon: 'lessons', label: 'Lessons', onClick: openLessonMenu }]);

    // A checkmate by the player needs no comment, but a draw may have thrown away a win.
    const isPlayersDraw = isPlayersMove && gameResult === '1/2-1/2';
    if (!isPlayersDraw) return;

    const drawReason = gameTermination;
    const position = getPositionBeforeLastMove();
    const before = await getTurnAnalysis(position);
    if (!before || boardState !== board) return;

    const drawScore = { type: 'cp', value: 0 };
    const lossCp = centipawnLoss(before.score, drawScore);
    if (lossCp < REVIEW_LOSS_CP) return;
    const text = `You were winning, but this move made it a draw by ${drawReason}.`;
    recordMistake(createMistake(position, played, before, lossCp, { kind: 'draw', text }));
    updateReviewButton();
}

function startReview() {
    const moments = getReviewMoments();
    if (moments.length > 0) showReviewMoment(moments, 0);
}

function reviewPrompt({ ply, notation, explanation }, index, count) {
    const moveNumber = Math.floor(ply / 2) + 1;
    return `Moment ${index + 1} of ${count}: on move ${moveNumber} you played ${notation}.\n` +
        `${explanation.text}\n\nFind a better move!`;
}

function showReviewMoment(moments, index) {
    const mistake = moments[index];
    const isLast = index === moments.length - 1;
    const bestNotation = mistake.best ? moveNotation(mistake.position, mistake.best) : null;

    startExercise({
        title: 'Review',
        prompt: reviewPrompt(mistake, index, moments.length),
        position: mistake.position,
        getHintMove: () => mistake.best,
        check: attempt => checkReviewMove(mistake, bestNotation, attempt),
        next: {
            icon: isLast ? 'finish' : 'next',
            label: isLast ? 'Finish the review' : 'Next moment',
            onClick: () => (isLast ? closeExercises() : showReviewMoment(moments, index + 1))
        }
    });
}

// Accepts the engine's move, and any other move that is about as good.
async function checkReviewMove({ scoreBefore }, bestNotation, { notation, after }) {
    if (notation === bestNotation || notation.endsWith('#')) {
        return { isSolved: true, text: `🌟 Yes! ${notation} is the best move.` };
    }
    if (hasAnyLegalMove(after.turn, after.state, after.castlingRights, after.enPassantTarget)) {
        const analysis = await analysePosition(positionToFEN(after));
        const isGood = analysis && isGoodAlternative(scoreBefore, centipawnLoss(scoreBefore, analysis.score));
        if (isGood) return { isSolved: true, text: `👍 ${notation} is good too! I had ${bestNotation} in mind.` };
    }
    return { isWrong: true, text: `Not ${notation}. Try again!` };
}

/* =====================================================================
 * Exercises: a position to solve on the board, for the lessons and the review
 *
 * An exercise is { title, prompt, position, getHintMove(), check(attempt), next }.
 * check() gets { notation, after } and returns, possibly as a promise, an object with
 * text and one of: isSolved, isWrong, or neither when the exercise goes on. `reply` is
 * Black's answer in SAN, if there is one.
 * ===================================================================== */

function setBoardPosition(position) {
    boardState = position.state;
    turn = position.turn;
    castlingRights = position.castlingRights;
    enPassantTarget = position.enPassantTarget;
    currentHint = null;
    clearSelection();
    updateScoreDisplay();
    drawBoard();
}

function suspendGame() {
    cancelLokisTurn();
    byId('speech-bubble').style.display = 'none';
    hideModal('gameover-modal');
    hideModal('promotion-modal');
    pendingPromotionMove = null;
    if (!suspendedGame) suspendedGame = { ...captureGameState(), gameResult, gameTermination };
}

function startExercise(exercise) {
    suspendGame();
    activeExercise = exercise;
    byId('info').textContent = exercise.title;
    restartExercise();
}

function restartExercise() {
    cancelEngineSearches();
    if (activeExercise.onRestart) activeExercise.onRestart();
    setBoardPosition(activeExercise.position);
    showExerciseCoach(activeExercise.prompt);
}

function showExerciseCoach(text, isSolved = false) {
    const { getHintMove, next } = activeExercise;
    const actions = [];
    if (isSolved) actions.push({ ...next, isPrimary: true });
    if (!isSolved && getHintMove) actions.push({ icon: 'hint', label: 'Show the move', onClick: showExerciseHint });
    actions.push({ icon: 'restart', label: 'Start over', onClick: restartExercise });
    if (!isSolved) actions.push({ icon: 'skip', label: 'Skip', onClick: next.onClick });
    actions.push({ icon: 'close', label: 'Back to the game', onClick: closeExercises });
    showCoach(text, actions);
}

function showExerciseHint() {
    const hintMove = turn === 'w' && activeExercise.getHintMove && activeExercise.getHintMove();
    if (hintMove) highlightMove(hintMove);
}

// Called by executeMove() while an exercise is on the board.
async function playExerciseMove(played) {
    const exercise = activeExercise;
    const position = getPosition();
    const notation = moveNotation(position, played);
    const after = positionAfter(position, played);
    setBoardPosition(after); // It is now Black's turn, which also blocks the player's input
    playMoveSound(notation.endsWith('+'), notation.includes('x'));

    const verdict = await exercise.check({ notation, after });
    if (boardState !== after.state) return;

    showExerciseCoach(verdict.text, verdict.isSolved);
    if (verdict.isSolved) {
        playSound('victory');
        return;
    }
    if (verdict.isWrong) {
        setTimeout(() => {
            if (boardState === after.state) setBoardPosition(position);
        }, EXERCISE_REVERT_DELAY_MS);
    } else if (verdict.reply) {
        setTimeout(() => playExerciseReply(after, verdict.reply), EXERCISE_REPLY_DELAY_MS);
    } else {
        setBoardPosition({ ...after, turn: 'w' });
    }
}

function playExerciseReply(position, reply) {
    if (boardState !== position.state) return;
    const { state, castlingRights: rights, enPassantTarget: target } = position;
    const { from, move, promo } = sanToMove(reply, state, position.turn, rights, target);
    animateMove(from[0], from[1], move.r, move.c, () => {
        if (boardState !== state) return;
        setBoardPosition(positionAfter(position, { from, move, promotion: promo }));
        playMoveSound(false, reply.includes('x'));
    });
}

// Puts the game back on the board. Exercises can only be opened on the player's turn
// or after the game, so Loki never has a move to make here.
function closeExercises() {
    cancelLokisTurn();
    const game = suspendedGame;
    activeExercise = null;
    suspendedGame = null;
    restoreGameState(game);
    currentHint = null;
    clearSelection();
    setGameResult(game.gameResult, game.gameTermination);
    updateScoreDisplay();
    drawBoard();
    resumeLearnGame();
}

function resumeLearnGame() {
    if (gameResult !== '*') {
        byId('info').textContent = 'Game Over!';
        showCoach('Well done! Ready for a new game?', [{ icon: 'lessons', label: 'Lessons', onClick: openLessonMenu }]);
        showModal('gameover-modal');
        return;
    }
    showTurnInfo(isKingInCheck(turn, boardState));
    startLearnTurn();
}

/* =====================================================================
 * Lessons
 * ===================================================================== */

// Ids of the solved lesson steps. Damaged or foreign data counts as no progress.
function loadLessonProgress() {
    try {
        const saved = JSON.parse(localStorage.getItem(LESSON_PROGRESS_STORAGE_KEY));
        return new Set(Array.isArray(saved) ? saved : []);
    } catch (error) {
        console.warn("Failed to load lesson progress:", error);
        return new Set();
    }
}

function markLessonStepSolved(stepId) {
    const solvedIds = loadLessonProgress().add(stepId);
    localStorage.setItem(LESSON_PROGRESS_STORAGE_KEY, JSON.stringify([...solvedIds]));
}

// The game stays on the board, and can be played, until a lesson is picked.
function openLessonMenu() {
    const solvedIds = loadLessonProgress();
    const lessonActions = CHESS_LESSONS.map(lesson => {
        const solvedCount = lesson.steps.filter(step => solvedIds.has(step.id)).length;
        const isDone = solvedCount === lesson.steps.length;
        const firstUnsolved = lesson.steps.findIndex(step => !solvedIds.has(step.id));
        return {
            icon: isDone ? 'check' : null,
            label: isDone ? lesson.title : `${lesson.title} (${solvedCount}/${lesson.steps.length})`,
            onClick: () => showLessonStep(lesson, Math.max(0, firstUnsolved))
        };
    });
    showCoach('What would you like to practise?', [
        ...lessonActions,
        { icon: 'close', label: 'Back to the game', onClick: resumeLearnGame }
    ]);
}

function showLessonStep(lesson, index) {
    const step = lesson.steps[index];
    const isLast = index === lesson.steps.length - 1;
    const goal = step.captureAll ? createCaptureGoal() : createLineGoal(step.line);

    startExercise({
        title: `Lesson ${index + 1}/${lesson.steps.length}`,
        prompt: step.text,
        position: parseFEN(step.fen),
        ...goal,
        check: attempt => {
            const verdict = goal.check(attempt);
            if (verdict.isSolved) markLessonStepSolved(step.id);
            return verdict;
        },
        next: {
            icon: isLast ? 'lessons' : 'next',
            label: isLast ? 'More lessons' : 'Next',
            onClick: () => (isLast ? leaveLesson() : showLessonStep(lesson, index + 1))
        }
    });
}

function leaveLesson() {
    closeExercises();
    openLessonMenu();
}

function createCaptureGoal() {
    return {
        check: ({ after }) => {
            const remaining = after.state.flat().filter(piece => piece[0] === 'b').length;
            if (remaining === 0) return { isSolved: true, text: '🌟 Woof! You got them all!' };
            return { text: `Keep going! Left to capture: ${remaining}.` };
        }
    };
}

function isStalemate({ state, turn: sideToMove, castlingRights: rights, enPassantTarget: target }) {
    return !isKingInCheck(sideToMove, state) && !hasAnyLegalMove(sideToMove, state, rights, target);
}

// The player follows a line of moves; any checkmate is accepted as well.
function createLineGoal(line) {
    let nextIndex = 0;
    return {
        onRestart: () => { nextIndex = 0; },
        getHintMove: () => {
            const found = sanToMove(line[nextIndex], boardState, turn, castlingRights, enPassantTarget);
            return found && { from: found.from, move: found.move };
        },
        check: ({ notation, after }) => {
            if (notation !== line[nextIndex] && !notation.endsWith('#')) {
                const text = isStalemate(after)
                    ? "Stalemate! Loki can't move but is not in check, so it's a draw. Try again!"
                    : `${notation} is not the move we are looking for. Try again!`;
                return { isWrong: true, text };
            }
            if (nextIndex === line.length - 1 || notation.endsWith('#')) {
                return { isSolved: true, text: `🌟 Woof! ${notation} is right!` };
            }
            const reply = line[nextIndex + 1];
            nextIndex += 2;
            return { text: `Good! Loki answers ${reply}. What now?`, reply };
        }
    };
}
