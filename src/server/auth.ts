import type { AstroCookies } from 'astro';
import { createSession, isValidSession, SESSION_SECONDS } from '../lib/auth.ts';
import { config } from './env.ts';

const COOKIE = 'admin_session';
// Changing the password or the secret signs everyone out.
const key = () => `${config.appSecret}|${config.adminPasswordHash}`;

export const isAdminConfigured = () => Boolean(config.appSecret && config.adminPasswordHash);

export const isSignedIn = (cookies: AstroCookies) => isAdminConfigured() && isValidSession(cookies.get(COOKIE)?.value, key());

export function signIn(cookies: AstroCookies) {
	cookies.set(COOKIE, createSession(key()), {
		httpOnly: true,
		secure: import.meta.env.PROD,
		sameSite: 'lax',
		path: '/admin',
		maxAge: SESSION_SECONDS,
	});
}

export const signOut = (cookies: AstroCookies) => cookies.delete(COOKIE, { path: '/admin' });

/** Only local dashboard paths may be used after signing in. */
export const safeNext = (value: string | null) => (value && /^\/admin(\/[\w\-/]*)?(\?[\w\-=&%.]*)?$/.test(value) ? value : '/admin');
