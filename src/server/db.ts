import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient, type Client } from '@libsql/client';
import { config } from './env.ts';

const SCHEMA = [
	`CREATE TABLE IF NOT EXISTS enquiries (
		id TEXT PRIMARY KEY,
		idempotency_key TEXT NOT NULL UNIQUE,
		content_hash TEXT NOT NULL,
		name TEXT NOT NULL,
		email TEXT NOT NULL,
		subject TEXT NOT NULL DEFAULT '',
		type TEXT NOT NULL,
		category TEXT NOT NULL,
		message TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'New',
		session_id TEXT,
		source TEXT NOT NULL DEFAULT 'unknown',
		attribution TEXT,
		device TEXT NOT NULL DEFAULT '',
		created_at INTEGER NOT NULL,
		updated_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS enquiries_created ON enquiries (created_at)`,
	`CREATE INDEX IF NOT EXISTS enquiries_hash ON enquiries (content_hash, created_at)`,
	`CREATE TABLE IF NOT EXISTS email_deliveries (
		id TEXT PRIMARY KEY,
		enquiry_id TEXT NOT NULL REFERENCES enquiries(id),
		kind TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'pending',
		attempts INTEGER NOT NULL DEFAULT 0,
		next_attempt_at INTEGER NOT NULL,
		locked_until INTEGER,
		last_attempt_at INTEGER,
		accepted_at INTEGER,
		error_category TEXT,
		UNIQUE (enquiry_id, kind)
	)`,
	`CREATE INDEX IF NOT EXISTS deliveries_due ON email_deliveries (status, next_attempt_at)`,
	`CREATE TABLE IF NOT EXISTS admin_notes (
		id TEXT PRIMARY KEY,
		enquiry_id TEXT NOT NULL REFERENCES enquiries(id),
		note TEXT NOT NULL,
		created_at INTEGER NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS sessions (
		id TEXT PRIMARY KEY,
		visitor_id TEXT NOT NULL,
		source TEXT NOT NULL,
		medium TEXT NOT NULL DEFAULT '',
		campaign TEXT NOT NULL DEFAULT '',
		content TEXT NOT NULL DEFAULT '',
		term TEXT NOT NULL DEFAULT '',
		referrer_host TEXT NOT NULL DEFAULT '',
		landing_page TEXT NOT NULL,
		first_source TEXT NOT NULL,
		first_campaign TEXT NOT NULL DEFAULT '',
		device TEXT NOT NULL,
		started_at INTEGER NOT NULL,
		last_seen_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS sessions_started ON sessions (started_at)`,
	`CREATE TABLE IF NOT EXISTS events (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		session_id TEXT NOT NULL,
		project TEXT NOT NULL DEFAULT '',
		path TEXT NOT NULL DEFAULT '',
		target TEXT NOT NULL DEFAULT '',
		created_at INTEGER NOT NULL
	)`,
	`CREATE INDEX IF NOT EXISTS events_created ON events (created_at, name)`,
	`CREATE INDEX IF NOT EXISTS events_session ON events (session_id, name, created_at)`,
	`CREATE TABLE IF NOT EXISTS rate_limits (
		key TEXT NOT NULL,
		window_start INTEGER NOT NULL,
		expires_at INTEGER NOT NULL,
		count INTEGER NOT NULL,
		PRIMARY KEY (key, window_start)
	)`,
];

export class DatabaseUnavailable extends Error {}

export const isDatabaseConfigured = () => Boolean(config.databaseUrl);

let ready: Promise<Client> | null = null;

/** Connects once per server instance and creates any missing tables. */
export function database(): Promise<Client> {
	if (!config.databaseUrl) return Promise.reject(new DatabaseUnavailable('DATABASE_URL is not set'));
	ready ??= (async () => {
		const file = config.databaseUrl.startsWith('file:') ? config.databaseUrl.slice(5) : '';
		if (file) mkdirSync(dirname(file), { recursive: true });
		const client = createClient({ url: config.databaseUrl, authToken: config.databaseToken });
		await client.batch(SCHEMA, 'write');
		return client;
	})().catch((error) => {
		ready = null;
		throw error;
	});
	return ready;
}
