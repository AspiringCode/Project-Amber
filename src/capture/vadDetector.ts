export interface VadBurst {
    startMs: number;
    endMs: number;
}

export interface VadDetector {
    feed(timestampMs: number, db: number, onBurst: (burst: VadBurst) => void): void;
    reset(): void;
}

const SPEECH_THRESHOLD_DB = -45;
const MIN_BURST_DURATION_MS = 3000;
const MIN_QUIET_FRAME_MS = 1000;
const SAMPLE_WINDOW_MS = 5000;

interface Sample {
    t: number;
    db: number;
}

export function createVadDetector(): VadDetector {
    let samples: Sample[] = [];
    let burstStart: number | null = null;

    function feed(t: number, db: number, onBurst: (burst: VadBurst) => void): void {
        samples.push({ t, db });
        const cutoff = t - SAMPLE_WINDOW_MS;
        while (samples.length > 0 && samples[0]!.t < cutoff) samples.shift();

        const isLoud = db > SPEECH_THRESHOLD_DB;

        if (isLoud) {
            if (burstStart === null) {
                const since = t - MIN_QUIET_FRAME_MS;
                const recent = samples.filter(sample => sample.t >= since && sample.t < t);
                const allQuiet = recent.length >= 3 && recent.every(sample => sample.db <= SPEECH_THRESHOLD_DB);
                if (allQuiet) burstStart = t;
            }
            return;
        }

        if (burstStart === null) return;

        const since = t - MIN_QUIET_FRAME_MS;
        const recent = samples.filter(sample => sample.t >= since);
        const allQuiet = recent.length >= 3 && recent.every(sample => sample.db <= SPEECH_THRESHOLD_DB);
        if (!allQuiet) return;

        const burstEnd = since;
        const duration = burstEnd - burstStart;
        if (duration >= MIN_BURST_DURATION_MS) {
            onBurst({ startMs: burstStart, endMs: burstEnd });
        }
        burstStart = null;
    }

    function reset(): void {
        samples = [];
        burstStart = null;
    }

    return { feed, reset };
}
