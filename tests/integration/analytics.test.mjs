import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { loadApp, INBOX } from '../helpers/app.mjs';
import { readMessage } from '../helpers/smtp-stub.mjs';

const app = await loadApp();
const { request, contact, submission, db, stub } = app;
after(app.close);

const visit = (touch) => ({ sessionId: randomUUID(), visitorId: randomUUID(), first: { landingPage: '/', ...touch }, last: { landingPage: '/', ...touch } });
const track = (session, name, extra = {}, options = {}) =>
	request('/api/track', { method: 'POST', json: { id: randomUUID(), name, path: '/', ...session, ...extra }, ...options });
const one = async (sql, args) => (await db.rows(sql, args))[0];

test('sources are recorded from real referrers and campaign tags', async () => {
	for (const [touch, source] of [
		[{ referrerHost: 'linkedin.com' }, 'linkedin'], [{ referrerHost: 'github.com' }, 'github'], [{ referrerHost: 'www.google.com' }, 'google'],
		[{ referrerHost: '' }, 'direct'], [{ internal: true }, 'unknown'], [{ utm_source: 'linkedin', utm_medium: 'social', utm_campaign: 'ios_developer_job_search' }, 'linkedin'],
	]) {
		const s = visit(touch);
		assert.equal((await track(s, 'page_view')).status, 204);
		const row = await one('SELECT * FROM sessions WHERE id = ?', [s.sessionId]);
		assert.equal(row.source, source);
		assert.equal(row.device, 'Mobile');
		if (touch.utm_campaign) assert.deepEqual([row.medium, row.campaign], ['social', 'ios_developer_job_search']);
	}
});

test('project views, résumé downloads and clicks count once per action', async () => {
	const s = visit({ referrerHost: 'linkedin.com' });
	await track(s, 'page_view', { path: '/works/work-01', project: 'work-01' });
	await track(s, 'project_view', { path: '/works/work-01', project: 'work-01' });
	await track(s, 'github_click', { path: '/works/work-01', project: 'work-01', target: 'github.com' });
	for (let i = 0; i < 4; i += 1) await track(s, 'resume_download', { target: '/resume/Sameer-Mahato-Resume.pdf' });
	const id = randomUUID();
	await track(s, 'linkedin_click', { id });
	await track(s, 'linkedin_click', { id, target: 'x.example' });
	const names = (await db.rows('SELECT name, project FROM events WHERE session_id = ? ORDER BY name', [s.sessionId])).map((r) => `${r.name}:${r.project}`);
	assert.deepEqual(names, ['github_click:work-01', 'linkedin_click:', 'page_view:work-01', 'project_view:work-01', 'resume_download:']);
});

test('bad events are refused and personal data is not kept', async () => {
	const s = visit({ utm_campaign: 'person@example.com' });
	for (const [name, extra] of [['made_up', {}], ['contact_form_success', {}], ['page_view', { sessionId: 'abc' }], ['page_view', { path: 'https://evil.example' }]]) {
		assert.equal((await track(s, name, extra)).status, 400, name);
	}
	assert.equal((await track(s, 'page_view', {}, { headers: { origin: 'https://evil.example' } })).status, 403);
	assert.equal((await track(s, 'page_view', {}, { headers: { 'user-agent': 'Googlebot/2.1' } })).status, 204);
	assert.equal(Number((await one('SELECT COUNT(*) AS n FROM sessions WHERE id = ?', [s.sessionId])).n), 0, 'bots are not counted');
	await track(s, 'page_view', { path: '/contact?email=a@b.com', project: 'not-a-project', email: 'a@b.com', message: 'secret' });
	const dump = JSON.stringify([await db.rows('SELECT * FROM events'), await db.rows('SELECT * FROM sessions')]);
	assert.doesNotMatch(dump, /@b\.com|person@|secret|not-a-project|iPhone|203\.0/);
});

test('a conversion is linked to the visit and shown in the owner email', async () => {
	const s = visit({ referrerHost: 'github.com' });
	await track(s, 'page_view');
	await track(s, 'page_view', { path: '/works' });
	await track(s, 'resume_download', { target: '/resume/Sameer-Mahato-Resume.pdf' });
	assert.equal((await contact(submission({ analytics: s }))).status, 200);
	assert.equal(Number((await one(`SELECT COUNT(*) AS n FROM events WHERE session_id = ? AND name = 'contact_form_success'`, [s.sessionId])).n), 1);
	const mail = readMessage(stub.state.messages.find((m) => m.to.includes(INBOX)).raw);
	assert.match(mail.text, /Source: GitHub/);
	assert.match(mail.text, /Pages viewed this session: \/, \/works/);
	assert.match(mail.text, /downloads this session: 1/);
});

test('without consent an enquiry is accepted with an unknown source', async () => {
	const body = submission();
	assert.equal((await contact(body)).status, 200);
	const row = await one('SELECT source, session_id, attribution, device FROM enquiries WHERE email = ?', [body.email]);
	assert.deepEqual([row.source, row.session_id, row.attribution, row.device], ['unknown', null, null, '']);
});

test('broken analytics tables never block an enquiry', async () => {
	await db.rows('DROP TABLE events');
	await db.rows('DROP TABLE sessions');
	const s = visit({ referrerHost: 'linkedin.com' });
	assert.equal((await track(s, 'page_view')).status, 204);
	const before = stub.state.messages.length;
	const response = await contact(submission({ analytics: s }));
	assert.equal(response.status, 200, response.text);
	assert.equal(response.data.confirmation, 'sent');
	assert.equal(stub.state.messages.length, before + 2);
});
