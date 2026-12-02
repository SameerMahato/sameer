/**
 * Loads the real built server function with test settings.
 * Only the SMTP destination is redirected to the local stand-in; nothing leaves this machine.
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createClient } from '@libsql/client';
import { startStub } from './smtp-stub.mjs';
import { hashPassword } from '../../src/lib/auth.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const fn = join(root, '.vercel/output/functions/_render.func');

export const ORIGIN = 'https://portfolio.test';
export const INBOX = 'inbox@example.com';
export const PASSWORD = 'test-dashboard-password';
export const CRON = 'test-cron-secret-0123456789';

export async function loadApp(overrides = {}) {
	const databaseUrl = overrides.DATABASE_URL ?? `file:${join(mkdtempSync(join(tmpdir(), 'portfolio-')), 'test.db')}`;
	const settings = {
		SMTP_EMAIL: 'sender@example.com',
		SMTP_PASSWORD: 'abcd efgh ijkl mnop',
		CONTACT_EMAIL: INBOX,
		DATABASE_URL: databaseUrl,
		APP_SECRET: 'test-app-secret-0123456789-0123456789',
		ADMIN_PASSWORD_HASH: hashPassword(PASSWORD),
		CRON_SECRET: CRON,
		PUBLIC_SITE_URL: ORIGIN,
		...overrides,
	};
	for (const [key, value] of Object.entries(settings)) {
		if (value === null) delete process.env[key];
		else process.env[key] = value;
	}

	const stub = await startStub();
	const nodemailer = (await import(pathToFileURL(join(fn, 'node_modules/nodemailer/dist/esm/nodemailer.js')))).default;
	const original = nodemailer.createTransport;
	const transports = [];
	nodemailer.createTransport = (options) => {
		transports.push(options);
		return original({ ...options, host: '127.0.0.1', port: stub.port, secure: false, ignoreTLS: true });
	};
	const logs = [];
	console.error = (...parts) => logs.push(parts.map((p) => (typeof p === 'string' ? p : JSON.stringify(p))).join(' '));

	const app = (await import(pathToFileURL(join(fn, '.vercel/output/server/entry.mjs')))).default;
	let address = 0;
	const nextAddress = () => `203.0.113.${(address += 1)}`;

	async function request(path, { method = 'GET', json, form, raw, headers = {}, ip = nextAddress(), cookie } = {}) {
		const all = { host: 'portfolio.test', 'x-forwarded-for': ip, 'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Mobile', ...headers };
		let body = raw;
		if (json !== undefined) {
			body = JSON.stringify(json);
			all['content-type'] ??= 'application/json';
		}
		if (form) {
			body = new URLSearchParams(form).toString();
			all['content-type'] ??= 'application/x-www-form-urlencoded';
		}
		if (method !== 'GET' && !('origin' in all)) all.origin = ORIGIN;
		if (cookie) all.cookie = cookie;
		for (const key of Object.keys(all)) if (all[key] === null) delete all[key];
		const response = await app.fetch(new Request(ORIGIN + path, { method, headers: all, body: method === 'GET' ? undefined : body }));
		const text = await response.text();
		let data;
		try {
			data = JSON.parse(text);
		} catch {}
		return { status: response.status, headers: response.headers, text, data };
	}

	const submission = (extra = {}) => {
		const id = randomUUID().slice(0, 8);
		return { name: 'Priya Sharma', email: `visitor-${id}@example.com`, type: 'Job Opportunity', subject: 'iOS role', message: `Hello Sameer, reference ${id}.`, website: '', submissionId: randomUUID(), ...extra };
	};
	const contact = (body = submission(), options = {}) => request('/api/contact', { method: 'POST', json: body, ...options });

	let client;
	const db = {
		async rows(sql, args = []) {
			client ??= createClient({ url: databaseUrl });
			return (await client.execute({ sql, args })).rows;
		},
	};

	return { app, request, contact, submission, db, stub, logs, transports, databaseUrl, close: () => stub.server.close() };
}
