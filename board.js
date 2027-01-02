/*
 * board.js - LokiChess: drawing the board, and moving by dragging and tapping
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Board rendering
 * ===================================================================== */

const isSquare = (position, row, col) => position && position[0] === row && position[1] === col;

function createPieceElement(piece, row, col) {
    const pieceElement = document.createElement('div');
    pieceElement.className = 'piece';
    pieceElement.style.backgroundImage = `url(${pieceImageUrl(piece)})`;
    pieceElement.dataset.r = row;
    pieceElement.dataset.c = col;
    pieceElement.addEventListener('mousedown', startDrag);
    pieceElement.addEventListener('touchstart', startDrag, { passive: false });
    return pieceElement;
}

function createSquareElement(row, col) {
    const square = document.createElement('div');
    square.className = `square ${(row + col) % 2 === 0 ? 'white-sq' : 'black-sq'}`;
    square.dataset.r = row;
    square.dataset.c = col;
    square.dataset.rowNum = BOARD_SIZE - row;
    square.dataset.colLetter = FILE_LETTERS[col];

    const piece = boardState[row][col];
    if (piece) square.appendChild(createPieceElement(piece, row, col));

    const isHintFrom = currentHint && isSquare(currentHint.from, row, col);
    const isHintTo = currentHint && isSquare(currentHint.to, row, col);
    // The hint highlight wins over the selection highlight on the same square.
    square.classList.toggle('selected', isSquare(selectedPos, row, col) && !isHintFrom);
    square.classList.toggle('valid-move', validMoves.some(move => move.r === row && move.c === col));
    square.classList.toggle('switcharoo-first', isSquare(switcharooFirstPiece, row, col));
    square.classList.toggle('threatened', isThreatenedSquare(row, col));
    square.classList.toggle('hint-from', isHintFrom);
    square.classList.toggle('hint-to', isHintTo);

    square.addEventListener('click', () => handleSquareClick(row, col));
    return square;
}

function drawBoard() {
    const boardElement = byId('board');
    const modals = BOARD_MODAL_IDS.map(byId);
    boardElement.innerHTML = '';
    modals.forEach(modal => boardElement.appendChild(modal));

    for (let row = 0; row < BOARD_SIZE; row++) {
        for (let col = 0; col < BOARD_SIZE; col++) {
            boardElement.appendChild(createSquareElement(row, col));
        }
    }
}

// Updates the highlights without recreating the squares: iOS WebKit drops a
// touch whose element is removed in the middle of it.
function refreshMoveHighlights() {
    document.querySelectorAll('.square').forEach(square => {
        const row = parseInt(square.dataset.r, 10);
        const col = parseInt(square.dataset.c, 10);
        square.classList.toggle('selected', isSquare(selectedPos, row, col));
        square.classList.toggle('valid-move', validMoves.some(move => move.r === row && move.c === col));
    });
}

/* =====================================================================
 * Player input: drag and drop, tap to move
 * ===================================================================== */

function clearSelection() {
    selectedPos = null;
    validMoves = [];
}

function isPlayersTurn() {
    return !(isAIMode() && turn === 'b');
}

// Screen position of a mouse or touch event (touchend only has changedTouches).
function getPointerPosition(event) {
    const touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
    const source = touch || event;
    return { x: source.clientX || 0, y: source.clientY || 0 };
}

// The board square under the pointer, or null when it is outside the board.
function getSquareAtPointer(event) {
    const pointer = getPointerPosition(event);
    const boardRect = byId('board').getBoundingClientRect();
    const col = Math.floor((pointer.x - boardRect.left) / SQUARE_SIZE_PX);
    const row = Math.floor((pointer.y - boardRect.top) / SQUARE_SIZE_PX);
    const onBoard = row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
    return onBoard ? { row, col } : null;
}

function beginDrag(pieceElement, event, row, col, onDrop) {
    // Stops the page from scrolling on touch screens as soon as the piece is touched.
    if (event.cancelable) event.preventDefault();

    draggedPiece = pieceElement;
    dragStartPos = { r: row, c: col };
    draggedPiece.classList.add('dragging');
    const pointer = getPointerPosition(event);
    moveAt(pointer.x, pointer.y);

    document.addEventListener('mousemove', onDrag);
    document.addEventListener('touchmove', onDrag, { passive: false });
    document.addEventListener('mouseup', onDrop);
    document.addEventListener('touchend', onDrop);
}

function stopDragListeners(onDrop) {
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('touchmove', onDrag);
    document.removeEventListener('mouseup', onDrop);
    document.removeEventListener('touchend', onDrop);
}

// Puts a dropped piece back where it was.
function cancelDrag() {
    draggedPiece.style.transform = 'none';
    draggedPiece = null;
}

function startDrag(event) {
    if (isAutoplayActive || isRevolverActive) return;
    const row = parseInt(this.dataset.r, 10);
    const col = parseInt(this.dataset.c, 10);

    if (isSwitcharooActive) {
        if (boardState[row][col]) beginDrag(this, event, row, col, endDragSwitcharoo);
        return;
    }

    if (!isPlayersTurn()) return;
    const piece = boardState[row][col];
    if (!piece || piece[0] !== turn) return;

    selectedPos = [row, col];
    validMoves = getLegalMoves(row, col, boardState, castlingRights, enPassantTarget);
    refreshMoveHighlights();
    beginDrag(this, event, row, col, endDrag);
}

