import AxeBuilder from '@axe-core/playwright';
import { test, expect, ROUTES } from './fixtures.mjs';

const WIDTHS = [320, 360, 375, 390, 414, 430, 480, 600, 768, 834, 912, 1024, 1280, 1366, 1440, 1600, 1920];

test.describe('layout at every width', () => {
	test.skip(({ isMobile }) => isMobile, 'widths are set by the test itself');
	for (const route of ROUTES) {
		test(route, async ({ page }) => {
			for (const width of WIDTHS) {
				await page.setViewportSize({ width, height: width < 700 ? 800 : 900 });
				await page.goto(route);
				await page.evaluate(async () => {
					for (const image of document.images) image.loading = 'eager';
					await Promise.all([...document.images].map((image) => image.decode().catch(() => {})));
				});
				const report = await page.evaluate(() => {
					const root = document.documentElement;
					const logo = document.querySelector('.site-header__logo');
					return {
						sideScroll: root.scrollWidth - root.clientWidth,
						broken: [...document.images].filter((image) => !image.naturalWidth).map((image) => image.src),
						logoCut: logo ? logo.scrollWidth - logo.clientWidth : 0,
						headings: document.querySelectorAll('h1').length,
						// The navigation keeps its breathing room instead of touching the top edge.
						navAtEdge: document.querySelector('.site-header__cta').getBoundingClientRect().top < 16,
						// Folder listings show every line in full.
						listingCut: [...document.querySelectorAll('.case-structure')].reduce((sum, box) => sum + box.scrollWidth - box.clientWidth, 0),
					};
				});
				expect(report, `${route} at ${width}px`).toEqual({ sideScroll: 0, broken: [], logoCut: 0, headings: 1, navAtEdge: false, listingCut: 0 });
				const bar = page.getByRole('navigation', { name: 'Primary navigation' });
				if (width <= 700) {
					// Phones: name, call to action and a menu button share one row.
					await expect(bar.getByRole('link', { name: 'Get in touch' }), `Get in touch at ${width}px`).toBeVisible();
					await expect(bar.getByRole('button', { name: 'Open menu' }), `menu button at ${width}px`).toBeVisible();
				} else {
					for (const name of ['Projects', 'About', 'Resume', 'Get in touch']) {
						await expect(bar.getByRole('link', { name, exact: true }), `${name} at ${width}px`).toBeVisible();
					}
				}
			}
		});
	}
});

test('principle cards line up and keep a gap under each title', async ({ page, isMobile }) => {
	test.skip(isMobile, 'widths are set by the test itself');
	for (const width of WIDTHS) {
		await page.setViewportSize({ width, height: 900 });
		await page.goto('/about');
		await page.evaluate(() => document.fonts.ready);
		const cards = await page.locator('.about-process__card').evaluateAll((elements) =>
			elements.map((card) => {
				const box = (selector) => card.querySelector(selector).getBoundingClientRect();
				const description = card.querySelector('.about-process__description');
				const textTop = box('.about-process__description').top + parseFloat(getComputedStyle(description).paddingTop);
				return { height: Math.round(box('.about-process__outline').height), gap: textTop - box('h3').bottom };
			}),
		);
		for (const card of cards) expect(card.gap, `gap under a title at ${width}px`).toBeGreaterThanOrEqual(12);
		// Side by side on desktop, so the outlines should be equally tall.
		if (width > 960) expect(new Set(cards.map((card) => card.height)).size, `outline heights at ${width}px`).toBe(1);
	}
});

test.describe('accessibility', () => {
	for (const route of [...ROUTES, '/missing-page', '/admin/login']) {
		test(`no automated WCAG violations on ${route}`, async ({ page }) => {
			await page.goto(route);
			// Entrance animations briefly fade text in; check the settled page, as visitors see it.
			await page.evaluate(() =>
				Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
			);
			const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
			expect(results.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
		});
		test.use({ allowErrors: ['status of 404'] });
	}
});
