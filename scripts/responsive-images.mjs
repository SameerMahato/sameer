/**
 * Makes smaller copies of the large pictures so phones download less.
 * Run after adding or replacing a screenshot or portrait: node scripts/responsive-images.mjs
 */
import { readdirSync } from 'node:fs';
import sharp from 'sharp';

const make = async (file, width) => {
	const out = file.replace(/\.webp$/, `-${width}.webp`);
	await sharp(file).resize({ width }).webp({ quality: 82, alphaQuality: 100 }).toFile(out);
	console.log(out);
};
const originals = (dir) => readdirSync(dir).filter((name) => name.endsWith('.webp') && !/-\d+\.webp$/.test(name)).map((name) => `${dir}/${name}`);

for (const project of readdirSync('public/images/projects')) {
	if (project.startsWith('.')) continue;
	for (const file of originals(`public/images/projects/${project}`)) await make(file, 420);
}
await make('public/images/profile/sameer-mahato-hero.webp', 640);
await make('public/images/profile/sameer-mahato-about.webp', 480);
