import type { SavedExport } from '../types';

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
    return `${count} ${count === 1 ? singular : plural}`;
}

export function formatSavedExportSubtitle(exportRecord: Pick<SavedExport, 'formatName' | 'sessionCount' | 'entryCount' | 'createdAt'>): string {
    return [
        exportRecord.formatName,
        pluralize(exportRecord.sessionCount, 'session'),
        pluralize(exportRecord.entryCount, 'entry', 'entries'),
        new Date(exportRecord.createdAt).toLocaleString(),
    ].join(' • ');
}
