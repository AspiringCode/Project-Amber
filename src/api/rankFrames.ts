import { request } from './client';
import type { FrameRankingInput, RankFramesRes } from './types';

export async function rankFrames(
    sessionId: string,
    frames: FrameRankingInput[],
    idempotencyKey: string,
): Promise<RankFramesRes> {
    return request<RankFramesRes>('/v1/rank-frames', {
        method: 'POST',
        body: { sessionId, idempotencyKey, frames },
        retries: 0,
        timeoutMs: 45000,
    });
}
