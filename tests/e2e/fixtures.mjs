import { test as base, expect } from '@playwright/test';

export const ROUTES = ['/', '/works', '/works/work-01', '/works/work-02', '/works/work-03', '/about', '/contact', '/privacy', '/licenses'];

let visitor = 0;

/**
 * Every test gets its own visitor address (so rate limits do not collide), statistics declined
 * unless the test asks otherwise, and fails on unexpected console errors or failed requests.
 */
export const test = base.extend({
	consent: ['denied', { option: true }],
	allowErrors: [[], { option: true }],
	page: async ({ page, context, consent, allowErrors }, use, info) => {
		visitor += 1;
		await context.setExtraHTTPHeaders({ 'x-test-ip': `198.51.${info.workerIndex}.${visitor}` });
		if (consent) {
			await context.addInitScript((value) => {
				if (!sessionStorage.getItem('test-ready')) {
					localStorage.setItem('analytics-consent', JSON.stringify(value));
					sessionStorage.setItem('test-ready', '1');
				}
			}, consent);
		}
		const problems = [];
		page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
		page.on('console', (message) => message.type() === 'error' && problems.push(`console: ${message.text()} ${message.location().url}`));
		page.on('requestfailed', (request) => {
			// Navigating away cancels requests that are still in flight; that is not a failure.
			if (request.failure()?.errorText !== 'net::ERR_ABORTED') problems.push(`request failed: ${request.url()}`);
		});
		await use(page);
		expect(problems.filter((p) => !allowErrors.some((allowed) => p.includes(allowed)))).toEqual([]);
	},
});
export { expect };
