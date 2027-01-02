/*
 * main.js - LokiChess: starts the game when the other scripts are loaded
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Start-up
 * ===================================================================== */

initMenus();
initStockfish();
initParticles();
loadSettings();
activeMode = byId('mode').value;
resetGame();
