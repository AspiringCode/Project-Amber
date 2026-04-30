import { request } from './client';
import type { BackendConfig, HealthRes } from './types';

export async function pingHealth(): Promise<HealthRes> {
    return request<HealthRes>('/v1/health', { requireAuth: false, retries: 0, timeoutMs: 8000 });
}

export async function fetchBackendConfig(): Promise<BackendConfig> {
    return request<BackendConfig>('/v1/config', { retries: 0, timeoutMs: 8000 });
}
