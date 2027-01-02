/*
 * game-state.js - LokiChess: the constants, the state of the game and small helpers
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Constants
 * ===================================================================== */

const PROMOTION_CHOICES = ['Q', 'R', 'B', 'N'];

const STARTING_POSITION = [
    ['bR', 'bN', 'bB', 'bQ', 'bK', 'bB', 'bN', 'bR'],
    ['bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP', 'bP'],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP', 'wP'],
    ['wR', 'wN', 'wB', 'wQ', 'wK', 'wB', 'wN', 'wR']
];

const BOARD_SIZE = 8;
const LAST_ROW = BOARD_SIZE - 1;
const FILE_LETTERS = 'abcdefgh';
// Must match the square size in the CSS (#board grid and .square).
const SQUARE_SIZE_PX = 60;
const BOARD_SIZE_PX = BOARD_SIZE * SQUARE_SIZE_PX;
// Rows and columns of d4, e4, d5 and e5, used to describe central moves.
const CENTER_INDICES = [3, 4];

// Stockfish search settings per difficulty: depth in plies, time in ms, Skill Level 0-20.
const DIFFICULTY_LEVELS = {
    toddler: { name: 'Toddler Loki', depth: 1, moveTime: 100, skill: 0 },
    puppy: { name: 'Puppy Loki', depth: 1, moveTime: 150, skill: 3 },
    loki: { name: 'Loki', depth: 3, moveTime: 400, skill: 7 },
    senior: { name: 'Senior Loki', depth: 12, moveTime: 1500, skill: 20 },
    gm: { name: 'GM Loki', depth: 18, moveTime: 3000, skill: 20 }
};
// Used if the saved difficulty is not one of the levels above.
const DEFAULT_SEARCH = { depth: 8, moveTime: 1000, skill: 20 };
// Hints and White's moves in autoplay always use full strength.
const ANALYSIS_SEARCH = { depth: 18, moveTime: 2500, skill: 20 };
const DRUNK_SEARCH = { depth: 1, moveTime: 200, skill: 0 };
const DRUNK_LOKI_NAME = 'Drunk Loki 🍹';

// Evaluation thresholds in centipawns for the plain-language description.
const DECISIVE_ADVANTAGE_CP = 400;
const STRONG_ADVANTAGE_CP = 150;
const SLIGHT_ADVANTAGE_CP = 40;
const BEST_LINE_PREVIEW_MOVES = 4;

const AI_REPLY_DELAY_MS = 250;
const AUTOPLAY_MOVE_DELAY_MS = 600;
const FALLBACK_MOVE_DELAY_MS = 500;
// Must match the transition time of .shot-fly in the CSS.
const REVOLVER_SHOT_DURATION_MS = 500;
const MOVE_ANIMATION_MS = 250;
const SPEECH_BUBBLE_DURATION_MS = 5000;
const DOWNLOAD_URL_LIFETIME_MS = 1000;

const LOW_TIME_WARNING_SECONDS = 20;
// The 50-move rule counts moves by both sides, so 100 plies.
const FIFTY_MOVE_RULE_PLIES = 100;
const REPETITIONS_FOR_DRAW = 3;
const PGN_LINE_WIDTH = 80;

const SETTINGS_STORAGE_KEY = 'lokichess_settings';
const MUSIC_TRACK_COUNT = 8;
const MUSIC_TRACKS = Array.from({ length: MUSIC_TRACK_COUNT }, (_, index) => `chess_music/music${index + 1}.mp3`);
const EMOJI_PATTERN = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{27BF}]/gu;

// The modals live inside #board, so they are put back after every redraw.
const BOARD_MODAL_IDS = ['promotion-modal', 'autoplay-confirm-modal', 'gameover-modal'];

const GREETINGS = [
    "Woof! Ready for a game?",
    "Arf! Let's play some chess!",
    "Woof! Show me your best moves!",
    "Arf arf! Good luck, human!"
];

