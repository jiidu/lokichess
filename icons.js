/*
 * icons.js - LokiChess: the icon set of the interface
 * Copyright (c) 2026 JP Hakoluoto - https://github.com/jiidu/lokichess
 * Licensed under the GNU GPL v3 or later, with additional terms (see LICENSE).
 *
 * Every icon is drawn on a 24 x 24 grid with rounded strokes in the current text colour,
 * so the theme decides the colour. Shapes with the class "fill" also get a soft fill.
 * In the markup, <span data-icon="name"></span> is filled by renderIcons().
 */

const ICONS = {
    newGame: `
        <circle class="fill" cx="9" cy="6.5" r="3"/>
        <path class="fill" d="M7.5 10.5h3c0 3.5.9 5.3 2.7 7H4.8c1.8-1.7 2.7-3.5 2.7-7z"/>
        <path d="M3.5 21h11M18.5 4.5v6M15.5 7.5h6"/>`,
    undo: `
        <path d="M8.5 4.5 4 9l4.5 4.5"/>
        <path d="M4 9h10a5.5 5.5 0 0 1 0 11H8"/>`,
    hint: `
        <path class="fill" d="M9 16.5c0-2-3-3.5-3-7.3a6 6 0 0 1 12 0c0 3.8-3 5.3-3 7.3z"/>
        <path d="M9.8 20.5h4.4M12 16v-4.5M10 9.5l2 2 2-2"/>`,
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h10"/>',
    loki: `
        <path class="fill" d="M5 4.5 8.8 7h6.4L19 4.5v5.2l2 3.8c-1.4 4-4.8 6.5-9 6.5s-7.6-2.5-9-6.5l2-3.8z"/>
        <path d="M9 11.2v.1M15 11.2v.1M10.7 14.3h2.6L12 15.6zM12 15.6v1.4"/>`,
    friend: `
        <circle class="fill" cx="8" cy="8" r="2.7"/>
        <path class="fill" d="M6.7 11.5h2.6c0 3 .8 4.5 2.4 6H4.3c1.6-1.5 2.4-3 2.4-6z"/>
        <circle cx="16.5" cy="6" r="2.5"/>
        <path d="M15.3 9.5h2.4c0 3.5.8 6 2.3 8h-4.5M3 20.5h18"/>`,
    learn: `
        <path class="fill" d="m12 4.5 10 4.7-10 4.7L2 9.2z"/>
        <path d="M6.5 11.8v4.7c3 2.7 8 2.7 11 0v-4.7M22 9.2v6"/>`,
    play: '<path class="fill" d="M7.5 4.5 19 12 7.5 19.5z"/>',
    stop: '<rect class="fill" x="6" y="6" width="12" height="12" rx="1.5"/>',
    look: `
        <rect x="3.5" y="3.5" width="17" height="17" rx="2"/>
        <path class="fill" d="M3.5 12H12V3.5M12 20.5V12h8.5"/>`,
    sound: `
        <path class="fill" d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/>
        <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18.3 6.5a8 8 0 0 1 0 11"/>`,
    about: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.6v.1"/>',
    thoughts: `
        <path class="fill" d="M5.5 4.5h13a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2H12l-4.5 4v-4h-2a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z"/>
        <path d="M8 10.3v.1M12 10.3v.1M16 10.3v.1"/>`,
    log: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5v.1M4.5 12v.1M4.5 17.5v.1"/>',
    copy: `
        <rect class="fill" x="8.5" y="8.5" width="11.5" height="11.5" rx="2"/>
        <path d="M15.5 5.5v-.3a1.7 1.7 0 0 0-1.7-1.7H5.2a1.7 1.7 0 0 0-1.7 1.7v8.6a1.7 1.7 0 0 0 1.7 1.7h.3"/>`,
    download: '<path d="M12 3.5v11M7.5 10.5l4.5 4.5 4.5-4.5M4 20h16"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    check: '<path d="m4.5 12.5 5 5 10-11"/>',
    search: '<circle class="fill" cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>',
    lessons: `
        <path class="fill" d="M12 6.5C9.5 4.8 6.5 4.5 3.5 5v13.5c3-.5 6-.2 8.5 1.5z"/>
        <path d="M12 6.5c2.5-1.7 5.5-2 8.5-1.5v13.5c-3-.5-6-.2-8.5 1.5"/>`,
    restart: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3L19.5 9M19.5 4v5h-5"/>',
    next: '<path d="M4 12h15M13 6l6 6-6 6"/>',
    skip: '<path class="fill" d="M5 5.5 14.5 12 5 18.5z"/><path d="M18.5 5.5v13"/>',
    finish: '<path d="M5.5 21V4"/><path class="fill" d="M5.5 4.5h13l-3 4 3 4h-13z"/>',
    drink: `
        <path class="fill" d="M5 8h14l-7 7.5z"/>
        <path d="M12 15.5v5M8.5 20.5h7M13.5 8l3-4.5"/>`,
    swap: '<path d="M4 8.5h15M15.5 5 19 8.5 15.5 12M20 15.5H5M8.5 12 5 15.5 8.5 19"/>',
    target: `
        <circle class="fill" cx="12" cy="12" r="6.5"/>
        <path d="M12 2.5v5M12 16.5v5M2.5 12h5M16.5 12h5"/>`
};

function iconHTML(name) {
    return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
}

function renderIcons() {
    document.querySelectorAll('[data-icon]').forEach(element => {
        element.innerHTML = iconHTML(element.dataset.icon);
    });
}

if (typeof module !== 'undefined') module.exports = { ICONS };
