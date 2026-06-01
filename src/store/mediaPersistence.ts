import * as FileSystem from 'expo-file-system/legacy';

const extensionPattern = /\.([a-z0-9]{1,8})$/i;

export function getUriExtension(uri: string, fallbackExtension: string): string {
    const cleanPath = uri.split(/[?#]/)[0] ?? '';
    const fileName = cleanPath.split('/').pop() ?? '';
    const match = fileName.match(extensionPattern);
    if (!match) return fallbackExtension;
    return `.${match[1].toLowerCase()}`;
}

export function buildPersistentMediaUri(
    documentDirectory: string,
    prefix: string,
    sourceUri: string,
    fallbackExtension: string,
    now = Date.now(),
    randomPart = Math.random().toString(36).slice(2, 10),
): string {
    const safePrefix = prefix.replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'media';
    const extension = getUriExtension(sourceUri, fallbackExtension);
    return `${documentDirectory.replace(/\/?$/, '/')}media/${safePrefix}-${now}-${randomPart}${extension}`;
}

export async function persistCapturedMediaFile(
    sourceUri: string,
    prefix: string,
    fallbackExtension: string,
): Promise<string> {
    if (!sourceUri || !FileSystem.documentDirectory) return sourceUri;

    const mediaDirectory = `${FileSystem.documentDirectory.replace(/\/?$/, '/')}media/`;
    if (sourceUri.startsWith(mediaDirectory)) return sourceUri;

    try {
        await FileSystem.makeDirectoryAsync(mediaDirectory, { intermediates: true });
        const destinationUri = buildPersistentMediaUri(FileSystem.documentDirectory, prefix, sourceUri, fallbackExtension);
        await FileSystem.copyAsync({ from: sourceUri, to: destinationUri });
        return destinationUri;
    } catch (error) {
        console.warn('Could not persist captured media file; using original URI.', error);
        return sourceUri;
    }
}
