import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { loadApp, INBOX } from '../helpers/app.mjs';

// A database path that cannot be created, and no dashboard settings.
const app = await loadApp({ DATABASE_URL: 'file:/dev/null/missing.db', ADMIN_PASSWORD_HASH: null, CRON_SECRET: null });
after(app.close);

test('without a database the owner is emailed and the visitor still gets a confirmation', async () => {
	const response = await app.contact();
	assert.equal(response.status, 200, response.text);
	assert.equal(response.data.confirmation, 'unavailable');
	const recipients = app.stub.state.messages.map((m) => m.to[0]);
	assert.equal(recipients.length, 2);
	assert.equal(recipients[0], INBOX);
	assert.notEqual(recipients[1], INBOX);
});

test('without database and working email the visitor is told it failed', async () => {
	app.stub.state.failAuth = true;
	const response = await app.contact();
	assert.equal(response.status, 502);
	assert.deepEqual(response.data, { ok: false, error: 'Your message could not be sent.' });
	app.stub.state.failAuth = false;
});

test('tracking, dashboard and job fail safely when not configured', async () => {
	assert.ok((await app.request('/api/track', { method: 'POST', json: {} })).status < 500);
	assert.equal((await app.request('/admin')).status, 503);
	assert.equal((await app.request('/admin/login')).status, 503);
	assert.equal((await app.request('/api/cron/maintenance')).status, 503);
});
