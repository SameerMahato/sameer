import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) => {
	// /admin is not listed here on purpose: it refuses indexing itself.
	const lines = ['User-agent: *', 'Allow: /', 'Disallow: /api/'];
	if (site) lines.push('', `Sitemap: ${new URL('/sitemap.xml', site).href}`);
	return new Response(`${lines.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
