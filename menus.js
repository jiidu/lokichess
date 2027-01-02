/*
 * menus.js - LokiChess: the New game, Menu and Loki's tricks dialogs
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 *
 * Interface only. The settings are in settings.js and the game flow in game-flow.js.
 */

// The choices in the New game dialog and the settings they change when the game starts.
// Until then the running game keeps its own values.
const NEW_GAME_FIELDS = [
    { fieldId: 'new-game-difficulty', settingId: 'difficulty' },
    { fieldId: 'new-game-learn-level', settingId: 'learn-level' },
    { fieldId: 'new-game-time-control', settingId: 'time-control' }
];

function openDialog(id) {
    byId(id).showModal();
}

function closeDialog(id) {
    byId(id).close();
}

// The content fills the whole dialog, so a click on the dialog itself is outside it.
function closeOnOutsideClick(event) {
    if (event.target === event.currentTarget) event.currentTarget.close();
}

function selectMenuTab(name) {
    document.querySelectorAll('[data-tab]').forEach(button => {
        button.setAttribute('aria-pressed', button.dataset.tab === name);
    });
    document.querySelectorAll('[data-tab-panel]').forEach(panel => {
        panel.classList.toggle('active', panel.dataset.tabPanel === name);
    });
}

/* =====================================================================
 * New game
 * ===================================================================== */

function getChosenMode() {
    return document.querySelector('input[name="new-game-mode"]:checked').value;
}

// Shows only the choices that matter in the chosen mode.
function updateNewGameFields() {
    const mode = getChosenMode();
    document.querySelectorAll('[data-modes]').forEach(row => {
        row.hidden = !row.dataset.modes.split(' ').includes(mode);
    });
}

function openNewGameDialog(mode = activeMode) {
    document.querySelector(`input[name="new-game-mode"][value="${mode}"]`).checked = true;
    for (const { fieldId, settingId } of NEW_GAME_FIELDS) {
        byId(fieldId).value = byId(settingId).value;
    }
    updateNewGameFields();
    openDialog('new-game-dialog');
}

function startNewGame() {
    for (const { fieldId, settingId } of NEW_GAME_FIELDS) {
        const field = byId(fieldId);
        // A choice that the mode does not use is hidden, and its setting stays as it was.
        const isUsed = !field.closest('[data-modes]').hidden;
        if (isUsed) byId(settingId).value = field.value;
    }
    activeMode = getChosenMode();
    // Learning is not saved: the next visit starts with an ordinary game.
    if (!isLearnMode()) byId('mode').value = activeMode;
    saveSettings();
    onDifficultyChange();
    closeDialog('new-game-dialog');
    resetGame();
}

/* =====================================================================
 * Loki's tricks, opened from the logo
 * ===================================================================== */

// The coach could not judge a game where pieces are swapped or shot.
function openTricks() {
    if (!isLearnMode()) openDialog('tricks-dialog');
}

/* =====================================================================
 * Start-up
 * ===================================================================== */

function initMenus() {
    renderIcons();
    for (const { fieldId, settingId } of NEW_GAME_FIELDS) {
        byId(fieldId).innerHTML = byId(settingId).innerHTML;
    }
    document.querySelectorAll('dialog').forEach(dialog => {
        dialog.addEventListener('click', closeOnOutsideClick);
    });
    selectMenuTab('game');
}
