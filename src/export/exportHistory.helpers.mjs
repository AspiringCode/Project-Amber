function pluralize(count, singular, plural = `${singular}s`) {
    return `${count} ${count === 1 ? singular : plural}`;
}

export function formatSavedExportSubtitle(exportRecord) {
    return [
        exportRecord.formatName,
        pluralize(exportRecord.sessionCount, 'session'),
        pluralize(exportRecord.entryCount, 'entry', 'entries'),
        new Date(exportRecord.createdAt).toLocaleString(),
    ].join(' • ');
}
