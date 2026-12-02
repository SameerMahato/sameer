import { defineMiddleware } from 'astro:middleware';
import { isAdminConfigured, isSignedIn } from './server/auth.ts';
import { requestHost } from './server/http.ts';

const HEADERS: Record<string, string> = {
	'Cache-Control': 'no-store',
	'X-Robots-Tag': 'noindex, nofollow',
	'X-Frame-Options': 'DENY',
	'X-Content-Type-Options': 'nosniff',
	'Referrer-Policy': 'same-origin',
	'Content-Security-Policy':
		"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; font-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
};

const secured = (response: Response) => {
	for (const [name, value] of Object.entries(HEADERS)) response.headers.set(name, value);
	return response;
};
const plain = (status: number, message: string) =>
	secured(new Response(message, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));

/** Every /admin request is authorised here, on the server, before a page runs. */
export const onRequest = defineMiddleware(async (context, next) => {
	// Decided from the matched route, so encoded or oddly cased paths cannot slip past.
	const route = context.routePattern;
	if (route !== '/admin' && !route.startsWith('/admin/')) return next();

	if (!isAdminConfigured()) return plain(503, 'The dashboard is not set up. Set APP_SECRET and ADMIN_PASSWORD_HASH.');

	const { request } = context;
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		const origin = request.headers.get('origin');
		if (!origin || !URL.canParse(origin) || new URL(origin).host !== requestHost(request)) {
			return plain(403, 'Request not allowed.');
		}
	}

	if (route !== '/admin/login' && !isSignedIn(context.cookies)) {
		if (request.method !== 'GET') return plain(401, 'Please sign in.');
		const target = context.url.pathname + context.url.search;
		return secured(context.redirect(`/admin/login?next=${encodeURIComponent(target)}`, 303));
	}

	return secured(await next());
});
