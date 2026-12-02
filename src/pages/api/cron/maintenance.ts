import { createHash, timingSafeEqual } from 'node:crypto';
import type { APIRoute } from 'astro';
import { config } from '../../../server/env.ts';
import { json, requestHost } from '../../../server/http.ts';
import { processDue } from '../../../server/outbox.ts';
import { purgeExpired } from '../../../server/retention.ts';

export const prerender = false;

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Scheduled job: retries due emails and applies the retention rules. */
export const GET: APIRoute = async ({ request }) => {
	if (!config.cronSecret) return json(503, { ok: false, error: 'CRON_SECRET is not set.' });
	const given = request.headers.get('authorization') ?? '';
	if (!timingSafeEqual(digest(given), digest(`Bearer ${config.cronSecret}`))) return json(401, { ok: false });

	try {
		const retried = await processDue(config.siteUrl || `https://${requestHost(request)}`, 20, 40_000);
		await purgeExpired();
		return json(200, { ok: true, retried });
	} catch (error) {
		console.error('Maintenance failed.', { reason: (error as Error).name });
		return json(500, { ok: false });
	}
};