/* =====================================================================
 * Game state
 * ===================================================================== */

// The mode of the running game: 'ai', 'pvp' or 'learn'
let activeMode = 'ai';

// Position
let boardState;
let turn;
let castlingRights;
let enPassantTarget;
let halfmoveClock = 0;          // Plies since the last capture or pawn move (50-move rule)
let positionHistory = [];       // Position keys for threefold repetition
let moveHistory = [];           // SAN of every move
let gameStateHistory = [];      // Snapshots for undo, written by saveGameState()

// Result and export
let gameResult = '*';           // PGN result: '1-0', '0-1', '1/2-1/2' or '*' while playing
let gameTermination = '';       // Human readable reason, e.g. "checkmate"
let extrasLog = [];             // Extras used during the game: [{ ply, text }], exported as PGN comments
let gameStartDate = new Date();

// Player input
let selectedPos = null;
let validMoves = [];
let pendingPromotionMove = null;
let draggedPiece = null;
let dragStartPos = null;

// Engine
let stockfish = null;
let aiReady = false;
let engineRequest = null;       // The running search, see requestEngineSearch()
let queuedEngineRequest = null; // Starts when the running search has stopped
let aiMoveTimer = null;
let isAutoplayActive = false;
let currentHint = null;
let currentTurnAIAnalysis = { score: "", desc: "", pv: "" };
let activeThinkingElement = null; // The AI log entry that shows the running analysis
let lastExecutingAIType = "Loki";

// Openings: the last one announced, and the one found after each ply for the move log
let lastAnnouncedOpening = "";
let openingHistoryMap = {};

// Clock (times in seconds)
let clockInterval = null;
let whiteTime = 0;
let blackTime = 0;
let clockIncrement = 0;
let isClockActive = false;
let hasFirstMoveBeenMade = false;

// Extras
let isDrunkAI = false;
let isSwitcharooActive = false;
let switcharooFirstPiece = null;
let isRevolverActive = false;

// Interface
let musicStarted = false;
let lastPlayedTrack = null;
let speechBubbleTimer = null;

/* =====================================================================
 * Small helpers
 * ===================================================================== */

function byId(id) {
    return document.getElementById(id);
}

function showModal(id) {
    byId(id).style.display = 'flex';
}

function hideModal(id) {
    byId(id).style.display = 'none';
}

// True whenever Loki plays Black, so also when learning.
function isAIMode() {
    return activeMode !== 'pvp';
}

function isLearnMode() {
    return activeMode === 'learn';
}

// There is no hurry when learning, so the clock is off.
function getTimeControl() {
    return isLearnMode() ? 'none' : byId('time-control').value;
}

function colorName(color) {
    return color === 'w' ? 'White' : 'Black';
}

// PGN result when the given side wins.
function resultForWinner(color) {
    return color === 'w' ? '1-0' : '0-1';
}

function pieceImageUrl(piece) {
    return `chess_images/pieces/${piece}.svg`;
}

function isPromotionMove(piece, targetRow) {
    return piece[1] === 'P' && (targetRow === 0 || targetRow === LAST_ROW);
}

function textToHTMLLines(text) {
    return text.replace(/\n/g, '<br>');
}

function pickRandom(items) {
    return items[Math.floor(Math.random() * items.length)];
}

function padTwoDigits(number) {
    return String(number).padStart(2, '0');
}

function scrollAILogToBottom() {
    const aiContainer = byId('ai-log-content');
    aiContainer.scrollTop = aiContainer.scrollHeight;
}

// Adds an empty entry to the AI log; the caller fills it and scrolls.
function createAILogEntry() {
    const entry = document.createElement('div');
    entry.className = 'ai-log-entry';
    byId('ai-log-content').appendChild(entry);
    return entry;
}

function addAILogMessage(text, color) {
    const entry = createAILogEntry();
    entry.style.color = color;
    entry.textContent = text;
    scrollAILogToBottom();
}
