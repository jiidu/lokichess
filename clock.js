/*
 * clock.js - LokiChess: the chess clock
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Chess clock
 * ===================================================================== */

function stopClock() {
    clearInterval(clockInterval);
    isClockActive = false;
}

function initClocks() {
    clearInterval(clockInterval);
    hasFirstMoveBeenMade = false;
    const timeControl = getTimeControl();
    const clocksVisible = timeControl !== 'none';

    byId('clock-white').style.display = clocksVisible ? 'flex' : 'none';
    byId('clock-black').style.display = clocksVisible ? 'flex' : 'none';

    if (!clocksVisible) {
        isClockActive = false;
        return;
    }

    // Time controls are written as "seconds|increment", e.g. "180|2".
    const [startSeconds, incrementSeconds] = timeControl.split('|').map(Number);
    whiteTime = startSeconds;
    blackTime = startSeconds;
    clockIncrement = incrementSeconds;
    isClockActive = true;

    updateClockUI();
    startClockTimer();
}

function startClockTimer() {
    clearInterval(clockInterval);
    clockInterval = setInterval(tickClock, 1000);
}

// Runs once a second and takes a second off the side to move.
function tickClock() {
    if (!isClockActive || !hasFirstMoveBeenMade) return;

    if (turn === 'w') whiteTime--;
    else blackTime--;

    const timeLeft = turn === 'w' ? whiteTime : blackTime;
    if (timeLeft <= 0) {
        if (turn === 'w') whiteTime = 0;
        else blackTime = 0;
        updateClockUI();
        handleTimeout(turn);
        return;
    }
    updateClockUI();
}

function addClockIncrement(color) {
    if (!isClockActive || clockIncrement <= 0) return;
    if (color === 'w') whiteTime += clockIncrement;
    else blackTime += clockIncrement;
    updateClockUI();
}

function formatTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${padTwoDigits(minutes)}:${padTwoDigits(remainingSeconds)}`;
}

function updateClockUI() {
    if (!isClockActive) return;

    const clocks = [
        { color: 'w', time: whiteTime, timeId: 'time-white', clockId: 'clock-white' },
        { color: 'b', time: blackTime, timeId: 'time-black', clockId: 'clock-black' }
    ];
    for (const clock of clocks) {
        const clockElement = byId(clock.clockId);
        byId(clock.timeId).textContent = formatTime(clock.time);
        clockElement.classList.toggle('active', turn === clock.color && hasFirstMoveBeenMade);
        clockElement.classList.toggle('low-time', clock.time <= LOW_TIME_WARNING_SECONDS);
    }
}

function handleTimeout(losingColor) {
    const winningColor = opponent(losingColor);
    setGameResult(resultForWinner(winningColor), 'time forfeit');
    stopClock();

    byId('info').textContent = `Game Over! ${colorName(winningColor)} won on time!`;

    if (!isAIMode()) {
        triggerGameOver(true, `${colorName(winningColor)} won on time!`);
    } else if (losingColor === 'b') {
        triggerGameOver(true, "Timeout! You won on time!");
    } else {
        triggerGameOver(false, "Timeout! Loki won on time!");
    }
}
