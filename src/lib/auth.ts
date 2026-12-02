/** Password hashing and signed session tokens. Node built-ins only. */
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const COST = 32768;
const OPTIONS = { N: COST, r: 8, p: 1, maxmem: 96 * 1024 * 1024 };
export const SESSION_SECONDS = 12 * 60 * 60;

/** Uses ":" separators because "$" would be expanded inside .env files. */
export function hashPassword(password: string, salt = randomBytes(16)) {
	return `scrypt:${COST}:${salt.toString('base64url')}:${scryptSync(password, salt, 32, OPTIONS).toString('base64url')}`;
}

export function verifyPassword(password: string, stored: string) {
	const [scheme, cost, salt, hash] = stored.split(':');
	if (scheme !== 'scrypt' || Number(cost) !== COST || !salt || !hash) return false;
	const expected = Buffer.from(hash, 'base64url');
	const actual = scryptSync(password, Buffer.from(salt, 'base64url'), 32, OPTIONS);
	return expected.length === actual.length && timingSafeEqual(expected, actual);
}

const sign = (payload: string, key: string) => createHmac('sha256', key).update(payload).digest('base64url');

export function createSession(key: string, now = Date.now()) {
	const payload = `${now + SESSION_SECONDS * 1000}.${randomBytes(12).toString('base64url')}`;
	return `${payload}.${sign(payload, key)}`;
}

export function isValidSession(token: string | undefined, key: string, now = Date.now()) {
	if (!token || !key) return false;
	const [expires, id, signature, extra] = token.split('.');
	if (!expires || !id || !signature || extra !== undefined) return false;
	const expected = Buffer.from(sign(`${expires}.${id}`, key));
	const given = Buffer.from(signature);
	return expected.length === given.length && timingSafeEqual(expected, given) && Number(expires) > now;
}
