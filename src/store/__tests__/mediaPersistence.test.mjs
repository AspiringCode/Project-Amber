import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPersistentMediaUri, getUriExtension } from '../mediaPersistence.helpers.mjs';

test('getUriExtension: preserves extension and strips query/hash fragments', () => {
    assert.equal(getUriExtension('file:///tmp/capture.MOV?cache=1#frag', '.mp4'), '.mov');
});

test('getUriExtension: falls back when URI has no usable extension', () => {
    assert.equal(getUriExtension('file:///tmp/capture', '.jpg'), '.jpg');
});

test('buildPersistentMediaUri: stores files under document media directory', () => {
    const result = buildPersistentMediaUri(
        'file:///app/documents/',
        'video',
        'file:///tmp/capture.MOV?cache=1',
        '.mp4',
        12345,
        'abc123',
    );

    assert.equal(result, 'file:///app/documents/media/video-12345-abc123.mov');
});
