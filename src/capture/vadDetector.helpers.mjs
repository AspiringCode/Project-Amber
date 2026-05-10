const SPEECH_THRESHOLD_DB = -45;
const MIN_BURST_DURATION_MS = 3000;
const MIN_QUIET_FRAME_MS = 1000;
const SAMPLE_WINDOW_MS = 5000;

export function createVadDetector() {
    let samples = [];
    let burstStart = null;

    function feed(t, db, onBurst) {
        samples.push({ t, db });
        const cutoff = t - SAMPLE_WINDOW_MS;
        while (samples.length && samples[0].t < cutoff) samples.shift();

        const isLoud = db > SPEECH_THRESHOLD_DB;

        if (isLoud) {
            if (burstStart === null) {
                const since = t - MIN_QUIET_FRAME_MS;
                const recent = samples.filter(s => s.t >= since && s.t < t);
                const allQuiet = recent.length >= 3 && recent.every(s => s.db <= SPEECH_THRESHOLD_DB);
                if (allQuiet) burstStart = t;
            }
            return;
        }

        if (burstStart === null) return;

        const since = t - MIN_QUIET_FRAME_MS;
        const recent = samples.filter(s => s.t >= since);
        const allQuiet = recent.length >= 3 && recent.every(s => s.db <= SPEECH_THRESHOLD_DB);
        if (!allQuiet) return;

        const burstEnd = since;
        const duration = burstEnd - burstStart;
        if (duration >= MIN_BURST_DURATION_MS) {
            onBurst({ startMs: burstStart, endMs: burstEnd });
        }
        burstStart = null;
    }

    function reset() {
        samples = [];
        burstStart = null;
    }

    return { feed, reset };
}
