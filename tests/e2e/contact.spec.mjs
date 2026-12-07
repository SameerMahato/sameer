import { test, expect } from './fixtures.mjs';

const fields = (page) => ({
	name: page.getByLabel('Your name'),
	email: page.getByLabel('Your email'),
	message: page.getByLabel('Message', { exact: false }).and(page.locator('textarea')),
	send: page.getByRole('button', { name: 'Send', exact: true }),
});

async function fill(page, email = `e2e-${Math.random().toString(36).slice(2, 8)}@example.com`) {
	const f = fields(page);
	await f.name.fill('Test Visitor');
	await f.email.fill(email);
	await f.message.fill(`Hello from a browser test ${email}`);
	return f;
}

const countRequests = (page) => {
	const sent = [];
	page.on('request', (r) => r.url().endsWith('/api/contact') && sent.push(r));
	return sent;
};

test('empty and invalid input is stopped before sending', async ({ page }) => {
	await page.goto('/contact');
	const sent = countRequests(page);
	const f = fields(page);
	await f.send.click();
	expect(await f.name.evaluate((el) => el.validity.valueMissing)).toBe(true);
	await f.name.fill('Test');
	await f.email.fill('not-an-email');
	await f.message.fill('Hi');
	await f.send.click();
	expect(await f.email.evaluate((el) => el.validity.typeMismatch)).toBe(true);
	await f.email.fill('a@example.com');
	await f.message.fill('    ');
	await f.send.click();
	expect(await f.message.evaluate((el) => el.validationMessage)).toBeTruthy();
	expect(sent).toHaveLength(0);
});

test('a message is delivered once and the form can be reused', async ({ page }) => {
	await page.goto('/contact');
	const sent = countRequests(page);
	const f = await fill(page);
	await f.send.dblclick();
	await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();
	await expect(page.locator('[data-message-done-text]')).toHaveText('Thanks for reaching out.');
	expect(sent).toHaveLength(1);
	await page.getByRole('button', { name: 'Send another' }).click();
	await expect(f.name).toBeFocused();
	await expect(f.message).toHaveValue('');
});

test('a message can be sent with the keyboard only', async ({ page, isMobile }) => {
	test.skip(isMobile, 'keyboard journey');
	await page.goto('/contact');
	await page.getByLabel('Your name').focus();
	await page.keyboard.type('Keyboard User');
	await page.keyboard.press('Tab');
	await page.keyboard.type('keyboard@example.com');
	await page.keyboard.press('Tab');
	await page.keyboard.type('Sent without a mouse.');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();
});

test.describe('failures', () => {
	// These tests cause the errors on purpose.
	test.use({ allowErrors: ['status of 502', 'status of 429', 'ERR_FAILED', 'request failed'] });

	test('server and network errors keep the text and offer email', async ({ page }) => {
		await page.goto('/contact');
		const f = await fill(page);
		await page.route('**/api/contact', (route) => route.fulfill({ status: 502, json: { ok: false, error: 'Your message could not be sent.' } }));
		await f.send.click();
		await expect(page.getByRole('status').filter({ hasText: 'could not be sent' })).toBeVisible();
		await expect(page.locator('[data-message-status] a')).toHaveAttribute('href', /^mailto:/);
		await expect(f.message).not.toHaveValue('');
		await page.unroute('**/api/contact');
		await page.route('**/api/contact', (route) => route.abort('failed'));
		await f.send.click();
		await expect(page.getByRole('status').filter({ hasText: 'Check your connection' })).toBeVisible();
		await expect(f.send).toHaveAttribute('aria-disabled', 'false');
		await page.unroute('**/api/contact');
		await f.send.click();
		await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();
	});

	test('too many messages are refused politely', async ({ page }) => {
		await page.goto('/contact');
		for (let i = 0; i < 5; i += 1) {
			await (await fill(page)).send.click();
			await page.getByRole('button', { name: 'Send another' }).click();
		}
		await (await fill(page)).send.click();
		await expect(page.getByRole('status').filter({ hasText: 'Too many messages' })).toBeVisible();
	});
});
