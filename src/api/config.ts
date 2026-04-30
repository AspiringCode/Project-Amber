import Constants from 'expo-constants';

import { getBackendToken } from '../store/storage';

// EXPO_PUBLIC_AMBER_BACKEND_URL is read at build time and bundled. For dev,
// set it via app.json `extra` or via the EAS env. It MUST be reachable from
// the device — for local dev that means the LAN IP, not localhost.
const FROM_ENV = process.env.EXPO_PUBLIC_AMBER_BACKEND_URL;
const FROM_EXTRA =
    (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.AMBER_BACKEND_URL;

export function getBackendUrl(): string {
    const url = (FROM_ENV ?? (typeof FROM_EXTRA === 'string' ? FROM_EXTRA : '')) || '';
    return url.replace(/\/+$/, '');
}

export interface ResolvedAuth {
    url: string;
    token: string | null;
}

export async function resolveAuth(): Promise<ResolvedAuth> {
    const url = getBackendUrl();
    const token = await getBackendToken();
    return { url, token };
}

export class BackendNotConfiguredError extends Error {
    constructor(message = 'Backend URL or token is not configured.') {
        super(message);
        this.name = 'BackendNotConfiguredError';
    }
}
