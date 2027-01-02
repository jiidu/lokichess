/*
 * effects.js - LokiChess: background particles and confetti
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Background particles
 * ===================================================================== */

const PARTICLE_COUNT = 40;
// Particles that leave the screen by this many pixels reappear on the other side.
const PARTICLE_WRAP_MARGIN = 10;
let backgroundParticles = [];
let particleAnimFrame = null;

function resizeParticleCanvas() {
    const canvas = byId('bg-particles-canvas');
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

function createParticle(canvas) {
    return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        radius: Math.random() * 3 + 1,
        speedY: -(Math.random() * 0.5 + 0.2),   // always drifts upwards
        speedX: (Math.random() - 0.5) * 0.3,
        colorType: Math.random() > 0.5 ? 1 : 2
    };
}

function initParticles() {
    resizeParticleCanvas();
    const canvas = byId('bg-particles-canvas');
    backgroundParticles = Array.from({ length: PARTICLE_COUNT }, () => createParticle(canvas));
    if (!particleAnimFrame) animateParticles();
}

function moveParticle(particle, canvas) {
    particle.y += particle.speedY;
    particle.x += particle.speedX;

    if (particle.y < -PARTICLE_WRAP_MARGIN) particle.y = canvas.height + PARTICLE_WRAP_MARGIN;
    if (particle.x < -PARTICLE_WRAP_MARGIN) particle.x = canvas.width + PARTICLE_WRAP_MARGIN;
    if (particle.x > canvas.width + PARTICLE_WRAP_MARGIN) particle.x = -PARTICLE_WRAP_MARGIN;
}

function drawParticles(canvas, context) {
    // The colours come from the active theme.
    const style = getComputedStyle(document.body);
    const color1 = style.getPropertyValue('--particle-color-1').trim() || 'rgba(255,255,255,0.3)';
    const color2 = style.getPropertyValue('--particle-color-2').trim() || 'rgba(255,255,255,0.2)';

    for (const particle of backgroundParticles) {
        context.beginPath();
        context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        context.fillStyle = particle.colorType === 1 ? color1 : color2;
        context.fill();
        moveParticle(particle, canvas);
    }
}

// Keeps running while particles are switched off, so they reappear as soon as they are switched on.
function animateParticles() {
    const canvas = byId('bg-particles-canvas');
    if (!canvas) return;
    const context = canvas.getContext('2d');

    context.clearRect(0, 0, canvas.width, canvas.height);
    if (byId('particles-toggle').checked) drawParticles(canvas, context);

    particleAnimFrame = requestAnimationFrame(animateParticles);
}

window.addEventListener('resize', resizeParticleCanvas);

/* =====================================================================
 * Confetti
 * ===================================================================== */

const CONFETTI_COUNT = 80;
const CONFETTI_COLORS = ['#f0d9b5', '#7b9652', '#00f2fe', '#e74c3c', '#f1c40f', '#ff007f'];

function createConfettiPiece(canvas) {
    return {
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height - canvas.height,   // starts above the board
        color: pickRandom(CONFETTI_COLORS),
        size: Math.random() * 8 + 4,
        speedY: Math.random() * 3 + 2,
        speedX: Math.random() * 2 - 1
    };
}

function launchConfetti() {
    const canvas = byId('confetti-canvas');
    const context = canvas.getContext('2d');
    canvas.width = BOARD_SIZE_PX;
    canvas.height = BOARD_SIZE_PX;

    const confetti = Array.from({ length: CONFETTI_COUNT }, () => createConfettiPiece(canvas));

    // Draws frames until every piece has fallen below the board.
    function renderFrame() {
        context.clearRect(0, 0, canvas.width, canvas.height);
        for (const piece of confetti) {
            context.fillStyle = piece.color;
            context.fillRect(piece.x, piece.y, piece.size, piece.size);
            piece.y += piece.speedY;
            piece.x += piece.speedX;
        }
        if (confetti.some(piece => piece.y < canvas.height)) requestAnimationFrame(renderFrame);
        else context.clearRect(0, 0, canvas.width, canvas.height);
    }
    renderFrame();
}
