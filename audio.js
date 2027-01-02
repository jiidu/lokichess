/*
 * audio.js - LokiChess: sound effects, themes and music
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 */

/* =====================================================================
 * Sound effects (synthesized with Web Audio)
 * ===================================================================== */

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

// Tone sound effects. Times are in seconds from the start of the sound; each
// pitch step either jumps to a frequency ('set') or glides to it ('exponential',
// 'linear'). The volume always fades out linearly over the whole duration.
const TONE_EFFECTS = {
    move: {
        waveform: 'sine', volume: 0.3, duration: 0.08,
        pitch: [{ at: 0, frequency: 300, glide: 'set' }, { at: 0.08, frequency: 150, glide: 'exponential' }]
    },
    capture: {
        waveform: 'sine', volume: 0.4, duration: 0.12,
        pitch: [{ at: 0, frequency: 600, glide: 'set' }, { at: 0.12, frequency: 200, glide: 'exponential' }]
    },
    check: {
        waveform: 'sine', volume: 0.3, duration: 0.25,
        pitch: [{ at: 0, frequency: 800, glide: 'set' }, { at: 0.1, frequency: 600, glide: 'set' }]
    },
    // A rising A major arpeggio: A4, C#5, E5, A5.
    victory: {
        waveform: 'triangle', volume: 0.3, duration: 0.6,
        pitch: [
            { at: 0, frequency: 440, glide: 'set' },
            { at: 0.1, frequency: 554.37, glide: 'set' },
            { at: 0.2, frequency: 659.25, glide: 'set' },
            { at: 0.3, frequency: 880, glide: 'set' }
        ]
    },
    defeat: {
        waveform: 'sawtooth', volume: 0.3, duration: 0.5,
        pitch: [{ at: 0, frequency: 300, glide: 'set' }, { at: 0.5, frequency: 100, glide: 'linear' }]
    },
    switcharoo: {
        waveform: 'sine', volume: 0.3, duration: 0.3,
        pitch: [
            { at: 0, frequency: 300, glide: 'set' },
            { at: 0.15, frequency: 900, glide: 'exponential' },
            { at: 0.3, frequency: 400, glide: 'exponential' }
        ]
    },
    drink: {
        waveform: 'sine', volume: 0.3, duration: 0.2,
        pitch: [{ at: 0, frequency: 220, glide: 'set' }, { at: 0.08, frequency: 330, glide: 'set' }]
    }
};

// Near-silent end volume: an exponential ramp cannot reach zero.
const FADE_OUT_VOLUME = 0.01;

function playTone(effect, startTime) {
    const oscillator = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    oscillator.connect(gain);
    gain.connect(audioCtx.destination);

    oscillator.type = effect.waveform;
    for (const step of effect.pitch) {
        const time = startTime + step.at;
        if (step.glide === 'exponential') oscillator.frequency.exponentialRampToValueAtTime(step.frequency, time);
        else if (step.glide === 'linear') oscillator.frequency.linearRampToValueAtTime(step.frequency, time);
        else oscillator.frequency.setValueAtTime(step.frequency, time);
    }

    gain.gain.setValueAtTime(effect.volume, startTime);
    gain.gain.linearRampToValueAtTime(FADE_OUT_VOLUME, startTime + effect.duration);

    oscillator.start(startTime);
    oscillator.stop(startTime + effect.duration);
}

// White noise through a closing low-pass filter.
function playGunshot(startTime) {
    const duration = 0.15;
    const sampleCount = audioCtx.sampleRate * duration;
    const buffer = audioCtx.createBuffer(1, sampleCount, audioCtx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
        samples[i] = Math.random() * 2 - 1;
    }

    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1200, startTime);
    filter.frequency.exponentialRampToValueAtTime(50, startTime + duration);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.8, startTime);
    gain.gain.exponentialRampToValueAtTime(FADE_OUT_VOLUME, startTime + duration);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    noise.start(startTime);
    noise.stop(startTime + duration);
}

function playSound(type) {
    if (!byId('sound-toggle').checked) return;
    // Browsers keep audio suspended until the user has interacted with the page.
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    if (type === 'gunshot') playGunshot(now);
    else if (TONE_EFFECTS[type]) playTone(TONE_EFFECTS[type], now);
}

/* =====================================================================
 * Themes and music
 * ===================================================================== */

function changeTheme(themeName) {
    // The body also has classes for the learn mode and the tricks, which must stay.
    const oldThemes = [...document.body.classList].filter(name => name.startsWith('theme-'));
    document.body.classList.remove(...oldThemes);
    document.body.classList.add(themeName);
}

function changeTexture(textureName) {
    byId('board').className = textureName;
}

function playBackgroundMusic() {
    if (!byId('music-toggle').checked) return;
    byId('bg-music').play().catch(error => console.warn("Music could not be played:", error));
}

function changeMusicTrack(trackFile) {
    if (trackFile === 'shuffle') {
        playRandomTrack();
        return;
    }
    // The value comes from the page (and from localStorage through the settings),
    // so only a file from our own track list is ever used as the audio source.
    const knownTrack = MUSIC_TRACKS.find(track => track === trackFile);
    if (!knownTrack) {
        console.warn("Unknown music track:", trackFile);
        return;
    }
    const bgMusic = byId('bg-music');
    bgMusic.loop = true;
    bgMusic.src = knownTrack;
    lastPlayedTrack = knownTrack;
    playBackgroundMusic();
}

// Shuffle never plays the same track twice in a row.
function playRandomTrack() {
    const bgMusic = byId('bg-music');
    bgMusic.loop = false;

    const otherTracks = MUSIC_TRACKS.filter(track => track !== lastPlayedTrack);
    const randomTrack = pickRandom(otherTracks.length > 0 ? otherTracks : MUSIC_TRACKS);
    lastPlayedTrack = randomTrack;
    bgMusic.src = randomTrack;
    playBackgroundMusic();
}

function handleMusicEnded() {
    if (byId('music-track').value === 'shuffle') playRandomTrack();
}

// Browsers block audio until the first click or tap.
document.addEventListener('click', startMusicFirstTime, { once: true });
document.addEventListener('touchstart', startMusicFirstTime, { once: true });

function startMusicFirstTime() {
    if (!musicStarted && byId('music-toggle').checked) toggleMusic();
}

function toggleMusic() {
    const bgMusic = byId('bg-music');
    if (!byId('music-toggle').checked) {
        bgMusic.pause();
        return;
    }

    bgMusic.volume = byId('music-vol').value;
    if (byId('music-track').value === 'shuffle' || !bgMusic.src) {
        playRandomTrack();
    } else {
        bgMusic.loop = true;
        bgMusic.play()
            .then(() => { musicStarted = true; })
            .catch(error => console.warn("Music could not be played:", error));
    }
}

function updateMusicVol() {
    byId('bg-music').volume = byId('music-vol').value;
}
