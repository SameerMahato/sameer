import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { loadApp, CRON, INBOX } from '../helpers/app.mjs';
import { readMessage } from '../helpers/smtp-stub.mjs';

const app = await loadApp();
const { contact, submission, db, stub, request } = app;
after(app.close);

const count = async (table) => Number((await db.rows(`SELECT COUNT(*) AS n FROM ${table}`))[0].n);
const deliveries = async (email) =>
	Object.fromEntries(
		(await db.rows('SELECT d.* FROM email_deliveries d JOIN enquiries e ON e.id = d.enquiry_id WHERE e.email = ?', [email])).map((r) => [r.kind, r]),
	);
const sentTo = (address) => stub.state.messages.filter((m) => m.to.includes(address));
const cron = () => request('/api/cron/maintenance', { headers: { authorization: `Bearer ${CRON}` } });
const makeDue = () => db.rows(`UPDATE email_deliveries SET next_attempt_at = 0 WHERE status = 'retrying'`);

test('an enquiry is stored and both emails are sent', async () => {
	const body = submission({ analytics: { sessionId: randomUUID(), first: { referrerHost: 'google.com', landingPage: '/' }, last: { referrerHost: 'linkedin.com', landingPage: '/works', utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'ios_developer_job_search' } } });
	const response = await contact(body);
	assert.equal(response.status, 200, response.text);
	assert.equal(response.data.confirmation, 'sent');
	assert.match(response.data.reference, /^[0-9A-F]{8}$/);
	const [row] = await db.rows('SELECT * FROM enquiries WHERE email = ?', [body.email]);
	assert.deepEqual([row.status, row.category, row.source, row.device], ['New', 'Job', 'linkedin', 'Mobile']);
	const stored = await deliveries(body.email);
	assert.deepEqual([stored.owner.status, stored.visitor.status], ['sent', 'sent']);

	assert.equal(stub.state.messages.length, 2);
	const owner = readMessage(sentTo(INBOX)[0].raw);
	assert.equal(owner.subject, 'New Portfolio Enquiry | Priya Sharma | Job Opportunity');
	assert.ok(owner.replyTo.includes(body.email), owner.replyTo);
	assert.match(owner.text, /Source: LinkedIn/);
	assert.match(owner.text, /Campaign: ios_developer_job_search/);
	assert.match(owner.text, /First visit came from: Google/);
	assert.ok(owner.html.includes('New Portfolio Enquiry') && owner.html.includes(body.message));
	const visitor = readMessage(sentTo(body.email)[0].raw);
	assert.equal(visitor.subject, 'Thanks for reaching out, Priya!');
	assert.ok(visitor.replyTo.includes(INBOX), visitor.replyTo);
	assert.ok(!visitor.text.includes(body.message) && !visitor.html.includes('Your message'), 'the thank-you does not repeat the visitor message');
	assert.notEqual(owner.messageId, visitor.messageId);
});

test('the website form needs only name, email and message', async () => {
	const { type, subject, ...body } = submission({ name: 'Asha Rao' });
	assert.equal((await contact(body)).status, 200);
	const [row] = await db.rows('SELECT type, category, subject FROM enquiries WHERE email = ?', [body.email]);
	assert.deepEqual([row.type, row.category, row.subject], ['General Enquiry', 'Other', '']);
	const owner = sentTo(INBOX).map((m) => readMessage(m.raw)).find((m) => m.subject.includes('Asha Rao'));
	assert.equal(owner.subject, 'New Portfolio Enquiry | Asha Rao | General Enquiry');
	assert.match(readMessage(sentTo(body.email)[0].raw).text, /Thanks for reaching out!/);
});

