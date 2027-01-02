/*
 * move-log.js - LokiChess: the move log, the score and the export in PGN format
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Move log and score
 * ===================================================================== */

function rebuildMoveLogUI() {
    const lines = [];
    for (let ply = 0; ply < moveHistory.length; ply += 2) {
        const moveNumber = ply / 2 + 1;
        const whiteMove = moveHistory[ply];
        const blackMove = moveHistory[ply + 1] || "";
        lines.push(`<div>${moveNumber}. ${whiteMove} ${blackMove}</div>`);

        for (const openingPly of [ply, ply + 1]) {
            const opening = openingPly < moveHistory.length && openingHistoryMap[openingPly];
            if (opening) lines.push(`<div class="opening-log-entry">${textToHTMLLines(opening)}</div>`);
        }
    }

    const logContent = byId('move-log-content');
    logContent.innerHTML = lines.join('') || "Game started.";
    logContent.scrollTop = logContent.scrollHeight;
}

function updateScoreDisplay() {
    const material = { w: 0, b: 0 };
    for (const row of boardState) {
        for (const piece of row) {
            if (piece) material[piece[0]] += PIECE_VALUES[piece[1]];
        }
    }

    const difference = material.w - material.b;
    const scoreElement = byId('score-display');
    if (difference > 0) scoreElement.textContent = `White +${difference}`;
    else if (difference < 0) scoreElement.textContent = `Black +${-difference}`;
    else scoreElement.textContent = "Equal (0)";
}

/* =====================================================================
 * Move log export: clipboard and .txt download, in PGN format
 * ===================================================================== */

function setGameResult(result, termination) {
    gameResult = result;
    gameTermination = termination;
}

function pgnEscape(value) {
    return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// The opening's name without emoji, description or trailing exclamation marks.
function pgnOpeningName() {
    if (!lastAnnouncedOpening) return '';
    const firstLine = lastAnnouncedOpening.split('\n')[0];
    return firstLine.replace(EMOJI_PATTERN, '').replace(/\s*[!]+$/, '').trim();
}

function pgnHeaders() {
    const date = gameStartDate;
    const timeControl = getTimeControl();
    const playingLoki = isAIMode();

    const headers = [
        ['Event', 'LokiChess game'],
        ['Site', 'https://lokichess.com'],
        ['Date', `${date.getFullYear()}.${padTwoDigits(date.getMonth() + 1)}.${padTwoDigits(date.getDate())}`],
        ['Round', '-'],
        ['White', playingLoki ? 'Player' : 'White'],
        ['Black', playingLoki ? `Loki (${getActiveDifficultyName()})` : 'Black'],
        ['Result', gameResult],
        // PGN writes "seconds+increment"; the setting uses "seconds|increment".
        ['TimeControl', timeControl === 'none' ? '-' : timeControl.replace(/\|/g, '+')]
    ];
    const opening = pgnOpeningName();
    if (opening) headers.push(['Opening', opening]);
    if (gameTermination) headers.push(['Termination', gameTermination]);
    headers.push(['Annotator', 'LokiChess by JP Hakoluoto']);
    return headers;
}

// Move numbers, moves and the Extras as {comments}, ending with the result.
function pgnMoveTokens() {
    const tokens = [];
    const hasExtrasAt = ply => extrasLog.some(entry => entry.ply === ply);
    const addCommentsAt = ply => {
        for (const entry of extrasLog) {
            if (entry.ply === ply) tokens.push(`{${entry.text.replace(/[{}]/g, '')}}`);
        }
    };

    moveHistory.forEach((move, ply) => {
        addCommentsAt(ply);
        const moveNumber = Math.floor(ply / 2) + 1;
        if (ply % 2 === 0) tokens.push(`${moveNumber}.`);
        else if (hasExtrasAt(ply)) tokens.push(`${moveNumber}...`); // Black's move after a comment
        tokens.push(move);
    });
    addCommentsAt(moveHistory.length);
    tokens.push(gameResult);
    return tokens;
}

function wrapTokens(tokens, maxWidth) {
    const lines = [];
    let line = '';
    for (const token of tokens) {
        if (line && (line + ' ' + token).length > maxWidth) {
            lines.push(line);
            line = token;
        } else {
            line = line ? line + ' ' + token : token;
        }
    }
    if (line) lines.push(line);
    return lines;
}

function buildPGN() {
    const headerLines = pgnHeaders().map(([name, value]) => `[${name} "${pgnEscape(value)}"]`);
    const moveLines = wrapTokens(pgnMoveTokens(), PGN_LINE_WIDTH);
    return headerLines.join('\n') + '\n\n' + moveLines.join('\n') + '\n';
}

// Older browsers and non-secure (http://) pages have no async clipboard API.
function copyWithHiddenTextarea(text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length); // needed on iOS
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    return copied;
}

function copyMoveLog() {
    const pgn = buildPGN();
    const reportSuccess = () => showSpeechBubble("Move log copied to the clipboard!");
    const copyWithFallback = () => {
        if (copyWithHiddenTextarea(pgn)) reportSuccess();
        else showSpeechBubble("Copy failed. Try the download button instead.");
    };

    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(pgn).then(reportSuccess, copyWithFallback);
    } else {
        copyWithFallback();
    }
}

function downloadMoveLog() {
    const date = gameStartDate;
    const datePart = `${date.getFullYear()}-${padTwoDigits(date.getMonth() + 1)}-${padTwoDigits(date.getDate())}`;
    const timePart = `${padTwoDigits(date.getHours())}${padTwoDigits(date.getMinutes())}`;
    const fileName = `lokichess-${datePart}-${timePart}.txt`;

    const url = URL.createObjectURL(new Blob([buildPGN()], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}
