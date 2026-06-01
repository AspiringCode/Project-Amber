const EXTENSION_PATTERN = /\.([a-z0-9]{1,8})$/i;

export function getUriExtension(uri, fallbackExtension) {
    const cleanPath = uri.split(/[?#]/)[0] ?? '';
    const fileName = cleanPath.split('/').pop() ?? '';
    const match = fileName.match(EXTENSION_PATTERN);
    if (!match) return fallbackExtension;
    return `.${match[1].toLowerCase()}`;
}

export function buildPersistentMediaUri(
    documentDirectory,
    prefix,
    sourceUri,
    fallbackExtension,
    now = Date.now(),
    randomPart = Math.random().toString(36).slice(2, 10),
) {
    const safePrefix = prefix.replace(/[^a-z0-9-_]+/gi, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'media';
    const extension = getUriExtension(sourceUri, fallbackExtension);
    return `${documentDirectory.replace(/\/?$/, '/')}media/${safePrefix}-${now}-${randomPart}${extension}`;
}