test('artwork travels inside each email and nothing is loaded from the web', async () => {
	const before = stub.state.messages.length;
	assert.equal((await contact(submission())).status, 200);
	for (const sent of stub.state.messages.slice(before)) {
		const raw = sent.raw.replace(/=\n/g, '');
		const referenced = [...raw.matchAll(/src=3D"cid:([^"]+)"/g)].map((m) => m[1]);
		assert.ok(referenced.includes('island@portfolio') && referenced.includes('colon@portfolio'), referenced.join());
		for (const id of referenced) assert.ok(sent.raw.includes(`Content-ID: <${id}>`), id);
		assert.equal((sent.raw.match(/^Content-ID: /gm) ?? []).length, new Set(referenced).size);
		assert.doesNotMatch(raw, /<img[^>]+src=3D"https?:/);
	}
});

test('the transport is Gmail SMTP on 465 with TLS', () => {
	const options = app.transports[0];
	assert.deepEqual([options.host, options.port, options.secure], ['smtp.gmail.com', 465, true]);
	assert.equal(options.auth.pass, 'abcdefghijklmnop');
	assert.equal(options.disableFileAccess && options.disableUrlAccess, true);
});

test('repeats and parallel repeats send nothing new', async () => {
	const body = submission();
	const before = stub.state.messages.length;
	const rows = await count('enquiries');
	const results = await Promise.all(Array.from({ length: 5 }, () => contact(body)));
	assert.ok(results.every((r) => r.status === 200), results.map((r) => r.status + r.text).join());
	assert.equal(new Set(results.map((r) => r.data.reference)).size, 1);
	assert.equal((await contact(body)).data.duplicate, true);
	assert.equal((await contact({ ...body, submissionId: randomUUID() })).data.duplicate, true);
	assert.equal(await count('enquiries'), rows + 1);
	assert.equal(stub.state.messages.length, before + 2);
	assert.equal((await contact({ ...body, message: 'Something different' })).status, 409);
});

test('invalid, spam and malformed requests store and send nothing', async () => {
	const rows = await count('enquiries');
	const before = stub.state.messages.length;
	for (const [field, value] of [['name', ''], ['email', 'bad'], ['email', 'a@b.com\nBcc: v@x.com'], ['type', 'Spam'], ['message', ''], ['message', '  \n '], ['message', 'x'.repeat(1001)]]) {
		const r = await contact(submission({ [field]: value }));
		assert.equal(r.status, 400, `${field} ${r.status}`);
		assert.equal(r.data.field, field);
	}
	assert.equal((await contact(submission({ website: 'https://spam.example' }))).status, 200);
	assert.equal((await contact(submission(), { headers: { origin: 'https://evil.example' } })).status, 403);
	assert.equal((await request('/api/contact', { method: 'POST', raw: 'name=a', headers: { 'content-type': 'text/plain' } })).status, 415);
	for (const raw of ['{bad', 'null', '[]']) assert.equal((await request('/api/contact', { method: 'POST', raw, headers: { 'content-type': 'application/json' } })).status, 400);
	assert.equal((await contact(submission({ message: 'x'.repeat(30_000) }))).status, 413);
	assert.equal((await request('/api/contact')).status, 405);
	assert.equal(await count('enquiries'), rows);
	assert.equal(stub.state.messages.length, before);
});

test('extra fields cannot change recipients; markup is escaped and links stripped', async () => {
	const body = submission({ to: 'victim@example.org', bcc: 'victim@example.org', message: '<img src=x onerror=alert(1)> visit https://phish.example' });
	const before = stub.state.messages.length;
	assert.equal((await contact(body)).status, 200);
	const sent = stub.state.messages.slice(before);
	assert.deepEqual(sent.flatMap((m) => m.to).sort(), [INBOX, body.email].sort());
	// The only pictures allowed are our own attached artwork.
	for (const m of sent) assert.doesNotMatch(readMessage(m.raw).html, /<img(?! src="cid:)/);
	assert.doesNotMatch(readMessage(sentTo(body.email)[0].raw).text, /phish\.example/);
});

test('a temporary failure of one email is retried without repeating the other', async () => {
	const body = submission();
	stub.state.rejections.set(body.email, 450);
	const ownerBefore = sentTo(INBOX).length;
	const response = await contact(body);
	assert.equal(response.status, 200);
	assert.equal(response.data.confirmation, 'retrying');
	let state = await deliveries(body.email);
	assert.deepEqual([state.owner.status, state.visitor.status, state.visitor.error_category], ['sent', 'retrying', 'temporary']);
	assert.ok(Number(state.visitor.next_attempt_at) > Date.now());
	await cron();
	assert.equal(sentTo(body.email).length, 0, 'not retried before it is due');

	stub.state.rejections.clear();
	await makeDue();
	await Promise.all([cron(), cron(), cron()]);
	state = await deliveries(body.email);
	assert.deepEqual([state.visitor.status, Number(state.visitor.attempts)], ['sent', 2]);
	assert.equal(sentTo(body.email).length, 1, 'concurrent jobs send once');
	assert.equal(sentTo(INBOX).length, ownerBefore + 1);
});

test('a permanent refusal is marked failed and the enquiry kept', async () => {
	const body = submission();
	stub.state.rejections.set(body.email, 550);
	assert.equal((await contact(body)).data.confirmation, 'failed');
	const state = await deliveries(body.email);
	assert.deepEqual([state.visitor.error_category, state.owner.status], ['recipient_rejected', 'sent']);
	stub.state.rejections.clear();
});

test('if sending fails entirely the enquiry is kept, and retries eventually stop', async () => {
	const body = submission();
	stub.state.failAuth = true;
	app.logs.length = 0;
	const response = await contact(body);
	assert.equal(response.status, 200);
	assert.notEqual(response.data.confirmation, 'sent');
	let state = await deliveries(body.email);
	assert.deepEqual([state.owner.status, state.owner.error_category], ['retrying', 'authentication']);
	assert.doesNotMatch(app.logs.join(), /abcd|SECRET-SERVER-DETAIL|visitor-|Hello Sameer/);
	for (let i = 0; i < 6; i += 1) {
		await makeDue();
		await cron();
	}
	state = await deliveries(body.email);
	assert.deepEqual([state.owner.status, Number(state.owner.attempts)], ['failed', 5]);
	assert.equal(Number((await db.rows('SELECT COUNT(*) AS n FROM enquiries WHERE email = ?', [body.email]))[0].n), 1);
	stub.state.failAuth = false;
});

test('the maintenance job needs its secret', async () => {
	assert.equal((await request('/api/cron/maintenance')).status, 401);
	assert.equal((await request('/api/cron/maintenance', { headers: { authorization: 'Bearer wrong' } })).status, 401);
	assert.equal((await cron()).status, 200);
});

test('confirmations to one address are capped', async () => {
	const email = 'repeat@example.com';
	for (let i = 0; i < 5; i += 1) assert.equal((await contact(submission({ email }))).status, 200);
	assert.equal(sentTo(email).length, 3);
	const [skipped] = await db.rows(`SELECT COUNT(*) AS n FROM email_deliveries WHERE error_category = 'recipient_limit'`);
	assert.equal(Number(skipped.n), 2);
});

test('rate limit per visitor survives a new server instance', async () => {
	const ip = '198.51.100.7';
	const statuses = [];
	for (let i = 0; i < 6; i += 1) statuses.push((await contact(submission(), { ip })).status);
	assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429]);
	const keys = await db.rows('SELECT key FROM rate_limits');
	assert.doesNotMatch(JSON.stringify(keys), /198\.51|203\.0|@/, 'no readable addresses are stored');
	// A separate process using the same database stands in for another instance.
	const script = `
		const { loadApp } = await import(${JSON.stringify(new URL('../helpers/app.mjs', import.meta.url).href)});
		const other = await loadApp({ DATABASE_URL: ${JSON.stringify(app.databaseUrl)} });
		const r = await other.contact(other.submission(), { ip: '${ip}' });
		process.stdout.write(String(r.status)); other.close(); process.exit(0);`;
	const { stdout } = await promisify(execFile)(process.execPath, ['--input-type=module', '-e', script], { cwd: process.cwd() });
	assert.equal(stdout, '429');
});

test('old data is purged by the job', async () => {
	await db.rows(`INSERT INTO events (id, name, session_id, created_at) VALUES ('old', 'page_view', 's', 1)`);
	await db.rows(`INSERT INTO enquiries (id, idempotency_key, content_hash, name, email, type, category, message, status, created_at, updated_at)
		VALUES ('closed', 'closed', 'h', 'Old', 'closed@example.com', 'Other', 'Other', 'm', 'Completed', 1, 1)`);
	const open = await count('enquiries');
	await cron();
	assert.equal(Number((await db.rows(`SELECT COUNT(*) AS n FROM events WHERE id = 'old'`))[0].n), 0);
	assert.equal(await count('enquiries'), open - 1, 'only the old closed enquiry is removed');
});
