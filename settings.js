/*
 * settings.js - LokiChess: the settings, saved in localStorage
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Settings (saved in localStorage)
 * ===================================================================== */

// Each saved setting: its key in storage, the element it comes from, and
// what to run after it has been restored.
const SETTINGS_FIELDS = [
    { key: 'mode', elementId: 'mode', property: 'value' },
    { key: 'learnLevel', elementId: 'learn-level', property: 'value' },
    { key: 'timeControl', elementId: 'time-control', property: 'value' },
    { key: 'difficulty', elementId: 'difficulty', property: 'value' },
    { key: 'theme', elementId: 'theme', property: 'value', onLoad: changeTheme },
    { key: 'texture', elementId: 'texture', property: 'value', onLoad: changeTexture },
    { key: 'musicTrack', elementId: 'music-track', property: 'value' },
    { key: 'particlesToggle', elementId: 'particles-toggle', property: 'checked' },
    { key: 'thoughtsToggle', elementId: 'thoughts-toggle', property: 'checked' },
    { key: 'logToggle', elementId: 'log-toggle', property: 'checked' },
    { key: 'soundToggle', elementId: 'sound-toggle', property: 'checked' },
    { key: 'musicToggle', elementId: 'music-toggle', property: 'checked' },
    { key: 'musicVol', elementId: 'music-vol', property: 'value', onLoad: updateMusicVol }
];

function saveSettings() {
    const settings = {};
    for (const field of SETTINGS_FIELDS) {
        settings[field.key] = byId(field.elementId)[field.property];
    }
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

function loadSettings() {
    const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!saved) return;
    try {
        const settings = JSON.parse(saved);
        for (const field of SETTINGS_FIELDS) {
            const value = settings[field.key];
            if (value === undefined) continue;
            const element = byId(field.elementId);
            const isUnknownOption = element.options && ![...element.options].some(option => option.value === value);
            if (isUnknownOption) continue; // Saved by another version of the game
            element[field.property] = value;
            if (field.onLoad) field.onLoad(value);
        }
        toggleSidePanels();
    } catch (error) {
        console.warn("Failed to load settings:", error);
    }
}

// When learning, the player's own level also decides how well Loki plays.
function getActiveDifficulty() {
    const key = isLearnMode() ? getCoachLevel().opponent : byId('difficulty').value;
    return DIFFICULTY_LEVELS[key];
}

function getActiveDifficultyName() {
    if (isDrunkAI) return DRUNK_LOKI_NAME;
    const level = getActiveDifficulty();
    return level ? level.name : "Loki";
}

function getActiveDifficultySearch() {
    return getActiveDifficulty() || DEFAULT_SEARCH;
}

function onDifficultyChange() {
    if (stockfish && aiReady) {
        stockfish.postMessage("setoption name Skill Level value " + getActiveDifficultySearch().skill);
    }
}
