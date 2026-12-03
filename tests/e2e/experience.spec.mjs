import { test, expect } from './fixtures.mjs';

const bar = (page) => page.locator('.site-header__bar');

test.describe('mobile menu', () => {
	test.skip(({ isMobile }) => !isMobile, 'phones only');

	test('opens, closes with Escape, keeps focus inside and navigates', async ({ page }) => {
		await page.goto('/');
		const toggle = page.getByRole('button', { name: 'Open menu' });
		const menu = page.getByRole('navigation', { name: 'Menu' });
		await expect(menu).toBeHidden();
		await toggle.click();
		await expect(menu).toBeVisible();
		await expect(page.getByRole('button', { name: 'Close menu' })).toHaveAttribute('aria-expanded', 'true');
		for (const name of ['Home', 'Projects', 'About', 'Contact', 'Résumé']) await expect(menu.getByRole('link', { name })).toBeVisible();

		// Tab never leaves the menu and its button.
		for (let press = 0; press < 12; press += 1) {
			await page.keyboard.press('Tab');
			const inside = await page.evaluate(() => {
				const active = document.activeElement;
				return !!active && (!!active.closest('.site-menu') || active.classList.contains('site-menu-toggle'));
			});
			expect(inside, `focus after ${press + 1} Tab presses`).toBe(true);
		}

		await page.keyboard.press('Escape');
		await expect(menu).toBeHidden();
		await expect(toggle).toBeFocused();

		await toggle.click();
		await menu.getByRole('link', { name: 'About' }).click();
		await expect(page).toHaveURL(/\/about$/);
		await expect(page.locator('html')).not.toHaveClass(/menu-open/);
	});

	test('the menu button never covers the call to action', async ({ page }) => {
		await page.goto('/');
		const cta = await nav(page).getByRole('link', { name: 'Get in touch' }).boundingBox();
		const button = await nav(page).getByRole('button', { name: 'Open menu' }).boundingBox();
		expect(cta.x + cta.width).toBeLessThanOrEqual(button.x);
	});
});

const nav = (page) => page.getByRole('navigation', { name: 'Primary navigation' });

test.describe('floating navigation and section hints', () => {
	test.skip(({ isMobile }) => isMobile, 'desktop only');

	test('floats after scrolling, hides going down, returns going up', async ({ page }) => {
		await page.goto('/');
		await expect(bar(page)).not.toHaveClass(/is-stuck/);
		await page.evaluate(() => window.scrollTo({ top: 1400, behavior: 'instant' }));
		await expect(bar(page)).toHaveClass(/is-stuck/);
		await page.evaluate(() => window.scrollTo({ top: 1000, behavior: 'instant' }));
		await expect(bar(page)).not.toHaveClass(/is-hidden/);
		await expect(bar(page).getByRole('link', { name: 'Get in touch' })).toBeInViewport();
		await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
		await expect(bar(page)).not.toHaveClass(/is-stuck/);
	});

	test('the page does not jump when the bar floats', async ({ page }) => {
		await page.goto('/');
		const before = await page.locator('.site-header__hero').boundingBox();
		await page.evaluate(() => window.scrollTo({ top: 300, behavior: 'instant' }));
		await expect(bar(page)).toHaveClass(/is-stuck/);
		const after = await page.locator('.site-header__hero').boundingBox();
		expect(Math.round(before.y - after.y)).toBe(300);
	});

	test('the current page and section are marked in the navigation', async ({ page }) => {
		await page.goto('/works');
		await expect(nav(page).getByRole('link', { name: 'Projects' })).toHaveAttribute('aria-current', 'page');
		await page.goto('/');
		await page.locator('#projects').evaluate((section) => section.scrollIntoView({ block: 'center', behavior: 'instant' }));
		await expect(nav(page).getByRole('link', { name: 'Projects' })).toHaveAttribute('data-active', '');
	});
});

test.describe('pointer effects', () => {
	test('a cursor ring follows a mouse only', async ({ page, isMobile }) => {
		await page.goto('/');
		await page.mouse.move(300, 300);
		await page.mouse.move(420, 360);
		if (isMobile) await expect(page.locator('.cursor')).toHaveCount(0);
		else await expect(page.locator('.cursor.is-visible')).toHaveCount(1);
	});
});

test.describe('reduced motion', () => {
	test.use({ reducedMotion: 'reduce' });

	test('shows everything at once and adds no cursor', async ({ page }) => {
		await page.goto('/');
		await page.mouse.move(300, 300);
		await expect(page.locator('.cursor')).toHaveCount(0);
		const hidden = await page.$$eval('[data-reveal]', (items) => items.filter((item) => getComputedStyle(item).opacity !== '1').length);
		expect(hidden).toBe(0);
	});
});

test.describe('without scripts', () => {
	test.use({ javaScriptEnabled: false });

	test('content and navigation stay usable', async ({ page }) => {
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page.locator('.project-card--feature')).toBeVisible();
		await expect(nav(page).getByRole('link', { name: 'Projects' })).toBeVisible();
		await expect(nav(page).getByRole('button', { name: 'Open menu' })).toBeHidden();
	});
});

test('scroll reveals show every section once you reach it', async ({ page }) => {
	await page.goto('/');
	await page.locator('.languages').scrollIntoViewIfNeeded();
	await expect(page.locator('.languages')).toHaveClass(/is-in/);
	await expect(page.locator('.languages')).toHaveCSS('opacity', '1');
});
