import { database } from './db.ts';
import { config } from './env.ts';

const DAY = 86_400_000;

/** Removes expired limits, old analytics and long-closed enquiries. */
export async function purgeExpired(now = Date.now()) {
	const db = await database();
	const analyticsCutoff = now - config.analyticsRetentionDays * DAY;
	const enquiryCutoff = now - config.enquiryRetentionDays * DAY;
	// Only closed enquiries expire; anything still open is kept.
	const closed = `SELECT id FROM enquiries WHERE status IN ('Completed', 'Archived') AND updated_at < ?`;
	await db.batch(
		[
			{ sql: 'DELETE FROM rate_limits WHERE expires_at < ?', args: [now] },
			{ sql: 'DELETE FROM events WHERE created_at < ?', args: [analyticsCutoff] },
			{ sql: 'DELETE FROM sessions WHERE last_seen_at < ?', args: [analyticsCutoff] },
			{ sql: `DELETE FROM admin_notes WHERE enquiry_id IN (${closed})`, args: [enquiryCutoff] },
			{ sql: `DELETE FROM email_deliveries WHERE enquiry_id IN (${closed})`, args: [enquiryCutoff] },
			{ sql: `DELETE FROM enquiries WHERE status IN ('Completed', 'Archived') AND updated_at < ?`, args: [enquiryCutoff] },
		],
		'write',
	);
}
