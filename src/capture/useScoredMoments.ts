import { useEffect, useState } from 'react';

import { getLiveCandidateMoments, subscribeToScoreUpdates } from '../api/momentScoringQueue';
import { getSessionById } from '../store/storage';
import type { CandidateMoment } from '../types';

export function useScoredMoments(sessionId: string): CandidateMoment[] {
    const [moments, setMoments] = useState<CandidateMoment[]>([]);

    useEffect(() => {
        let cancelled = false;

        async function refresh() {
            const session = await getSessionById(sessionId);
            if (cancelled) return;
            const all = session?.candidateMoments ?? getLiveCandidateMoments(sessionId);
            setMoments(all.filter(moment => typeof moment.score === 'number'));
        }

        void refresh();

        const unsubscribe = subscribeToScoreUpdates(updatedId => {
            if (updatedId === sessionId) void refresh();
        });

        return () => {
            cancelled = true;
            unsubscribe();
        };
    }, [sessionId]);

    return moments;
}
