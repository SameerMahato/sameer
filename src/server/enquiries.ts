import { createHash, randomUUID } from 'node:crypto';
import { database } from './db.ts';
import type { Touch } from '../lib/attribution.ts';
import { categoryFor, type ContactInput, type EnquiryType } from '../lib/contact.ts';

export interface Attribution {
	first: Touch | null;
	last: Touch | null;
}

export interface Enquiry extends ContactInput {
	id: string;
	category: string;
	status: string;
	sessionId: string;
	source: string;
	attribution: Attribution | null;
	device: string;
	createdAt: number;
	updatedAt: number;
}

export interface Delivery {
	id: string;
	enquiryId: string;
	kind: 'owner' | 'visitor';
	status: 'pending' | 'retrying' | 'sent' | 'failed';
	attempts: number;
	lastAttemptAt: number | null;
	nextAttemptAt: number;
	acceptedAt: number | null;
	errorCategory: string;
}

type Row = Record<string, unknown>;

const toEnquiry = (r: Row): Enquiry => ({
	id: String(r.id),
	name: String(r.name),
	email: String(r.email),
	subject: String(r.subject),
	type: String(r.type) as EnquiryType,
	message: String(r.message),
	category: String(r.category),
	status: String(r.status),
	sessionId: String(r.session_id ?? ''),
	source: String(r.source),
	attribution: r.attribution ? (JSON.parse(String(r.attribution)) as Attribution) : null,
	device: String(r.device),
	createdAt: Number(r.created_at),
	updatedAt: Number(r.updated_at),
});

const toDelivery = (r: Row): Delivery => ({
	id: String(r.id),
	enquiryId: String(r.enquiry_id),
	kind: r.kind as Delivery['kind'],
	status: r.status as Delivery['status'],
	attempts: Number(r.attempts),
	lastAttemptAt: r.last_attempt_at == null ? null : Number(r.last_attempt_at),
	nextAttemptAt: Number(r.next_attempt_at),
	acceptedAt: r.accepted_at == null ? null : Number(r.accepted_at),
	errorCategory: String(r.error_category ?? ''),
});

export const contentHash = (input: ContactInput) =>
	createHash('sha256').update([input.email.toLowerCase(), input.type, input.subject, input.message].join('\u0000')).digest('base64url');

const SAME_CONTENT_WINDOW_MS = 10 * 60_000;

/** Finds an earlier copy of this submission, by its key or identical recent content. */
export async function findDuplicate(key: string, hash: string, now = Date.now()) {
	const db = await database();
	const result = await db.execute({
		sql: `SELECT id, content_hash, idempotency_key FROM enquiries
			WHERE idempotency_key = ? OR (content_hash = ? AND created_at > ?) ORDER BY (idempotency_key = ?) DESC LIMIT 1`,
		args: [key, hash, now - SAME_CONTENT_WINDOW_MS, key],
	});
	const row = result.rows[0];
	if (!row) return null;
	return { id: String(row.id), conflict: row.idempotency_key === key && row.content_hash !== hash };
}

