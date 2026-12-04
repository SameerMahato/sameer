import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadApp, PASSWORD } from '../helpers/app.mjs';

const app = await loadApp();
const { request, contact, submission, db, stub } = app;
after(app.close);

const session = { sessionId: randomUUID(), visitorId: randomUUID(), first: { referrerHost: 'linkedin.com', landingPage: '/' }, last: { referrerHost: 'linkedin.com', landingPage: '/' } };
for (const [name, extra] of [['page_view', {}], ['project_view', { path: '/works/work-01', project: 'work-01' }], ['resume_download', { target: '/resume/x.pdf' }]]) {
	await request('/api/track', { method: 'POST', json: { id: randomUUID(), name, path: '/', ...session, ...extra } });
}
const priya = submission({ analytics: session, message: '<script>alert("xss")</script>' });
stub.state.rejections.set(priya.email, 550);
await contact(priya);
stub.state.rejections.clear();
const rahul = submission({ name: 'Rahul Verma', email: 'rahul@example.org', type: 'Freelance Project' });
await contact(rahul);
const idOf = async (email) => String((await db.rows('SELECT id FROM enquiries WHERE email = ?', [email]))[0].id);
const priyaId = await idOf(priya.email);

let cookie = '';
const get = (path) => request(path, { cookie });
const post = (path, form, options = {}) => request(path, { method: 'POST', form, cookie, ...options });
const plain = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('every dashboard page is closed to strangers', async () => {
	for (const path of ['/admin', '/admin/', '/admin/enquiries', `/admin/enquiries/${priyaId}`, '/admin/enquiries?q=priya', '/%61dmin', '/ADMIN', '//admin', '/admin%2fenquiries']) {
		const r = await request(path);
		assert.notEqual(r.status, 200, `${path} ${r.status}`);
		assert.ok(!r.text.includes(priya.email), path);
	}
	const redirect = await request('/admin/enquiries');
	assert.equal(redirect.status, 303);
	assert.match(redirect.headers.get('location'), /^\/admin\/login\?next=/);
	assert.equal((await request(`/admin/enquiries/${priyaId}`, { method: 'POST', form: { action: 'delete', confirm: 'yes' } })).status, 401);
	assert.equal((await request('/admin', { method: 'POST', form: {} })).status, 401);
	assert.equal((await request('/admin', { cookie: `admin_session=${Date.now() + 100000}.abc.def` })).status, 303);
	assert.equal(await idOf(priya.email), priyaId);
});

test('sign in needs the right password, from this site', async () => {
	const page = await request('/admin/login');
	assert.equal(page.status, 200);
	assert.equal(page.headers.get('cache-control'), 'no-store');
	assert.match(page.headers.get('x-robots-tag'), /noindex/);
	assert.match(page.headers.get('content-security-policy'), /frame-ancestors 'none'/);
	assert.equal((await request('/admin/login', { method: 'POST', form: { password: 'wrong-password' } })).status, 401);
	assert.equal((await request('/admin/login', { method: 'POST', form: { password: PASSWORD }, headers: { origin: 'https://evil.example' } })).status, 403);
	assert.equal((await request('/admin/login', { method: 'POST', form: { password: PASSWORD }, headers: { origin: null } })).status, 403);
	const ok = await request('/admin/login?next=//evil.example', { method: 'POST', form: { password: PASSWORD } });
	assert.equal(ok.status, 303, ok.text);
	assert.equal(ok.headers.get('location'), '/admin', 'open redirect refused');
	const set = ok.headers.get('set-cookie');
	for (const flag of [/HttpOnly/i, /Secure/i, /SameSite=Lax/i, /Path=\/admin/i]) assert.match(set, flag);
	cookie = set.split(';')[0];
});

test('repeated wrong passwords are throttled', async () => {
	const ip = '198.51.100.99';
	const statuses = [];
	for (let i = 0; i < 6; i += 1) statuses.push((await request('/admin/login', { method: 'POST', form: { password: 'nope' }, ip })).status);
	assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);
	assert.equal((await request('/admin/login', { method: 'POST', form: { password: PASSWORD }, ip })).status, 429);
});

test('overview shows real totals', async () => {
	const r = await get('/admin?range=7');
	assert.equal(r.status, 200, r.text.slice(0, 300));
	const text = plain(r.text);
	for (const expected of ['Total visits 1', 'Unique visitors 1', 'Enquiries 2', 'Resume downloads 1', 'Contact conversion 100.0%', 'LinkedIn 1 1 1', 'Unknown 0 0 1', 'FraudLens 1 1 0 0', '1 failed']) {
		assert.ok(text.includes(expected), `${expected} in: ${text.slice(0, 900)}`);
	}
	const empty = await get('/admin?range=custom&from=2020-01-01&to=2020-01-31');
	assert.match(plain(empty.text), /No project views in this period/);
});

