import { Platform, Share } from 'react-native';

import type { SavedExport } from '../types';

export async function shareSavedExport(exportRecord: Pick<SavedExport, 'fileUri' | 'fileName' | 'projectName' | 'formatName'>): Promise<void> {
    const title = exportRecord.fileName;
    const message = `${exportRecord.projectName} - ${exportRecord.formatName}\n${exportRecord.fileUri}`;

    await Share.share({
        title,
        message,
        ...Platform.select({
            ios: { url: exportRecord.fileUri },
            default: {},
        }),
    });
}
