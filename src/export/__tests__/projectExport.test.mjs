import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildProjectExportMarkdown, buildProjectExportFileName } from '../projectExport.helpers.mjs';

const project = {
    id: 'p-1',
    name: 'Amber Pitch',
    description: 'Pitch documentation',
    tags: ['amber'],
    createdAt: 1,
};

const baseSession = {
    id: 's-1',
    projectId: 'p-1',
    title: 'Pitch runthrough',
    createdAt: 1000,
};

test('buildProjectExportMarkdown: research progress puts matching AI summary before evidence', () => {
    const markdown = buildProjectExportMarkdown({
        project,
        template: { id: 'research-progress', name: 'Research Progress' },
        sessionGroups: [{
            session: {
                ...baseSession,
                aiSummary: {
                    status: 'final',
                    templateId: 't-2',
                    updatedAt: 2000,
                    sections: [
                        { title: 'Hypothesis', lines: ['Amber reduces documentation friction.'] },
                        { title: 'Observations', lines: ['Students described documentation as delayed and incomplete.'] },
                    ],
                },
            },
            entries: [
                { id: 'n-1', sessionId: 's-1', projectId: 'p-1', type: 'note', timestamp: 1200, text: 'Survey evidence discussed.' },
            ],
        }],
    });

    assert.match(markdown, /# Amber Pitch/);
    assert.match(markdown, /Format: Research Progress/);
    assert.match(markdown, /### AI Summary/);
    assert.match(markdown, /#### Hypothesis/);
    assert.match(markdown, /- Amber reduces documentation friction\./);
    assert.ok(markdown.indexOf('### AI Summary') < markdown.indexOf('### Evidence Timeline'));
});

test('buildProjectExportMarkdown: media appendix embeds photos and links videos/audio', () => {
    const markdown = buildProjectExportMarkdown({
        project,
        template: { id: 'raw-export', name: 'Raw Export' },
        sessionGroups: [{
            session: baseSession,
            entries: [
                {
                    id: 'p-1',
                    sessionId: 's-1',
                    projectId: 'p-1',
                    type: 'photo',
                    timestamp: 1100,
                    label: 'Prototype photo',
                    uri: 'file:///documents/media/photo-1.jpg',
                    aiCaption: 'Prototype wiring is visible.',
                },
                {
                    id: 'v-1',
                    sessionId: 's-1',
                    projectId: 'p-1',
                    type: 'video',
                    timestamp: 1200,
                    label: 'Pitch recording',
                    uri: 'file:///documents/media/video-1.mov',
                    aiFrameCaptions: [{ timestampMs: 5000, caption: 'Slide about customer validation.' }],
                },
                {
                    id: 'a-1',
                    sessionId: 's-1',
                    projectId: 'p-1',
                    type: 'audio',
                    timestamp: 1300,
                    transcript: 'We explained the core differentiator.',
                    uri: 'file:///documents/media/audio-1.m4a',
                },
            ],
        }],
    });

    assert.match(markdown, /!\[Prototype photo\]\(file:\/\/\/documents\/media\/photo-1\.jpg\)/);
    assert.match(markdown, /- Video: \[Pitch recording\]\(file:\/\/\/documents\/media\/video-1\.mov\)/);
    assert.match(markdown, /- Audio: \[Audio recording\]\(file:\/\/\/documents\/media\/audio-1\.m4a\)/);
    assert.match(markdown, /Slide about customer validation\./);
});

test('buildProjectExportFileName: produces a stable markdown filename', () => {
    assert.equal(
        buildProjectExportFileName('Amber Pitch!', 'research-progress', 12345),
        'Amber-Pitch-research-progress-12345.md',
    );
});