test('list, search and filters', async () => {
	const has = async (query) => {
		const r = await get(`/admin/enquiries${query}`);
		assert.equal(r.status, 200);
		return [r.text.includes(priya.email), r.text.includes(rahul.email)];
	};
	assert.deepEqual(await has(''), [true, true]);
	assert.deepEqual(await has('?q=rahul'), [false, true]);
	assert.deepEqual(await has(`?q=${encodeURIComponent(priya.email)}`), [true, false]);
	assert.deepEqual(await has('?type=Freelance+Project'), [false, true]);
	assert.deepEqual(await has('?status=Completed'), [false, false]);
	assert.deepEqual(await has('?range=custom&from=2020-01-01&to=2020-01-02'), [false, false]);
	// The search term is echoed into the box, so check the result links instead.
	for (const query of ['?q=%25', "?q='%20OR%201=1--"]) assert.doesNotMatch((await get(`/admin/enquiries${query}`)).text, /href="\/admin\/enquiries\/[0-9a-f-]{36}"/);
});

test('detail page shows the enquiry safely, with source and email failure', async () => {
	const r = await get(`/admin/enquiries/${priyaId}`);
	assert.equal(r.status, 200);
	assert.doesNotMatch(r.text, /<script>alert/);
	assert.match(r.text, /&lt;script&gt;/);
	assert.ok(r.text.includes('LinkedIn') && r.text.includes('recipient address was refused'));
	assert.ok(r.text.includes('Delivery is not confirmed'));
	assert.equal((await get(`/admin/enquiries/${randomUUID()}`)).status, 404);
	assert.equal((await get('/admin/enquiries/not-an-id')).status, 404);
});

test('status, category, notes, retry, archive and delete', async () => {
	const path = `/admin/enquiries/${priyaId}`;
	const status = async () => (await db.rows('SELECT status, category FROM enquiries WHERE id = ?', [priyaId]))[0];
	assert.equal((await post(path, { action: 'update', status: 'Shortlisted', category: 'Collaboration' })).status, 303);
	assert.deepEqual([(await status()).status, (await status()).category], ['Shortlisted', 'Collaboration']);
	await post(path, { action: 'update', status: 'Hacked' });
	assert.equal((await status()).status, 'Shortlisted');
	await post(path, { action: 'contacted' });
	assert.equal((await status()).status, 'Contacted');
	await post(path, { action: 'note', note: 'Call on Monday <b>' });
	assert.match((await get(path)).text, /Call on Monday &lt;b&gt;/);
	assert.equal((await post(path, { action: 'archive' }, { headers: { origin: 'https://evil.example' } })).status, 403);

	const [failed] = await db.rows(`SELECT id FROM email_deliveries WHERE enquiry_id = ? AND status = 'failed'`, [priyaId]);
	const before = stub.state.messages.length;
	assert.match((await post(path, { action: 'retry', delivery: String(failed.id) })).headers.get('location'), /done=retried/);
	assert.equal(stub.state.messages.length, before + 1);
	await post(path, { action: 'retry', delivery: String(failed.id) });
	assert.equal(stub.state.messages.length, before + 1, 'an accepted email cannot be sent again');

	await post(path, { action: 'archive' });
	assert.ok(!(await get('/admin/enquiries')).text.includes(priya.email));
	assert.ok((await get('/admin/enquiries?status=Archived')).text.includes(priya.email));

	const remaining = async (table, column) => Number((await db.rows(`SELECT COUNT(*) AS n FROM ${table} WHERE ${column} = ?`, [priyaId]))[0].n);
	await post(path, { action: 'delete' });
	assert.equal(await remaining('enquiries', 'id'), 1, 'needs confirmation');
	await post(path, { action: 'delete', confirm: 'yes' });
	assert.deepEqual(
		[await remaining('enquiries', 'id'), await remaining('email_deliveries', 'enquiry_id'), await remaining('admin_notes', 'enquiry_id')],
		[0, 0, 0],
	);
});

test('signing out clears the session cookie', async () => {
	const r = await post('/admin/logout', {});
	assert.equal(r.status, 303);
	assert.match(r.headers.get('set-cookie'), /admin_session=deleted|Expires=Thu, 01 Jan 1970/i);
});

test('no secrets or server code in public files', () => {
	const root = fileURLToPath(new URL('../../.vercel/output/static', import.meta.url));
	const files = (dir) => readdirSync(dir).flatMap((name) => (statSync(join(dir, name)).isDirectory() ? files(join(dir, name)) : [join(dir, name)]));
	const forbidden = /SMTP_PASSWORD|smtp\.gmail|ADMIN_PASSWORD_HASH|APP_SECRET|CRON_SECRET|DATABASE_AUTH_TOKEN|createTransport|abcdefghijklmnop|email_deliveries/;
	for (const file of files(root)) assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
});
