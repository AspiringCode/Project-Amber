const FORMAT_HEADINGS = {
    'research-progress': ['Research Questions / Hypothesis', 'Observations', 'Results and Next Steps'],
    'competition-log': ['Highlights', 'Objective', 'Changes Made', 'Results'],
    'engineering-journal': ['Design Notes', 'Implementation Progress', 'Decisions and Issues'],
    'field-report': ['Field Observations', 'Evidence', 'Follow-up'],
    'sprint-log': ['Goals', 'Progress', 'Blockers / Next Actions'],
    'raw-export': ['Raw Timeline'],
};

const TEMPLATE_EQUIVALENTS = {
    'research-progress': new Set(['research-progress', 't-2']),
    'competition-log': new Set(['competition-log', 't-1']),
};

function line(value = '') {
    return String(value).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

function bullet(value) {
    const clean = line(value);
    return clean ? `- ${clean}` : '';
}

function formatDateTime(timestamp) {
    return new Date(timestamp).toLocaleString();
}

function formatDuration(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return '';
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
}

function safeLinkLabel(value, fallback) {
    return line(value || fallback).replace(/[[\]]/g, '');
}

function summaryMatchesTemplate(summary, templateId) {
    if (!summary || summary.status !== 'final') return false;
    if (!summary.templateId) return true;
    if (summary.templateId === templateId) return true;
    return TEMPLATE_EQUIVALENTS[templateId]?.has(summary.templateId) ?? false;
}

function getMatchingSummary(session, templateId) {
    return summaryMatchesTemplate(session.aiSummary, templateId) ? session.aiSummary : null;
}

function appendSummary(lines, summary) {
    if (!summary) return;

    if (summary.highlights?.length) {
        lines.push('### Highlights');
        for (const highlight of summary.highlights) {
            lines.push(`#### ${line(highlight.title) || 'Highlight'}`);
            for (const item of highlight.lines ?? []) {
                const rendered = bullet(item);
                if (rendered) lines.push(rendered);
            }
            lines.push('');
        }
    }

    lines.push('### AI Summary');
    for (const section of summary.sections ?? []) {
        lines.push(`#### ${line(section.title) || 'Summary'}`);
        for (const item of section.lines ?? []) {
            const rendered = bullet(item);
            if (rendered) lines.push(rendered);
        }
        lines.push('');
    }
}

function entryEvidenceText(entry) {
    if (entry.type === 'note') return `Note: ${entry.text}`;
    if (entry.type === 'audio') {
        const transcript = entry.transcript || 'No transcript saved.';
        return `Audio transcript: ${transcript}`;
    }

    const kind = entry.type === 'photo' ? 'Photo' : 'Video';
    const parts = [`${kind}: ${entry.label || 'Untitled media'}`];
    if (entry.aiCaption) parts.push(`Caption: ${entry.aiCaption}`);
    if (entry.aiFrameCaptions?.length) {
        const frameText = entry.aiFrameCaptions
            .map(frame => `${formatDuration(frame.timestampMs)} ${frame.caption}`.trim())
            .join('; ');
        parts.push(`Frame notes: ${frameText}`);
    }
    return parts.join(' - ');
}

function appendEvidenceTimeline(lines, entries) {
    lines.push('### Evidence Timeline');
    if (!entries.length) {
        lines.push('- No entries saved in this session.');
        lines.push('');
        return;
    }

    for (const entry of entries) {
        lines.push(`- [${formatDateTime(entry.timestamp)}] ${entryEvidenceText(entry)}`);
    }
    lines.push('');
}

function appendFormatSections(lines, templateId, entries, summary) {
    if (summary) return;

    const headings = FORMAT_HEADINGS[templateId] ?? FORMAT_HEADINGS['raw-export'];
    if (templateId === 'raw-export') {
        lines.push('### Raw Timeline');
        for (const entry of entries) {
            lines.push(`- [${formatDateTime(entry.timestamp)}] ${entryEvidenceText(entry)}`);
        }
        lines.push('');
        return;
    }

    lines.push('### Format Notes');
    for (const heading of headings) {
        lines.push(`#### ${heading}`);
        const sourceEntries = entries.slice(0, 6);
        if (!sourceEntries.length) {
            lines.push('- No saved evidence for this section.');
        } else {
            for (const entry of sourceEntries) {
                lines.push(`- ${entryEvidenceText(entry)}`);
            }
        }
        lines.push('');
    }
}

function appendSession(lines, templateId, group) {
    const { session, entries } = group;
    const orderedEntries = [...entries].sort((a, b) => a.timestamp - b.timestamp);
    const summary = getMatchingSummary(session, templateId);
    const summaryCanReplaceFormatSections = templateId !== 'raw-export' && !!summary;

    lines.push(`## ${line(session.title) || 'Untitled Session'}`);
    lines.push(`- Created: ${formatDateTime(session.createdAt)}`);
    lines.push(`- Entries: ${orderedEntries.length}`);
    if (session.ignored) lines.push('- Marked ignored in analysis.');
    lines.push('');

    appendSummary(lines, summary);
    appendFormatSections(lines, templateId, orderedEntries, summaryCanReplaceFormatSections);
    appendEvidenceTimeline(lines, orderedEntries);
}

function appendMediaAppendix(lines, sessionGroups) {
    const mediaRows = [];

    for (const { session, entries } of sessionGroups) {
        for (const entry of entries) {
            if (entry.type === 'photo' || entry.type === 'video' || entry.type === 'audio') {
                mediaRows.push({ session, entry });
            }
        }
        for (const segment of session.ambientRecording?.segments ?? []) {
            mediaRows.push({ session, entry: { type: 'ambient', id: segment.id, timestamp: segment.startedAt, uri: segment.uri, durationMs: segment.durationMs } });
        }
    }

    if (!mediaRows.length) return;

    lines.push('## Media Appendix');
    for (const { session, entry } of mediaRows) {
        const sessionTitle = line(session.title) || 'Untitled Session';
        if (entry.type === 'photo') {
            const label = safeLinkLabel(entry.label || entry.aiCaption, 'Photo');
            lines.push(`### ${sessionTitle} - Photo`);
            lines.push(`![${label}](${entry.uri})`);
            if (entry.aiCaption) lines.push(bullet(`Caption: ${entry.aiCaption}`));
        } else if (entry.type === 'video') {
            const label = safeLinkLabel(entry.label, 'Video');
            lines.push(`### ${sessionTitle} - Video`);
            lines.push(`- Video: [${label}](${entry.uri})`);
            if (entry.aiCaption) lines.push(bullet(`Caption: ${entry.aiCaption}`));
            for (const frame of entry.aiFrameCaptions ?? []) {
                lines.push(bullet(`${formatDuration(frame.timestampMs)}: ${frame.caption}`));
            }
        } else if (entry.type === 'audio') {
            lines.push(`### ${sessionTitle} - Audio`);
            if (entry.uri) lines.push(`- Audio: [Audio recording](${entry.uri})`);
            if (entry.transcript) lines.push(bullet(`Transcript: ${entry.transcript}`));
        } else {
            lines.push(`### ${sessionTitle} - Ambient Audio`);
            lines.push(`- Audio segment: [${entry.id}](${entry.uri})`);
            const duration = formatDuration(entry.durationMs);
            if (duration) lines.push(bullet(`Duration: ${duration}`));
        }
        lines.push('');
    }
}

export function buildProjectExportMarkdown({ project, template, sessionGroups, now = Date.now() }) {
    const orderedGroups = [...sessionGroups].sort((a, b) => a.session.createdAt - b.session.createdAt);
    const lines = [
        `# ${line(project.name) || 'Project Export'}`,
        `Export Date: ${formatDateTime(now)}`,
        `Format: ${template.name}`,
        `Sessions: ${orderedGroups.length}`,
    ];

    if (project.description) lines.push(`Description: ${line(project.description)}`);
    if (project.tags?.length) lines.push(`Tags: ${project.tags.join(', ')}`);
    lines.push('');

    for (const group of orderedGroups) {
        appendSession(lines, template.id, group);
    }

    appendMediaAppendix(lines, orderedGroups);
    return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export function buildProjectExportFileName(projectName, templateId, now = Date.now()) {
    const safeProject = line(projectName)
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'project-export';
    const safeTemplate = line(templateId)
        .replace(/[^a-z0-9-_]+/gi, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '') || 'format';
    return `${safeProject}-${safeTemplate}-${now}.md`;
}
