/*
 * side-panels.js - LokiChess: the speech bubble, the opening names and the side panels
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Speech bubble and openings
 * ===================================================================== */

function showSpeechBubble(text) {
    const bubble = byId('speech-bubble');
    bubble.textContent = text;
    bubble.style.display = 'block';

    clearTimeout(speechBubbleTimer);
    speechBubbleTimer = setTimeout(() => {
        bubble.style.display = 'none';
    }, SPEECH_BUBBLE_DURATION_MS);
}

// Longest line in the opening library, in plies
const MAX_OPENING_PLIES = typeof CHESS_OPENINGS === 'undefined' ? 0 :
    Math.max(0, ...Object.keys(CHESS_OPENINGS).map(moves => moves.split(' ').length));

// The opening with the longest move sequence that the game starts with, matched on whole moves.
function findOpening(gameMoves) {
    let bestText = null;
    let bestLength = 0;
    for (const [moves, text] of Object.entries(CHESS_OPENINGS)) {
        const gameFollowsLine = gameMoves === moves || gameMoves.startsWith(moves + ' ');
        if (gameFollowsLine && moves.length > bestLength) {
            bestText = text;
            bestLength = moves.length;
        }
    }
    return bestText;
}

function addOpeningToAILog(openingText) {
    const entry = createAILogEntry();
    entry.style.borderLeft = '3px solid #00f2fe';
    entry.style.paddingLeft = '6px';
    entry.style.background = 'rgba(0, 242, 254, 0.08)';
    entry.innerHTML = `<div style="color:#00f2fe; font-weight:bold;">Loki identified an opening:</div>` +
        `<div style="color:#ddd; margin-top:2px;">${textToHTMLLines(openingText)}</div>`;
    scrollAILogToBottom();
}

function checkAndAnnounceOpening() {
    if (typeof CHESS_OPENINGS === 'undefined') return;
    if (moveHistory.length > MAX_OPENING_PLIES) return;

    const opening = findOpening(moveHistory.join(' '));
    if (!opening || opening === lastAnnouncedOpening) return;

    lastAnnouncedOpening = opening;
    showSpeechBubble(opening.replace(EMOJI_PATTERN, '').trim());

    openingHistoryMap[moveHistory.length - 1] = opening;
    rebuildMoveLogUI();
    addOpeningToAILog(opening);
}

/* =====================================================================
 * Side panels
 * ===================================================================== */

function toggleSidePanels() {
    const showThoughts = byId('thoughts-toggle').checked;
    const showLog = byId('log-toggle').checked;
    byId('ai-panel').style.display = showThoughts ? 'flex' : 'none';
    byId('move-panel').style.display = showLog ? 'flex' : 'none';
    byId('side-panel').style.display = (showThoughts || showLog) ? 'flex' : 'none';
}
