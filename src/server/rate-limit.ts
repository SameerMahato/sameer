import { createHmac } from 'node:crypto';
import { database } from './db.ts';
import { config } from './env.ts';

/** Keyed hash, so addresses and emails are never stored in readable form. */
export const anonymousKey = (scope: string, value: string) =>
	`${scope}:${createHmac('sha256', config.appSecret || 'development-only-key').update(value.toLowerCase()).digest('base64url').slice(0, 22)}`;

const memory = new Map<string, { count: number; expires: number }>();

function memoryHit(id: string, expires: number, now: number) {
	for (const [key, entry] of memory) if (entry.expires <= now) memory.delete(key);
	const entry = memory.get(id) ?? { count: 0, expires };
	entry.count += 1;
	memory.set(id, entry);
	return entry.count;
}

/**
 * Fixed-window limit shared by all server instances through the database.
 * Returns 0 when allowed, otherwise the seconds to wait.
 * Falls back to per-instance memory if the database cannot be reached.
 */
export async function rateLimit(key: string, max: number, windowMs: number, now = Date.now()): Promise<number> {
	const start = Math.floor(now / windowMs) * windowMs;
	const expires = start + windowMs;
	let count: number;
	try {
		const db = await database();
		const result = await db.execute({
			sql: `INSERT INTO rate_limits (key, window_start, expires_at, count) VALUES (?, ?, ?, 1)
				ON CONFLICT (key, window_start) DO UPDATE SET count = count + 1 RETURNING count`,
			args: [key, start, expires],
		});
		count = Number(result.rows[0]!.count);
	} catch {
		count = memoryHit(`${key}@${start}`, expires, now);
	}
	return count > max ? Math.max(1, Math.ceil((expires - now) / 1000)) : 0;
}
