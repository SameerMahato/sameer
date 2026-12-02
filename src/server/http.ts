import type { APIContext } from 'astro';

export function json(status: number, body: Record<string, unknown>, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
	});
}

export const requestHost = (request: Request) =>
	request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;

/** Browsers send Origin on POST; reject posts coming from another site. */
export function isForeignOrigin(request: Request) {
	const origin = request.headers.get('origin');
	if (!origin) return false;
	try {
		return new URL(origin).host !== requestHost(request);
	} catch {
		return true;
	}
}

export function clientAddress(context: APIContext | { clientAddress: string }) {
	try {
		return context.clientAddress || 'unknown';
	} catch {
		// Not every host exposes the address; such requests share one allowance.
		return 'unknown';
	}
}

export async function readJsonObject(
	request: Request,
	maxBytes: number,
): Promise<{ data: Record<string, unknown> } | { status: number; error: string }> {
	if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
		return { status: 415, error: 'Unsupported request.' };
	}
	const tooLong = { status: 413, error: 'That message is too long.' };
	if (Number(request.headers.get('content-length') ?? 0) > maxBytes) return tooLong;
	try {
		const raw = await request.text();
		if (raw.length > maxBytes) return tooLong;
		const data: unknown = JSON.parse(raw);
		if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
			return { data: data as Record<string, unknown> };
		}
	} catch {
		// Falls through to the generic reply.
	}
	return { status: 400, error: 'Unsupported request.' };
}

export const deviceCategory = (userAgent: string) => {
	if (/ipad|tablet|android(?!.*mobile)/i.test(userAgent)) return 'Tablet';
	if (/mobi|iphone|ipod|android/i.test(userAgent)) return 'Mobile';
	return userAgent ? 'Desktop' : '';
};

export const isBot = (userAgent: string) =>
	!userAgent || /bot|crawl|spider|slurp|preview|headless|lighthouse|facebookexternalhit|curl|wget|python-requests/i.test(userAgent);
