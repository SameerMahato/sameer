import type { APIRoute } from 'astro';
import { cleanHost, cleanPath, resolveTouch } from '../../lib/attribution.ts';
import { CLIENT_EVENTS, isUuid, type ClientEvent } from '../../lib/events.ts';
import { projects } from '../../data/projects.ts';
import { recordEvent } from '../../server/analytics.ts';
import { anonymousKey, rateLimit } from '../../server/rate-limit.ts';
import { clientAddress, deviceCategory, isBot, isForeignOrigin, json, readJsonObject, requestHost } from '../../server/http.ts';
import { isDatabaseConfigured } from '../../server/db.ts';

export const prerender = false;

const PROJECT_IDS = new Set(projects.map((project) => project.slug));
const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

/** Stores one allow-listed event. Free text, emails and form contents are never accepted. */
export const POST: APIRoute = async (context) => {
	const { request } = context;
	if (isForeignOrigin(request)) return json(403, { ok: false });
	const body = await readJsonObject(request, 3_000);
	if ('error' in body) return json(body.status, { ok: false });
	const data = body.data;

	const userAgent = request.headers.get('user-agent') ?? '';
	if (isBot(userAgent) || !isDatabaseConfigured()) return done();

	const { id, name, sessionId, visitorId } = data;
	const host = requestHost(request);
	const last = resolveTouch(data.last, host);
	const path = cleanPath(data.path);
	if (!isUuid(id) || !isUuid(sessionId) || !isUuid(visitorId) || !CLIENT_EVENTS.includes(name as ClientEvent) || !last || !path) {
		return json(400, { ok: false });
	}
	const project = typeof data.project === 'string' && PROJECT_IDS.has(data.project) ? data.project : '';
	// For clicks, only the destination's host or a local path is kept.
	const target = cleanHost(data.target) || cleanPath(data.target);

	try {
		if (await rateLimit(anonymousKey('track', clientAddress(context)), 120, 60_000)) return json(429, { ok: false });
		await recordEvent(
			{ id, name: name as string, sessionId, project, path, target },
			{ visitorId, first: resolveTouch(data.first, host) ?? last, last, device: deviceCategory(userAgent) },
		);
	} catch (error) {
		// Statistics are best-effort and must never disturb the visitor.
		console.error('Event not recorded.', { reason: (error as Error).name });
	}
	return done();
};

export const ALL: APIRoute = () => json(405, { ok: false }, { Allow: 'POST' });
