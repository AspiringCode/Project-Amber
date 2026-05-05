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

  const summary = await call(`/v1/sessions/${session.serverSessionId}/summarize`, {
    method: 'POST',
    body: {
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
      ]
    }
  });

  console.log(`summary ok: status=${summary.status}, sections=${summary.sections.length}, input=${summary.tokenUsage.input}, output=${summary.tokenUsage.output}`);
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
