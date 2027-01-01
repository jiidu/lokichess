// Every icon that the interface asks for must exist in icons.js.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { ICONS } = require('../icons.js');

const readSource = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
const findAll = (source, pattern) => [...source.matchAll(pattern)].map(match => match[1]);

function assertIconsExist(names) {
    assert.ok(names.length > 0);
    for (const name of names) assert.ok(ICONS[name], `missing icon: ${name}`);
}

test('the icons used in the markup exist', () => {
    assertIconsExist(findAll(readSource('index.html'), /data-icon="([^"]+)"/g));
});

test('the icons of the coach buttons exist', () => {
    const iconFields = findAll(readSource('learn-mode.js'), /icon: ([^\n]*?)(?:, label|,\n)/g);
    assertIconsExist(iconFields.flatMap(field => findAll(field, /'([^']+)'/g)));
});
