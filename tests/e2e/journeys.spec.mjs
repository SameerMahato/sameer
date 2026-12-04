import { test, expect, ROUTES } from './fixtures.mjs';

const nav = (page) => page.getByRole('navigation', { name: 'Primary navigation' });

/** Phones reach Projects and About through the menu; larger screens through the bar. */
async function openPage(page, name) {
	const toggle = nav(page).getByRole('button', { name: 'Open menu' });
	if (await toggle.isVisible()) {
		await toggle.click();
		await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name }).click();
	} else {
		await nav(page).getByRole('link', { name, exact: true }).click();
	}
}

test('header navigation and logo work', async ({ page }) => {
	await page.goto('/');
	await openPage(page, 'Projects');
	await expect(page).toHaveURL(/\/works$/);
	await openPage(page, 'About');
	await expect(page).toHaveURL(/\/about$/);
	await nav(page).getByRole('link', { name: 'Get in touch' }).click();
	await expect(page).toHaveURL(/\/contact$/);
	await nav(page).getByRole('link', { name: 'Sameer Mahato, home' }).click();
	await expect(page).toHaveURL('http://localhost:4400/');
});

test('hero button, project cards and case studies connect', async ({ page }) => {
	await page.goto('/');
	await page.getByRole('link', { name: 'View projects' }).click();
	await expect(page.locator('#projects')).toBeInViewport();
	// The gallery's links are reachable by keyboard.
	await page.locator('.arc-gallery__links a').first().press('Enter');
	await expect(page.getByRole('heading', { level: 1, name: 'FraudLens' })).toBeVisible();
	for (const name of ['HealthSync', 'ExpenseTracker', 'FraudLens']) {
		await page.locator('.case-next a').click();
		await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
	}
	await page.getByRole('link', { name: 'All projects' }).click();
	await expect(page).toHaveURL(/\/works$/);
});

test('every internal link answers and outside links open safely', async ({ page, request }) => {
	const internal = new Set();
	for (const route of ROUTES) {
		await page.goto(route);
		const links = await page.$$eval('a[href]', (all) => all.map((a) => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel })));
		for (const link of links) {
			expect(link.href, route).not.toMatch(/^#?$|example\.com|javascript:/);
			if (link.href.startsWith('/')) internal.add(link.href);
			else if (link.href.startsWith('http')) expect(link.rel, `${route} ${link.href}`).toMatch(/noopener|noreferrer/);
			else if (link.href.startsWith('#')) await expect(page.locator(link.href)).toHaveCount(1);
		}
	}
	for (const href of internal) expect((await request.get(href)).status(), href).toBe(200);
});

test('the resume is a real PDF', async ({ request }) => {
	const response = await request.get('/resume/Sameer-Mahato-Resume.pdf');
	expect(response.headers()['content-type']).toContain('application/pdf');
	expect((await response.body()).subarray(0, 5).toString()).toBe('%PDF-');
});

test.describe('missing pages', () => {
	test.use({ allowErrors: ['status of 404'] });
	test('show a helpful page and lead home', async ({ page }) => {
		const response = await page.goto('/no-such-page');
		expect(response.status()).toBe(404);
		await expect(page.getByRole('heading', { level: 1, name: /Page not found/ })).toBeVisible();
		await page.getByRole('link', { name: 'Go home' }).click();
		await expect(page).toHaveURL('http://localhost:4400/');
	});
});

test('keyboard users can skip to the content', async ({ page, isMobile }) => {
	test.skip(isMobile, 'keyboard journey');
	await page.goto('/about');
	await page.keyboard.press('Tab');
	await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/#content$/);
});

test('search engine files are served', async ({ request, page }) => {
	const robots = await (await request.get('/robots.txt')).text();
	expect(robots).toContain('Disallow: /api/');
	expect(robots).toContain('Sitemap: https://portfolio.example/sitemap.xml');
	const sitemap = await (await request.get('/sitemap.xml')).text();
	for (const route of ROUTES) expect(sitemap).toContain(`<loc>https://portfolio.example${route}</loc>`);
	const titles = new Set();
	for (const route of ROUTES) {
		await page.goto(route);
		titles.add(await page.title());
		await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`^https://portfolio\\.example${route}/?$`));
		await expect(page.locator('meta[name=description]')).toHaveAttribute('content', /.{40,}/);
		await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', 'https://portfolio.example/og-image.jpg');
	}
	expect(titles.size).toBe(ROUTES.length);
});

test.describe('the call-to-action animation', () => {
	test('loads and draws on a mouse device', async ({ page, isMobile }) => {
		test.skip(isMobile, 'pointer effect');
		const library = page.waitForRequest(/gsap/);
		await page.goto('/');
		await library;
		const section = page.locator('.cta');
		await section.scrollIntoViewIfNeeded();
		await page.waitForLoadState('networkidle');
		const box = await section.boundingBox();
		await expect(async () => {
			await page.mouse.move(box.x + 100 + Math.random() * 600, box.y + 120 + Math.random() * 200);
			await page.mouse.move(box.x + 700, box.y + 300);
			expect(await page.locator('.cta__trail-item').count()).toBeGreaterThan(0);
		}).toPass();
	});
	test('is not downloaded when reduced motion is requested', async ({ page }) => {
		const scripts = [];
		page.on('request', (r) => r.resourceType() === 'script' && scripts.push(r.url()));
		await page.emulateMedia({ reducedMotion: 'reduce' });
		await page.goto('/', { waitUntil: 'networkidle' });
		expect(scripts.filter((url) => /gsap/i.test(url))).toEqual([]);
	});
});
