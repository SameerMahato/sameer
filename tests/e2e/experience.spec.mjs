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
		for (const name of ['Home', 'Projects', 'About', 'Contact', 'Resume']) await expect(menu.getByRole('link', { name })).toBeVisible();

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

	test('a tucked-away bar is invisible, and returns for the keyboard', async ({ page }) => {
		await page.goto('/about');
		await page.evaluate(() => window.scrollTo({ top: 400, behavior: 'instant' }));
		await expect(bar(page)).toHaveClass(/is-stuck/);
		await page.evaluate(() => window.scrollTo({ top: 900, behavior: 'instant' }));
		await expect(bar(page)).toHaveCSS('opacity', '0');
		await bar(page).getByRole('link', { name: 'Get in touch' }).focus();
		await expect(bar(page)).toHaveCSS('opacity', '1');
		await expect(bar(page).getByRole('link', { name: 'Get in touch' })).toBeInViewport();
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

test.describe('project gallery', () => {
	const open = async (page) => {
		await page.goto('/');
		await page.locator('#projects').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
		await expect(page.locator('[data-gallery] canvas')).toBeVisible();
	};

	test('takes the place of the cards and links to every case study', async ({ page }) => {
		await open(page);
		await expect(page.locator('.showcase')).toBeHidden();
		const links = page.locator('.arc-gallery__links a');
		await expect(links).toHaveCount(3);
		expect(await links.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual(['/works/work-01', '/works/work-02', '/works/work-03']);
		await links.first().focus();
		expect((await links.first().boundingBox()).width, 'a focused link shows itself').toBeGreaterThan(100);
	});

	test('a click on a panel opens its case study', async ({ page }) => {
		await open(page);
		await page.waitForTimeout(2200); // the panels wipe in first
		const box = await page.locator('[data-gallery] canvas').boundingBox();
		await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.575);
		await expect(page).toHaveURL(/\/works\/work-0[123]$/);
	});

	test('scrolling over it still scrolls the page', async ({ page, isMobile }) => {
		test.skip(isMobile, 'mouse wheel');
		await open(page);
		await page.mouse.move(700, 600);
		const before = await page.evaluate(() => window.scrollY);
		await page.mouse.wheel(0, 700);
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 500);
	});

	const scrollThrough = (page, part) =>
		page.evaluate((fraction) => {
			const gallery = document.querySelector('[data-gallery]');
			const top = window.scrollY + gallery.getBoundingClientRect().top;
			window.scrollTo({ top: top + fraction * (gallery.offsetHeight - window.innerHeight), behavior: 'instant' });
		}, part);
	const screen = (page) => page.locator('[data-gallery] canvas').locator('..');

	test('stays on screen until every project has passed, then lets the page continue', async ({ page }) => {
		await open(page);
		for (const [part, project] of [[0, '0'], [0.5, '1'], [1, '2']]) {
			await scrollThrough(page, part);
			await expect(screen(page)).toHaveAttribute('data-at', project);
			expect(Math.abs((await screen(page).boundingBox()).y), 'the screen stays pinned').toBeLessThan(2);
			await expect(page.locator('#education')).not.toBeInViewport();
		}
		await page.locator('#education').evaluate((section) => section.scrollIntoView({ behavior: 'instant' }));
		await expect(page.locator('#education')).toBeInViewport();
	});

	test('dragging sideways moves through the projects', async ({ page, isMobile }) => {
		test.skip(isMobile, 'mouse drag');
		await open(page);
		const before = await page.evaluate(() => window.scrollY);
		await page.mouse.move(1000, 600);
		await page.mouse.down();
		await page.mouse.move(400, 600, { steps: 8 });
		await page.mouse.up();
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 200);
		await expect(page).toHaveURL(/\/$/); // a drag is not a click
	});

	test('"View projects" lands on the first project', async ({ page }) => {
		await page.goto('/');
		await page.getByRole('link', { name: 'View projects' }).click();
		await expect(screen(page)).toHaveAttribute('data-at', '0');
		await expect.poll(async () => Math.abs((await screen(page).boundingBox()).y)).toBeLessThan(4);
	});

	test('the cards return if the graphics context is lost', async ({ page }) => {
		await open(page);
		await page.locator('[data-gallery] canvas').evaluate((canvas) => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
		await expect(page.locator('.project-card--feature')).toBeVisible();
	});

	test.describe('with reduced motion', () => {
		test.use({ reducedMotion: 'reduce' });

		test('keeps the static cards', async ({ page }) => {
			await page.goto('/');
			await expect(page.locator('.project-card--feature')).toBeVisible();
			await expect(page.locator('[data-gallery] canvas')).toHaveCount(0);
		});
	});
});

test('the statistics question never covers the open menu', async ({ browser, isMobile }) => {
	test.skip(!isMobile, 'phones only');
	// A first visit: no choice saved yet, so the question is showing.
	const context = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, baseURL: 'http://localhost:4400' });
	const page = await context.newPage();
	await page.goto('/about');
	const question = page.getByRole('region', { name: 'Visit statistics' });
	await expect(question).toBeVisible();
	await page.getByRole('button', { name: 'Open menu' }).click();
	await expect(question).toBeHidden();
	await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'GitHub' }).click({ trial: true });
	await page.keyboard.press('Escape');
	await expect(question).toBeVisible();
	await context.close();
});

