import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTouch } from '../src/lib/attribution.ts';
import { categoryFor, replySubject, validateContact } from '../src/lib/contact.ts';
import { createSession, hashPassword, isValidSession, verifyPassword } from '../src/lib/auth.ts';
import { parseRange } from '../src/lib/range.ts';
import { errorCategory, MAX_ATTEMPTS, nextStep } from '../src/server/delivery-policy.ts';
import { ownerEmail, removeLinks, visitorEmail } from '../src/server/email/templates.ts';

const touch = (referrerHost, extra = {}) => resolveTouch({ referrerHost, landingPage: '/', ...extra }, 'portfolio.test');

test('sources come from the referrer', () => {
	const cases = {
		'www.linkedin.com': 'linkedin', 'lnkd.in': 'linkedin', 'com.linkedin.android': 'linkedin', 'github.com': 'github',
		'www.google.com': 'google', 'google.co.in': 'google', 'mail.google.com': 'email', 'bing.com': 'bing', 'l.instagram.com': 'instagram',
		'm.facebook.com': 'facebook', 't.co': 'x', 'old.reddit.com': 'reddit', 'naukri.com': 'job_portal', 'in.indeed.com': 'job_portal',
		'wellfound.com': 'job_portal', 'someblog.dev': 'referral', 'notgoogle.com.evil.net': 'referral', 'fakelinkedin.com': 'referral',
	};
	for (const [host, expected] of Object.entries(cases)) assert.equal(touch(host).source, expected, host);
});

test('direct, internal and unknown are different things', () => {
	assert.equal(touch('').source, 'direct');
	assert.equal(touch('portfolio.test').source, 'direct', 'own host is not a referral');
	assert.equal(touch('', { internal: true }).source, 'unknown');
	assert.equal(resolveTouch(undefined), null);
	assert.equal(resolveTouch({ referrerHost: 'github.com' }), null, 'no landing page, nothing captured');
});

test('UTM tags win and are cleaned', () => {
	const t = touch('google.com', { utm_source: 'LinkedIn', utm_medium: 'social', utm_campaign: 'ios_developer_job_search', utm_content: 'post-1', utm_term: 'swift' });
	assert.deepEqual([t.source, t.medium, t.campaign, t.content, t.term], ['linkedin', 'social', 'ios_developer_job_search', 'post-1', 'swift']);
	assert.equal(touch('', { utm_campaign: 'someone@example.com' }).campaign, '', 'email addresses are dropped');
	assert.equal(touch('', { utm_medium: 'email' }).source, 'email');
	assert.equal(touch('', { landingPage: '/contact?email=a@b.com#x' }).landingPage, '/contact');
});

test('contact validation', () => {
	const good = { name: ' Priya  Sharma ', email: 'priya@example.com', type: 'Job Opportunity', subject: '', message: 'Hi' };
	assert.equal(validateContact(good).value.name, 'Priya Sharma');
	for (const [field, value] of [
		['name', ''], ['name', 'x'.repeat(61)], ['name', 'Win money http://bad.example'], ['name', 'visit bad.com now'],
		['email', 'nope'], ['email', 'a@b.com\r\nBcc: x@y.com'], ['email', 'a@b.com,c@d.com'], ['type', 'Spam'],
		['subject', 'x'.repeat(121)], ['message', '   '], ['message', 'x'.repeat(1001)], ['message', ['a']],
	]) {
		const result = validateContact({ ...good, [field]: value });
		assert.equal(result.ok, false, `${field}: ${String(value).slice(0, 30)}`);
		assert.equal(result.field, field);
	}
	assert.equal(validateContact({ ...good, subject: 'a\r\nBcc: x@y.com' }).value.subject.includes('\n'), false);
	const plain = validateContact({ name: 'Priya', email: 'priya@example.com', message: 'Hi' });
	assert.deepEqual([plain.ok, plain.value.type, plain.value.subject], [true, 'General Enquiry', '']);
	assert.equal(categoryFor('General Enquiry'), 'Other');
	assert.equal(replySubject('', 'General Enquiry'), 'Re: your enquiry');
	assert.equal(replySubject('Hello', 'General Enquiry'), 'Re: Hello');
	assert.equal(categoryFor('iOS Development'), 'Development enquiry');
	assert.equal(categoryFor('Job Opportunity'), 'Job');
});

test('passwords and sessions', () => {
	const hash = hashPassword('correct horse battery');
	assert.ok(!hash.includes('$') && !hash.includes('correct'));
	assert.equal(verifyPassword('correct horse battery', hash), true);
	assert.equal(verifyPassword('wrong', hash), false);
	assert.equal(verifyPassword('x', 'plaintext'), false);
	const token = createSession('key', 1000);
	assert.equal(isValidSession(token, 'key', 2000), true);
	assert.equal(isValidSession(token, 'other', 2000), false);
	assert.equal(isValidSession(token, 'key', 1000 + 13 * 3600_000), false, 'expired');
	assert.equal(isValidSession(token.replace(/^\d+/, '9999999999999'), 'key', 2000), false, 'tampered');
	assert.equal(isValidSession('', 'key'), false);
});

