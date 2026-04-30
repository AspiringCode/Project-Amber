import { Hono } from 'hono';

import { jsonError } from '../auth';
import { isStartSessionReq, upsertSession } from '../db';
import type { AppVars, Env, StartSessionRes } from '../types';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

router.post('/sessions', async (c) => {
    const owner = c.get('owner');
    let body: unknown;
    try { body = await c.req.json(); } catch { return jsonError(c, 400, 'BAD_JSON', 'Invalid JSON body.'); }
    if (!isStartSessionReq(body)) {
        return jsonError(c, 400, 'BAD_PAYLOAD', 'Missing required session fields.');
    }
    const row = await upsertSession(c.env, owner, body);
    const res: StartSessionRes = { serverSessionId: row.id };
    return c.json(res);
});

export default router;