test.describe('career journey', () => {
	test('shows every step in order, between the projects and the contact invitation', async ({ page }) => {
		await page.goto('/');
		const order = await page.evaluate(() => {
			const top = (selector) => document.querySelector(selector).getBoundingClientRect().top + window.scrollY;
			return ['.site-header', '.about', '#toolkit', '#projects', '#education', '.site-footer'].map(top);
		});
		expect(order).toEqual([...order].sort((a, b) => a - b));
		const journey = page.locator('#education');
		await journey.scrollIntoViewIfNeeded();
		await expect(journey.getByRole('heading', { level: 2 })).toHaveText(/Career\s*Journey/);
		const titles = journey.getByRole('heading', { level: 3 });
		await expect(titles).toHaveText(['iOS Developer', 'B.Tech, Computer Science & Engineering', 'Intermediate (12th)']);
		await expect(journey.getByText('Krescent IT Labs Pvt. Ltd.')).toBeVisible();
		await titles.last().evaluate((title) => title.scrollIntoView({ block: 'center', behavior: 'instant' }));
		await expect.poll(() => titles.last().evaluate((title) => Number(getComputedStyle(title.closest('li > div')).opacity))).toBeGreaterThan(0.95);
	});

	test.describe('without scripts', () => {
		test.use({ javaScriptEnabled: false });

		test('is still readable', async ({ page }) => {
			await page.goto('/');
			await expect(page.getByRole('heading', { level: 3, name: 'B.Tech, Computer Science & Engineering' })).toBeVisible();
		});
	});
});

test('the cursor ring stops redrawing once it has caught up', async ({ page, isMobile }) => {
	test.skip(isMobile, 'mouse only');
	await page.addInitScript(() => {
		window.__frames = 0;
		const request = window.requestAnimationFrame.bind(window);
		window.requestAnimationFrame = (callback) => request((time) => ((window.__frames += 1), callback(time)));
	});
	await page.goto('/privacy');
	await page.mouse.move(300, 300);
	await page.mouse.move(520, 420);
	await page.waitForTimeout(1500);
	const before = await page.evaluate(() => window.__frames);
	await page.waitForTimeout(1000);
	expect((await page.evaluate(() => window.__frames)) - before).toBeLessThan(5);
});

test('printing shows every section, scrolled to or not', async ({ page }) => {
	for (const route of ['/', '/about']) {
		await page.goto(route);
		await page.emulateMedia({ media: 'print' });
		await expect
			.poll(() => page.$$eval('[data-reveal], #education li > div', (items) => items.filter((item) => item.offsetParent && Number(getComputedStyle(item).opacity) < 1).length), { message: route })
			.toBe(0);
		await page.emulateMedia({ media: 'screen' });
	}
});

test('the last career step is readable once it is on screen', async ({ page }) => {
	await page.goto('/');
	const last = page.locator('#education li').last();
	await last.scrollIntoViewIfNeeded();
	await page.locator('#education h3').last().evaluate((title) => title.scrollIntoView({ block: 'center', behavior: 'instant' }));
	await expect.poll(() => last.locator('> div').last().evaluate((box) => Number(getComputedStyle(box).opacity))).toBeGreaterThan(0.99);
});
