import { Hono } from 'hono';

import type { AppVars, Env, HealthRes } from '../types';

const router = new Hono<{ Bindings: Env; Variables: AppVars }>();

router.get('/health', (c) => {
    const body: HealthRes = { ok: true, version: c.env.AMBER_VERSION };
    return c.json(body);
});

export default router;
