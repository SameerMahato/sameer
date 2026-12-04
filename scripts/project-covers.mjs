/**
 * Draws the project cover images used by the gallery, from the real app screenshots.
 * Run: node scripts/project-covers.mjs   (needs installed Google Chrome)
 */
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';

const root = new URL('../public/images/projects/', import.meta.url);
const data = (path) => `data:image/webp;base64,${readFileSync(new URL(`${path}.webp`, root)).toString('base64')}`;

const covers = [
	{ slug: 'fraudlens', base: '#5b55e0', deep: '#3f39b8', accent: '#d4f06d', screens: ['screenshot-result', 'home', 'message-high-risk'] },
	{ slug: 'healthsync', base: '#ff8f7e', deep: '#e86a5c', accent: '#0c1212', screens: ['sign-in', 'workouts', 'water-tracker'] },
	{ slug: 'expensetracker', base: '#c9e85a', deep: '#a8c93a', accent: '#7772ff', screens: ['home-expenses-list', 'spending-charts', 'add-expense'] },
];

// The gallery crops to the middle ~72% for its drift effect, so the phones stay well inside that.
const page = (c) => `<!doctype html><style>
	* { margin: 0; box-sizing: border-box; }
	body { width: 1480px; height: 1000px; overflow: hidden; position: relative; background: ${c.base}; }
	.dots { position: absolute; inset: 0; background: radial-gradient(${c.deep} 5px, transparent 6px) 0 0 / 34px 34px;
		-webkit-mask-image: linear-gradient(45deg, #000 10%, transparent 70%); }
	.slab { position: absolute; left: 250px; top: 300px; width: 980px; height: 560px; border-radius: 60px; background: ${c.deep}; transform: rotate(-7deg); }
	.ring { position: absolute; right: 250px; top: 150px; width: 130px; height: 130px; border-radius: 50%; background: ${c.accent}; }
	.phone { position: absolute; width: 292px; padding: 11px; border-radius: 52px; background: #0c1212; box-shadow: 0 40px 60px -20px rgba(0,0,0,.45); }
	.phone img { display: block; width: 100%; border-radius: 42px; }
	.a { left: 322px; top: 228px; transform: rotate(-8deg); }
	.c { right: 322px; top: 228px; transform: rotate(8deg); }
	.b { left: 590px; top: 178px; width: 300px; }
</style>
<div class="dots"></div><div class="slab"></div><div class="ring"></div>
${c.screens.map((s, i) => `<div class="phone ${['a', 'b', 'c'][i]}" style="z-index:${i === 1 ? 3 : 2}"><img src="${data(`${c.slug}/${s}`)}"></div>`).join('')}`;

mkdirSync(new URL('covers/', root), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const tab = await browser.newPage({ viewport: { width: 1480, height: 1000 } });
for (const cover of covers) {
	await tab.setContent(page(cover), { waitUntil: 'load' });
	const png = await tab.screenshot();
	const out = new URL(`covers/${cover.slug}.webp`, root);
	const info = await sharp(png).webp({ quality: 84 }).toFile(out.pathname);
	console.log(cover.slug, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)}KB`);
}
await browser.close();
