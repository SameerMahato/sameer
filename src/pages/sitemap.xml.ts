import type { APIRoute } from 'astro';
import { projects } from '../data/projects';

const PAGES = ['/', '/works', ...projects.map((project) => `/works/${project.slug}`), '/about', '/contact', '/privacy', '/licenses'];

/** A sitemap needs full addresses, so it is only filled once the site address is known. */
export const GET: APIRoute = ({ site }) => {
	const urls = site ? PAGES.map((path) => `  <url><loc>${new URL(path, site).href}</loc></url>`) : [];
	const xml = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls,
		'</urlset>',
		'',
	].join('\n');
	return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
