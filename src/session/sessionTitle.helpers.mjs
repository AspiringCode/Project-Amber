export function normalizeSessionTitle(value) {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}
