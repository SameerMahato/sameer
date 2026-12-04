/**
 * Serves the production build the way the host does: static files first, then the server function.
 * Uses test settings and the mail stand-in, so nothing real is sent.
 */
import { createServer } from 'node:http';
import { readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { loadApp } from './app.mjs';

const PORT = Number(process.env.PORT || 4400);
const root = fileURLToPath(new URL('../../.vercel/output/static', import.meta.url));
const TYPES = {
	'.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
	'.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.pdf': 'application/pdf',
	'.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
};
const COMPRESSIBLE = /^(text\/|application\/(xml|json)|image\/svg)/;

const app = await loadApp({ PUBLIC_SITE_URL: `http://localhost:${PORT}` });
// The host adds these headers from vercel.json. Adding them here means the browser tests run under them.
const vercel = JSON.parse(readFileSync(fileURLToPath(new URL('../../vercel.json', import.meta.url)), 'utf8'));
const hostHeaders = (vercel.headers ?? []).map((rule) => ({ match: new RegExp(`^${rule.source}$`), headers: rule.headers }));
const withHostHeaders = (pathname, headers) => {
	for (const rule of hostHeaders) {
		if (rule.match.test(pathname)) for (const { key, value } of rule.headers) headers[key.toLowerCase()] = value;
	}
	return headers;
};
// The build says which addresses run on the server; anything else is the 404 page.
const config = JSON.parse(readFileSync(fileURLToPath(new URL('../../.vercel/output/config.json', import.meta.url)), 'utf8'));
const serverRoutes = config.routes.filter((route) => route.dest === '_render').map((route) => new RegExp(route.src));

function staticFile(pathname) {
	const safe = normalize(decodeURIComponent(pathname)).replace(/^(\.\.[/\\])+/, '');
	for (const candidate of [safe, join(safe, 'index.html')]) {
		const file = join(root, candidate);
		if (!file.startsWith(root)) continue;
		try {
			if (statSync(file).isFile()) return file;
		} catch {}
	}
	return null;
}

function send(req, res, status, headers, body) {
	const type = headers['content-type'] ?? '';
	const accepts = String(req.headers['accept-encoding'] ?? '');
	if (body.length > 1024 && COMPRESSIBLE.test(type)) {
		const encoding = accepts.includes('br') ? 'br' : accepts.includes('gzip') ? 'gzip' : '';
		if (encoding) {
			body = encoding === 'br' ? brotliCompressSync(body) : gzipSync(body);
			headers['content-encoding'] = encoding;
		}
	}
	headers['content-length'] = String(body.length);
	res.writeHead(status, headers);
	res.end(req.method === 'HEAD' ? undefined : body);
}

createServer(async (req, res) => {
	try {
		const url = new URL(req.url, `http://localhost:${PORT}`);
		const file = req.method === 'GET' || req.method === 'HEAD' ? staticFile(url.pathname) : null;
		if (file) {
			const cache = url.pathname.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate';
			return send(req, res, 200, withHostHeaders(url.pathname, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': cache }), readFileSync(file));
		}
		if (!serverRoutes.some((route) => route.test(url.pathname))) {
			return send(req, res, 404, withHostHeaders(url.pathname, { 'content-type': TYPES['.html'] }), readFileSync(join(root, '404.html')));
		}
		const chunks = [];
		for await (const chunk of req) chunks.push(chunk);
		const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
		headers.set('x-forwarded-for', headers.get('x-test-ip') ?? '203.0.113.200');
		const response = await app.app.fetch(new Request(url, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
		const out = Object.fromEntries(response.headers);
		const cookie = response.headers.getSetCookie();
		if (cookie.length) out['set-cookie'] = cookie;
		return send(req, res, response.status, out, Buffer.from(await response.arrayBuffer()));
	} catch (error) {
		console.log('serve error', error.message);
		res.writeHead(500).end();
	}
}).listen(PORT, '127.0.0.1', () => console.log(`serving production build on http://localhost:${PORT}`));