function moveAt(clientX, clientY) {
    if (!draggedPiece) return;
    // Keep the pointer in the middle of the piece.
    const squareRect = draggedPiece.parentElement.getBoundingClientRect();
    const x = clientX - squareRect.left - SQUARE_SIZE_PX / 2;
    const y = clientY - squareRect.top - SQUARE_SIZE_PX / 2;
    draggedPiece.style.transform = `translate(${x}px, ${y}px)`;
}

function onDrag(event) {
    if (event.cancelable) event.preventDefault();
    const pointer = getPointerPosition(event);
    moveAt(pointer.x, pointer.y);
}

function endDragSwitcharoo(event) {
    stopDragListeners(endDragSwitcharoo);
    if (!draggedPiece) return;

    const target = getSquareAtPointer(event);
    draggedPiece.classList.remove('dragging');

    const movedToOtherSquare = target && (target.row !== dragStartPos.r || target.col !== dragStartPos.c);
    if (movedToOtherSquare) {
        draggedPiece = null;
        executeSwitcharoo(dragStartPos.r, dragStartPos.c, target.row, target.col);
        return;
    }

    // A tap: a mouse sends a click next, which picks the square, but a touch does not.
    cancelDrag();
    if (event.type === 'touchend') handleSwitcharooClick(dragStartPos.r, dragStartPos.c);
}

function endDrag(event) {
    stopDragListeners(endDrag);
    if (!draggedPiece) return;

    const target = getSquareAtPointer(event);
    draggedPiece.classList.remove('dragging');

    const move = target && validMoves.find(candidate => candidate.r === target.row && candidate.c === target.col);
    if (move) {
        draggedPiece = null;
        playPlayerMove([dragStartPos.r, dragStartPos.c], move);
        return;
    }

    cancelDrag();
    // A tap or click on the piece keeps it selected, so that the next one can move it.
    // No redraw here: replacing the square would swallow the click that follows a mouse press.
    const isTap = target && target.row === dragStartPos.r && target.col === dragStartPos.c;
    if (isTap) return;

    clearSelection();
    drawBoard();
}

// Animates the player's move, then asks for the promotion piece or plays it.
function playPlayerMove(from, move) {
    const [fromRow, fromCol] = from;
    const boardBefore = boardState;
    animateMove(fromRow, fromCol, move.r, move.c, () => {
        if (boardState !== boardBefore) return; // Undo or a new game during the animation
        clearSelection(); // Before the redraw, so that the move dots do not stay on the board
        const movingPiece = boardState[fromRow][fromCol];
        if (isPromotionMove(movingPiece, move.r)) {
            pendingPromotionMove = { from, move };
            showPromotionModal();
        } else {
            executeMove(from, move);
        }
    });
}

function handleSquareClick(row, col) {
    if (isRevolverActive) {
        fireRevolver(row, col);
        return;
    }
    if (isSwitcharooActive) {
        handleSwitcharooClick(row, col);
        return;
    }
    if (isAutoplayActive || !isPlayersTurn() || draggedPiece) return;

    // A tap on a highlighted square moves the selected piece there.
    if (selectedPos) {
        const move = validMoves.find(candidate => candidate.r === row && candidate.c === col);
        if (move) {
            playPlayerMove(selectedPos, move);
            return;
        }
    }

    // Otherwise a tap selects one of our pieces, or clears the selection.
    const piece = boardState[row][col];
    if (piece && piece[0] === turn) {
        selectedPos = [row, col];
        validMoves = getLegalMoves(row, col, boardState, castlingRights, enPassantTarget);
    } else {
        clearSelection();
    }
    drawBoard();
}

function showPromotionModal() {
    for (const type of PROMOTION_CHOICES) {
        byId(`promo-${type}`).style.backgroundImage = `url(${pieceImageUrl(turn + type)})`;
    }
    showModal('promotion-modal');
}

function selectPromotion(promotionPiece) {
    hideModal('promotion-modal');
    if (!pendingPromotionMove) return;
    executeMove(pendingPromotionMove.from, pendingPromotionMove.move, promotionPiece);
    pendingPromotionMove = null;
    clearSelection();
}

function animateMove(fromRow, fromCol, toRow, toCol, callback) {
    const pieceElement = document.querySelector(`.piece[data-r="${fromRow}"][data-c="${fromCol}"]`);
    if (!pieceElement) {
        callback();
        return;
    }

    const deltaX = (toCol - fromCol) * SQUARE_SIZE_PX;
    const deltaY = (toRow - fromRow) * SQUARE_SIZE_PX;
    pieceElement.style.transition = `transform ${MOVE_ANIMATION_MS}ms cubic-bezier(0.25, 1, 0.5, 1)`;
    pieceElement.style.transform = `translate(${deltaX}px, ${deltaY}px)`;

    setTimeout(() => {
        pieceElement.style.transition = 'none';
        pieceElement.style.transform = 'none';
        callback();
    }, MOVE_ANIMATION_MS);
}
