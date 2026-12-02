import { database } from './db.ts';
import { config } from './env.ts';
import { sessionActivity } from './analytics.ts';
import { getEnquiry, type Delivery } from './enquiries.ts';
import { errorCategory, nextStep, type SmtpError } from './delivery-policy.ts';
import { ownerEmail, visitorEmail } from './email/templates.ts';
import { sendEmail } from './mailer.ts';

const LOCK_MS = 60_000;

/** Sends one stored email. Returns false if another request is already handling it. */
export async function processDelivery(deliveryId: string, siteUrl: string, now = Date.now()) {
	const db = await database();
	// Claiming is atomic, so two requests can never send the same delivery together.
	const claim = await db.execute({
		sql: `UPDATE email_deliveries SET locked_until = ?, last_attempt_at = ?, attempts = attempts + 1
			WHERE id = ? AND status IN ('pending', 'retrying') AND (locked_until IS NULL OR locked_until < ?)
			RETURNING enquiry_id, kind, attempts`,
		args: [now + LOCK_MS, now, deliveryId, now],
	});
	const row = claim.rows[0];
	if (!row) return false;

	const finish = (status: string, nextAttemptAt: number, error: string | null, acceptedAt: number | null) =>
		db.execute({
			sql: 'UPDATE email_deliveries SET status = ?, next_attempt_at = ?, error_category = ?, accepted_at = ?, locked_until = NULL WHERE id = ?',
			args: [status, nextAttemptAt, error, acceptedAt, deliveryId],
		});

	try {
		const enquiry = await getEnquiry(String(row.enquiry_id));
		if (!enquiry) throw new Error('Enquiry missing');
		if (row.kind === 'owner') {
			// Analytics is optional extra detail: its failure must not block the notification.
			const activity = enquiry.sessionId ? await sessionActivity(enquiry.sessionId).catch(() => null) : null;
			const email = ownerEmail(
				enquiry,
				{ attribution: enquiry.attribution, device: enquiry.device, pages: activity?.pages, resumeDownloads: activity?.resumeDownloads ?? null },
				{ siteUrl, hasDashboard: Boolean(config.adminPasswordHash) },
			);
			await sendEmail(config.contactEmail!, enquiry.email, email, deliveryId);
		} else {
			const email = visitorEmail(enquiry, { siteUrl, contactEmail: config.contactEmail! });
			await sendEmail(enquiry.email, config.contactEmail!, email, deliveryId);
		}
	} catch (error) {
		const smtp = error as SmtpError;
		const category = smtp.code === 'ECONFIG' ? 'not_configured' : errorCategory(smtp);
		const next = nextStep(category, Number(row.attempts), now);
		await finish(next.status, next.nextAttemptAt, category, null);
		// Short codes only: no credentials, server replies or visitor content.
		console.error('Email delivery failed.', { kind: row.kind, category, code: smtp.code, responseCode: smtp.responseCode });
		return true;
	}
	await finish('sent', now, null, Date.now());
	return true;
}

export async function deliverEnquiry(enquiryId: string, siteUrl: string) {
	const db = await database();
	const due = await db.execute({
		sql: `SELECT id FROM email_deliveries WHERE enquiry_id = ? AND status IN ('pending', 'retrying') AND next_attempt_at <= ?`,
		args: [enquiryId, Date.now()],
	});
	await Promise.all(due.rows.map((r) => processDelivery(String(r.id), siteUrl)));
}

/** Retries whatever is due, oldest first. */
export async function processDue(siteUrl: string, limit = 10, budgetMs = 25_000) {
	const db = await database();
	const started = Date.now();
	const due = await db.execute({
		sql: `SELECT id FROM email_deliveries WHERE status IN ('pending', 'retrying') AND next_attempt_at <= ?
			ORDER BY next_attempt_at LIMIT ?`,
		args: [started, limit],
	});
	let handled = 0;
	for (const r of due.rows) {
		if (Date.now() - started > budgetMs) break;
		if (await processDelivery(String(r.id), siteUrl)) handled += 1;
	}
	return handled;
}

/** Manual retry from the dashboard, including emails that gave up. */
export async function retryDelivery(deliveryId: string, siteUrl: string) {
	const db = await database();
	await db.execute({
		sql: `UPDATE email_deliveries SET status = 'retrying', attempts = 0, next_attempt_at = ?, error_category = NULL
			WHERE id = ? AND status IN ('failed', 'retrying')`,
		args: [Date.now(), deliveryId],
	});
	return processDelivery(deliveryId, siteUrl);
}

export async function deliveryStatus(enquiryId: string, kind: Delivery['kind']) {
	const db = await database();
	const result = await db.execute({ sql: 'SELECT status FROM email_deliveries WHERE enquiry_id = ? AND kind = ?', args: [enquiryId, kind] });
	return String(result.rows[0]?.status ?? '');
}
