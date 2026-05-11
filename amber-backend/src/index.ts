import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { bearerAuth, jsonError } from './auth';
import healthRouter from './routes/health';
import configRouter from './routes/config';
import draftSummaryRouter from './routes/draft-summary';
import momentsRouter from './routes/moments';
import rankFramesRouter from './routes/rank-frames';
import sessionsRouter from './routes/sessions';
import summariesRouter from './routes/summaries';
import transcribeRouter from './routes/transcribe';
import type { AppVars, Env } from './types';

const app = new Hono<{ Bindings: Env; Variables: AppVars }>();

// CORS — open in dev. Tighten before public release if/when that happens.
app.use('*', cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Authorization', 'Content-Type'],
    maxAge: 86400,
}));

// Public: /v1/health (no auth)
app.route('/v1', healthRouter);

// Authed: everything else under /v1
app.use('/v1/*', async (c, next) => {
    if (c.req.path === '/v1/health') return next();
    return bearerAuth(c, next);
});
app.route('/v1', configRouter);
app.route('/v1', sessionsRouter);
app.route('/v1', momentsRouter);
app.route('/v1', draftSummaryRouter);
app.route('/v1', transcribeRouter);
app.route('/v1', rankFramesRouter);
app.route('/v1', summariesRouter);

app.notFound((c) => jsonError(c, 400, 'NOT_FOUND', `No route for ${c.req.method} ${c.req.path}`));
app.onError((err, c) => {
    // Bubble ApiError-style envelopes through unchanged; otherwise wrap.
    console.error('Unhandled error:', err);
    return jsonError(c, 500, 'INTERNAL', err instanceof Error ? err.message : 'Unknown error', true);
});

export default app;