/** Stores the enquiry and both outgoing emails in one transaction (an outbox). */
export async function createEnquiry(
	input: ContactInput,
	meta: { key: string; sessionId: string; attribution: Attribution | null; device: string; acknowledge: boolean },
	now = Date.now(),
) {
	const db = await database();
	const id = randomUUID();
	const delivery = (kind: Delivery['kind'], status: string, error: string | null) => ({
		sql: `INSERT INTO email_deliveries (id, enquiry_id, kind, status, next_attempt_at, error_category)
			SELECT ?, id, ?, ?, ?, ? FROM enquiries WHERE id = ?`,
		args: [randomUUID(), kind, status, now, error, id],
	});
	const [inserted] = await db.batch(
		[
			{
				sql: `INSERT OR IGNORE INTO enquiries (id, idempotency_key, content_hash, name, email, subject, type, category, message,
						session_id, source, attribution, device, created_at, updated_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				args: [id, meta.key, contentHash(input), input.name, input.email, input.subject, input.type, categoryFor(input.type),
					input.message, meta.sessionId || null, meta.attribution?.last?.source ?? 'unknown',
					meta.attribution ? JSON.stringify(meta.attribution) : null, meta.device, now, now],
			},
			delivery('owner', 'pending', null),
			delivery('visitor', meta.acknowledge ? 'pending' : 'failed', meta.acknowledge ? null : 'recipient_limit'),
		],
		'write',
	);
	if (inserted!.rowsAffected) return { id, created: true };
	// Another request with the same key won the race.
	const existing = await db.execute({ sql: 'SELECT id FROM enquiries WHERE idempotency_key = ?', args: [meta.key] });
	return { id: String(existing.rows[0]!.id), created: false };
}

export async function getEnquiry(id: string) {
	const db = await database();
	const result = await db.execute({ sql: 'SELECT * FROM enquiries WHERE id = ?', args: [id] });
	return result.rows[0] ? toEnquiry(result.rows[0] as Row) : null;
}

export async function getDeliveries(enquiryIds: string[]) {
	if (!enquiryIds.length) return [];
	const db = await database();
	const result = await db.execute({
		sql: `SELECT * FROM email_deliveries WHERE enquiry_id IN (${enquiryIds.map(() => '?').join(',')}) ORDER BY kind`,
		args: enquiryIds,
	});
	return result.rows.map((r) => toDelivery(r as Row));
}

export interface ListFilters {
	search?: string;
	type?: string;
	status?: string;
	from: number;
	to: number;
	page: number;
}
export const PAGE_SIZE = 20;

export async function listEnquiries(filters: ListFilters) {
	const db = await database();
	const where = ['created_at >= ?', 'created_at < ?'];
	const args: (string | number)[] = [filters.from, filters.to];
	if (filters.search) {
		const like = `%${filters.search.replace(/[\\%_]/g, '\\$&')}%`;
		where.push(`(name LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')`);
		args.push(like, like);
	}
	if (filters.type) {
		where.push('type = ?');
		args.push(filters.type);
	}
	if (filters.status) {
		where.push('status = ?');
		args.push(filters.status);
	} else {
		where.push(`status != 'Archived'`);
	}
	const clause = where.join(' AND ');
	const [count, rows] = await db.batch(
		[
			{ sql: `SELECT COUNT(*) AS total FROM enquiries WHERE ${clause}`, args },
			{ sql: `SELECT * FROM enquiries WHERE ${clause} ORDER BY created_at DESC LIMIT ${PAGE_SIZE} OFFSET ?`, args: [...args, (filters.page - 1) * PAGE_SIZE] },
		],
		'read',
	);
	return { total: Number(count!.rows[0]!.total), items: rows!.rows.map((r) => toEnquiry(r as Row)) };
}

export async function updateEnquiry(id: string, changes: { status?: string; category?: string }, now = Date.now()) {
	const db = await database();
	await db.execute({
		sql: 'UPDATE enquiries SET status = COALESCE(?, status), category = COALESCE(?, category), updated_at = ? WHERE id = ?',
		args: [changes.status ?? null, changes.category ?? null, now, id],
	});
}

export async function addNote(enquiryId: string, note: string, now = Date.now()) {
	const db = await database();
	await db.execute({
		sql: 'INSERT INTO admin_notes (id, enquiry_id, note, created_at) SELECT ?, id, ?, ? FROM enquiries WHERE id = ?',
		args: [randomUUID(), note.slice(0, 2000), now, enquiryId],
	});
}

export async function getNotes(enquiryId: string) {
	const db = await database();
	const result = await db.execute({ sql: 'SELECT note, created_at FROM admin_notes WHERE enquiry_id = ? ORDER BY created_at DESC', args: [enquiryId] });
	return result.rows.map((r) => ({ note: String(r.note), createdAt: Number(r.created_at) }));
}

/** Permanent removal, for deletion requests and retention. */
export async function deleteEnquiry(id: string) {
	const db = await database();
	await db.batch(
		['admin_notes', 'email_deliveries']
			.map((table) => ({ sql: `DELETE FROM ${table} WHERE enquiry_id = ?`, args: [id] }))
			.concat({ sql: 'DELETE FROM enquiries WHERE id = ?', args: [id] }),
		'write',
	);
}
