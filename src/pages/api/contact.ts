import { randomUUID } from 'node:crypto';
import type { APIRoute } from 'astro';
import { validateContact } from '../../lib/contact.ts';
import { resolveTouch } from '../../lib/attribution.ts';
import { isUuid } from '../../lib/events.ts';
import { config } from '../../server/env.ts';
import { isDatabaseConfigured } from '../../server/db.ts';
import { anonymousKey, rateLimit } from '../../server/rate-limit.ts';
import { clientAddress, deviceCategory, isForeignOrigin, json, readJsonObject, requestHost } from '../../server/http.ts';
import { contentHash, createEnquiry, findDuplicate, type Attribution } from '../../server/enquiries.ts';
import { deliverEnquiry, deliveryStatus, processDue } from '../../server/outbox.ts';
import { recordConversion } from '../../server/analytics.ts';
import { ownerEmail, shortReference, visitorEmail } from '../../server/email/templates.ts';
import { isMailConfigured, sendEmail } from '../../server/mailer.ts';

export const prerender = false;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const reject = (status: number, error: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) =>
	json(status, { ok: false, error, ...extra }, headers);

export const POST: APIRoute = async (context) => {
	const { request } = context;

	if (isForeignOrigin(request)) return reject(403, 'Request not allowed.');
	// Requiring JSON also stops plain cross-site HTML forms.
	const body = await readJsonObject(request, 12_000);
	if ('error' in body) return reject(body.status, body.error);
	const fields = body.data;

	// Honeypot: people never see this field. Pretend success so bots learn nothing.
	if (fields.website !== undefined && fields.website !== '') return json(200, { ok: true });

	const checked = validateContact(fields);
	if (!checked.ok) return reject(400, checked.error, { field: checked.field });
	const input = checked.value;
	const key = isUuid(fields.submissionId) ? fields.submissionId : randomUUID();
	const siteUrl = config.siteUrl || new URL(`https://${requestHost(request)}`).origin;

	// Attribution is optional context sent only with the visitor's analytics consent.
	const sent = (typeof fields.analytics === 'object' && fields.analytics !== null ? fields.analytics : {}) as Record<string, unknown>;
	const last = resolveTouch(sent.last, requestHost(request));
	const attribution: Attribution | null = last ? { first: resolveTouch(sent.first, requestHost(request)) ?? last, last } : null;
	const sessionId = attribution && isUuid(sent.sessionId) ? sent.sessionId : '';
	const device = attribution ? deviceCategory(request.headers.get('user-agent') ?? '') : '';

	const visitor = anonymousKey('ip', clientAddress(context));
	const limited = async (): Promise<Response | null> => {
		const wait =
			(await rateLimit(`contact:${visitor}`, 5, 10 * MINUTE)) || (await rateLimit('contact:all', 60, DAY));
		return wait ? reject(429, 'Too many messages. Please try again later.', {}, { 'Retry-After': String(wait) }) : null;
	};
	const accepted = (id: string, confirmation: string, duplicate = false) =>
		json(200, { ok: true, reference: shortReference(id), confirmation, duplicate });

	let stored: { id: string; created: boolean };
	try {
		// A repeat of an accepted submission returns the same result and sends nothing new.
		const earlier = await findDuplicate(key, contentHash(input));
		if (earlier?.conflict) return reject(409, 'This form was already used. Please reload and try again.');
		if (earlier) {
			await deliverEnquiry(earlier.id, siteUrl).catch(() => {});
			return accepted(earlier.id, await deliveryStatus(earlier.id, 'visitor').catch(() => ''), true);
		}

		const blocked = await limited();
		if (blocked) return blocked;
		// Limits confirmation emails per address, so the form cannot flood someone's inbox.
		const acknowledge = !(await rateLimit(anonymousKey('ack', input.email), 3, DAY));
		stored = await createEnquiry(input, { key, sessionId, attribution, device, acknowledge });
	} catch (error) {
		console.error('Enquiry could not be stored.', { reason: (error as Error).name });
		return sendWithoutDatabase();
	}

	// The enquiry is safe from here on: email and analytics problems cannot lose it.
	// Work is awaited because serverless instances may stop once the response is sent.
	await deliverEnquiry(stored.id, siteUrl).catch((error) => console.error('Delivery step failed.', { reason: (error as Error).name }));
	if (sessionId) await recordConversion(sessionId, stored.id).catch(() => {});
	// Use a little spare time to retry anything older that is due.
	await processDue(siteUrl, 2, 5_000).catch(() => {});

	return accepted(stored.id, await deliveryStatus(stored.id, 'visitor').catch(() => ''), !stored.created);

	/** If storage is unavailable, still try to reach the owner so the message is not lost. */
	async function sendWithoutDatabase() {
		const failure = () => reject(isMailConfigured() ? 502 : 503, 'Your message could not be sent.');
		if (!isMailConfigured()) return failure();
		const blocked = await limited();
		if (blocked) return blocked;
		const enquiry = { ...input, id: key, createdAt: Date.now() };
		try {
			const email = ownerEmail(enquiry, { attribution, device }, { siteUrl, hasDashboard: false });
			await sendEmail(config.contactEmail!, input.email, email, `fallback-${key}`);
		} catch (error) {
			const { code, responseCode } = error as { code?: string; responseCode?: number };
			console.error('Fallback delivery failed.', { code, responseCode, database: isDatabaseConfigured() });
			return failure();
		}
		// The visitor still gets their confirmation. Its failure never fails the request: the owner already has the message.
		const acknowledge = !(await rateLimit(anonymousKey('ack', input.email), 3, DAY).catch(() => false));
		if (acknowledge) {
			try {
				const thanks = visitorEmail(enquiry, { siteUrl, contactEmail: config.contactEmail! });
				await sendEmail(input.email, config.contactEmail!, thanks, `fallback-ack-${key}`);
			} catch (error) {
				const { code, responseCode } = error as { code?: string; responseCode?: number };
				console.error('Fallback confirmation failed.', { code, responseCode });
			}
		}
		return accepted(key, 'unavailable');
	}
};

export const ALL: APIRoute = () => reject(405, 'Method not allowed.', {}, { Allow: 'POST' });
