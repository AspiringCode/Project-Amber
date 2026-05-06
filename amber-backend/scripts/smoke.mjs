const baseUrl = (process.env.AMBER_BACKEND_URL ?? 'http://127.0.0.1:8787').replace(/\/+$/, '');
const token = process.env.AMBER_BACKEND_TOKEN ?? '';
const runSummarize = process.env.AMBER_SMOKE_SUMMARIZE === '1';

async function readJson(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function call(path, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth !== false) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const body = await readJson(res);

  if (!res.ok) {
    const detail = typeof body === 'string' ? body : JSON.stringify(body);
    throw new Error(`${options.method ?? 'GET'} ${path} failed with ${res.status}: ${detail}`);
  }

  return body;
}

function requireToken() {
  if (!token) {
    throw new Error('Set AMBER_BACKEND_TOKEN before running authenticated smoke checks.');
  }
}

async function main() {
  console.log(`Smoke testing ${baseUrl}`);

  const health = await call('/v1/health', { auth: false });
  console.log(`health ok: ${health.version}`);

  requireToken();
  const config = await call('/v1/config');
  console.log(`config ok: model=${config.models.summary}, ai=${config.features.aiSummariesEnabled}`);

  const clientSessionId = `smoke-${Date.now()}`;
  const session = await call('/v1/sessions', {
    method: 'POST',
    body: {
      clientSessionId,
      projectId: 'smoke-project',
      title: 'Smoke Test Session',
      templateId: 'smoke-template',
      templateFields: [
        { id: 'objective', label: 'Objective', type: 'text' },
        { id: 'observations', label: 'Observations', type: 'multiline' },
        { id: 'next', label: 'Next Steps', type: 'multiline' }
      ],
      startedAt: Date.now()
    }
  });
  console.log(`session ok: ${session.serverSessionId}`);

  if (!runSummarize) {
    console.log('summary skipped: set AMBER_SMOKE_SUMMARIZE=1 to call Anthropic');
    return;
  }

  const summarizeBody = {
    entries: [
      {
        id: 'note-1',
        type: 'note',
        timestamp: Date.now(),
        label: 'Observation',
        text: 'The chassis flexed under load, so we added a temporary cross-brace.'
      },
      {
        id: 'audio-1',
        type: 'audio',
        timestamp: Date.now() + 1000,
        label: 'Voice Note',
        transcript: 'The brace reduced wobble, but the front plate still needs a second mounting point.'
      }
    ],
    templateId: 'smoke-template',
    templateFields: [
      { id: 'objective', label: 'Objective', type: 'text' },
      { id: 'observations', label: 'Observations', type: 'multiline' },
      { id: 'next', label: 'Next Steps', type: 'multiline' }
    ],
    idempotencyKey: `smoke-${clientSessionId}-v1`,
  };

  const summary = await call(`/v1/sessions/${session.serverSessionId}/summarize`, {
    method: 'POST',
    body: summarizeBody,
  });
  console.log(`summary ok: status=${summary.status}, sections=${summary.sections.length}, input=${summary.tokenUsage.input}, output=${summary.tokenUsage.output}`);

  console.log('--- idempotency cache hit ---');
  const repeat = await call(`/v1/sessions/${session.serverSessionId}/summarize`, {
    method: 'POST',
    body: summarizeBody,
  });
  if (repeat.cached !== true) {
    throw new Error('second call with same idempotencyKey should have cached: true');
  }
  if (repeat.tokenUsage.input !== summary.tokenUsage.input) {
    throw new Error('cached call must reuse stored token counts');
  }
  console.log('  ok: cached === true on repeat');

  console.log('--- error row persistence ---');
  const forceFailBody = { ...summarizeBody, idempotencyKey: `smoke-${clientSessionId}-fail` };
  const forceFailRes = await fetch(`${baseUrl}/v1/sessions/${session.serverSessionId}/summarize`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      'X-Amber-Force-Fail': '1',
    },
    body: JSON.stringify(forceFailBody),
  });
  if (forceFailRes.status !== 502 && forceFailRes.status !== 500 && forceFailRes.status !== 429) {
    throw new Error(`expected 5xx/429 on forced fail, got ${forceFailRes.status}`);
  }
  const fetchedSummary = await call(`/v1/sessions/${session.serverSessionId}/summary`);
  if (fetchedSummary.status !== 'error') {
    throw new Error(`expected status=error after forced fail, got ${fetchedSummary.status}`);
  }
  if (!fetchedSummary.errorMessage) {
    throw new Error('expected errorMessage to be present after forced fail');
  }
  console.log('  ok: forced failure persisted as status=error with errorMessage');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
