import { test, expect } from './fixtures.mjs';
import { PASSWORD } from '../helpers/app.mjs';

const tracked = (page) => {
	const events = [];
	page.on('request', (r) => r.url().endsWith('/api/track') && events.push(r.postDataJSON().name));
	return events;
};

test.describe('visit statistics', () => {
	test.use({ consent: null });

	test('nothing is recorded until allowed', async ({ page }) => {
		const events = tracked(page);
		await page.goto('/?utm_source=linkedin');
		const prompt = page.getByRole('region', { name: 'Visit statistics' });
		await expect(prompt).toBeVisible();
		expect(events).toEqual([]);
		expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);
		await prompt.getByRole('button', { name: 'Allow' }).click();
		await expect(prompt).toBeHidden();
		await expect.poll(() => events).toContain('page_view');
		await page.goto('/works/work-01');
		await expect.poll(() => events).toContain('project_view');
		await expect(prompt).toBeHidden();
	});

	test('declining is remembered and can be changed', async ({ page }) => {
		const events = tracked(page);
		await page.goto('/');
		await page.getByRole('button', { name: 'No thanks' }).click();
		await page.goto('/about');
		await expect(page.getByRole('region', { name: 'Visit statistics' })).toBeHidden();
		expect(events).toEqual([]);
		await page.goto('/privacy');
		await page.getByRole('button', { name: 'Allow statistics' }).click();
		await expect(page.getByRole('status')).toHaveText('Statistics are on for this browser.');
		await expect.poll(() => events).toContain('page_view');
	});
});

test.describe('dashboard', () => {
	test.use({ allowErrors: ['status of 401'] });

	test('sign in, manage an enquiry, sign out', async ({ page }) => {
		await page.goto('/contact');
		const email = `admin-flow-${Date.now()}@example.com`;
		await page.getByLabel('Your name').fill('Dashboard Test');
		await page.getByLabel('Your email').fill(email);
		await page.locator('textarea').fill(`Please manage this ${email}`);
		await page.getByRole('button', { name: 'Send', exact: true }).click();
		await expect(page.getByRole('heading', { name: 'Message received' })).toBeVisible();

		await page.goto('/admin/enquiries');
		await expect(page).toHaveURL(/\/admin\/login/);
		await page.getByLabel('Password').fill('wrong password here');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByRole('alert')).toHaveText('That password is not correct.');
		await page.getByLabel('Password').fill(PASSWORD);
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page).toHaveURL(/\/admin\/enquiries$/);
		await page.getByLabel('Search name or email').fill(email);
		await page.getByRole('button', { name: 'Apply' }).click();
		await page.getByRole('link', { name: new RegExp(email) }).click();
		await page.getByLabel('Status').selectOption('Shortlisted');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('status')).toHaveText('Saved.');
		await page.getByLabel('New note').fill('Follow up next week');
		await page.getByRole('button', { name: 'Add note' }).click();
		await expect(page.getByText('Follow up next week')).toBeVisible();
		const sideScroll = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
		expect(sideScroll).toBe(0);
		await page.getByRole('button', { name: 'Sign out' }).click();
		await page.goto('/admin');
		await expect(page).toHaveURL(/\/admin\/login/);
	});
});
