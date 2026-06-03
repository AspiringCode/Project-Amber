import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSessionTitle } from '../sessionTitle.helpers.mjs';

test('normalizeSessionTitle: trims a valid session title', () => {
    assert.equal(normalizeSessionTitle('  Pitch practice session  '), 'Pitch practice session');
});

test('normalizeSessionTitle: rejects blank session titles', () => {
    assert.equal(normalizeSessionTitle('   \n\t  '), null);
});
