import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSavedExportSubtitle } from '../exportHistory.helpers.mjs';

test('formatSavedExportSubtitle: includes format and content counts', () => {
    const subtitle = formatSavedExportSubtitle({
        formatName: 'Research Progress',
        sessionCount: 2,
        entryCount: 9,
        createdAt: new Date('2026-06-02T12:00:00Z').getTime(),
    });

    assert.match(subtitle, /^Research Progress • 2 sessions • 9 entries • /);
});

test('formatSavedExportSubtitle: handles singular counts', () => {
    const subtitle = formatSavedExportSubtitle({
        formatName: 'Raw Export',
        sessionCount: 1,
        entryCount: 1,
        createdAt: new Date('2026-06-02T12:00:00Z').getTime(),
    });

    assert.match(subtitle, /^Raw Export • 1 session • 1 entry • /);
});