test('date ranges use India time', () => {
	const now = Date.parse('2026-11-29T01:00:00+05:30');
	const week = parseRange(new URLSearchParams('range=7'), now);
	assert.equal(week.fromDay, '2026-11-23');
	assert.equal(week.toDay, '2026-11-29');
	const custom = parseRange(new URLSearchParams('range=custom&from=2026-11-10&to=2026-11-01'), now);
	assert.deepEqual([custom.fromDay, custom.toDay], ['2026-11-01', '2026-11-10']);
	assert.equal(parseRange(new URLSearchParams('range=custom&from=bad'), now).key, '30');
	assert.equal(parseRange(new URLSearchParams('range=999'), now).key, '30');
});

test('retry policy', () => {
	assert.equal(errorCategory({ code: 'EAUTH', responseCode: 535 }), 'authentication');
	assert.equal(errorCategory({ code: 'EENVELOPE', responseCode: 550 }), 'recipient_rejected');
	assert.equal(errorCategory({ code: 'EENVELOPE', responseCode: 450 }), 'temporary');
	assert.equal(errorCategory({ code: 'ETIMEDOUT' }), 'timeout');
	assert.equal(nextStep('recipient_rejected', 1, 0).status, 'failed');
	assert.equal(nextStep('temporary', 1, 0).status, 'retrying');
	assert.equal(nextStep('temporary', 1, 0).nextAttemptAt, 300_000);
	assert.equal(nextStep('temporary', MAX_ATTEMPTS, 0).status, 'failed');
});

const enquiry = { id: '3f9a1c2e-1111-4222-8333-444455556666', createdAt: Date.parse('2026-11-29T12:34:00+05:30'), name: 'Priya Sharma', email: 'priya@example.com', subject: '', type: 'Job Opportunity', message: '<script>alert(1)</script> see https://phish.example/x and bad.com' };

test('visitor email is personal, never repeats the visitor message and promises no reply time', () => {
	const email = visitorEmail(enquiry, { siteUrl: 'https://portfolio.test', contactEmail: 'me@example.com' });
	assert.equal(email.subject, 'Thanks for reaching out, Priya!');
	for (const part of [email.html, email.text]) {
		assert.doesNotMatch(part, /phish\.example|bad\.com/);
		assert.doesNotMatch(part, /alert\(1\)/);
		assert.match(part, /iOS (&#38;|&) Flutter Developer/);
		assert.match(part, /linkedin\.com\/in\/sameer3131/);
		assert.doesNotMatch(part, /within \d|24 hours|Devendra/i);
	}
	assert.doesNotMatch(email.html, /<script/);
	const freelance = visitorEmail({ ...enquiry, type: 'Freelance Project' }, { siteUrl: '', contactEmail: 'me@example.com' });
	assert.match(freelance.text, /Thanks for sharing your project!/);
	const standard = visitorEmail({ ...enquiry, type: 'Other' }, { siteUrl: '', contactEmail: 'me@example.com' });
	assert.match(standard.text, /I've successfully received your message and appreciate your interest/);
	assert.equal(removeLinks('node.js is fine'), 'node.js is fine');
});

test('the status bar shows the real time the message arrived', () => {
	const shown = (html) =>
		[...html.matchAll(/cid:(digit\d|colon)@portfolio/g)].map((m) => (m[1] === 'colon' ? ':' : m[1].slice(5))).join('');
	for (const [at, expected] of [['2026-11-29T12:34:00+05:30', '12:34'], ['2026-12-01T23:07:00+05:30', '11:07'], ['2026-12-02T00:05:00+05:30', '12:05'], ['2026-12-02T09:41:00+05:30', '9:41']]) {
		const one = { ...enquiry, createdAt: Date.parse(at) };
		assert.equal(shown(visitorEmail(one, { siteUrl: '', contactEmail: 'me@example.com' }).html), expected, at);
		assert.equal(shown(ownerEmail(one, {}, { siteUrl: '', hasDashboard: false }).html), expected, at);
	}
});

test('owner email shows only known facts', () => {
	const bare = ownerEmail(enquiry, { attribution: null }, { siteUrl: '', hasDashboard: false });
	assert.equal(bare.subject, 'New Portfolio Enquiry | Priya Sharma | Job Opportunity');
	assert.match(bare.text, /Source: Unknown/);
	for (const absent of ['Campaign:', 'Landing page:', 'Device:', 'Pages viewed', 'downloads', 'Subject:', 'Open in Dashboard', 'Open LinkedIn']) {
		assert.ok(!bare.text.includes(absent), absent);
	}
	assert.match(bare.text, /Reply to Visitor: mailto:priya@example\.com\?subject=/);
	const last = touch('linkedin.com', { utm_campaign: 'spring' });
	const full = ownerEmail(enquiry, { attribution: { first: touch('google.com'), last }, device: 'Mobile', pages: ['/', '/works'], resumeDownloads: 2 }, { siteUrl: 'https://portfolio.test', hasDashboard: true });
	for (const expected of ['Source: LinkedIn', 'Campaign: spring', 'First visit came from: Google', 'Device: Mobile', '/, /works', 'downloads this session: 2', '/admin/enquiries/', 'Open LinkedIn']) {
		assert.ok(full.text.includes(expected), expected);
	}
	assert.doesNotMatch(full.html, /<script/);
});
