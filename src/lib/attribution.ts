/** Turns a referrer and UTM parameters into a traffic source. Nothing is guessed. */

export interface Touch {
	source: string;
	medium: string;
	campaign: string;
	content: string;
	term: string;
	referrerHost: string;
	landingPage: string;
}

export const SOURCE_LABELS: Record<string, string> = {
	linkedin: 'LinkedIn',
	github: 'GitHub',
	google: 'Google',
	bing: 'Bing',
	instagram: 'Instagram',
	facebook: 'Facebook',
	x: 'X',
	reddit: 'Reddit',
	job_portal: 'Job portal',
	email: 'Email',
	referral: 'Other website',
	direct: 'Direct',
	unknown: 'Unknown',
};
export const sourceLabel = (source: string) => SOURCE_LABELS[source] ?? source;

const HOSTS: [string, RegExp][] = [
	['linkedin', /(^|\.)linkedin\.com$|^lnkd\.in$|^com\.linkedin\.android$/],
	['github', /(^|\.)github\.com$|(^|\.)github\.io$/],
	// Mail hosts come before search engines so mail.google.com is not counted as search.
	['email', /^mail\.google\.com$|^outlook\.(live|office)\.com$|^mail\.yahoo\.com$|^com\.google\.android\.gm$/],
	['google', /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$|^com\.google\.android\.googlequicksearchbox$/],
	['bing', /(^|\.)bing\.com$/],
	['instagram', /(^|\.)instagram\.com$/],
	['facebook', /(^|\.)facebook\.com$|^fb\.me$/],
	['x', /(^|\.)twitter\.com$|(^|\.)x\.com$|^t\.co$/],
	['reddit', /(^|\.)reddit\.com$/],
	[
		'job_portal',
		/(^|\.)(naukri|indeed|glassdoor|wellfound|internshala|foundit|monsterindia|monster|ziprecruiter|instahyre|cutshort|hirist|dice|simplyhired|hired|otta|himalayas|remoteok|weworkremotely)\.(com|co|in|io|app)(\.[a-z]{2})?$|(^|\.)angel\.co$/,
	],
];

const classifyHost = (host: string) => HOSTS.find(([, pattern]) => pattern.test(host))?.[0] ?? 'referral';

/** Keeps campaign values short and drops anything that looks like personal data. */
export function cleanTag(value: unknown): string {
	if (typeof value !== 'string' || value.includes('@')) return '';
	return value.replace(/[^\p{L}\p{N} ._\-+]/gu, '').trim().slice(0, 80);
}

export function cleanPath(value: unknown): string {
	if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '';
	// Query strings and fragments can carry personal data, so only the path is kept.
	return value.split(/[?#]/)[0]!.slice(0, 200);
}

export function cleanHost(value: unknown): string {
	if (typeof value !== 'string') return '';
	const host = value.trim().toLowerCase().replace(/^www\./, '');
	return /^[a-z0-9.-]{1,120}$/.test(host) ? host : '';
}

export interface RawTouch {
	/** True when recording began mid-visit, so the original source was never seen. */
	internal?: unknown;
	referrerHost?: unknown;
	landingPage?: unknown;
	utm_source?: unknown;
	utm_medium?: unknown;
	utm_campaign?: unknown;
	utm_content?: unknown;
	utm_term?: unknown;
}

/**
 * UTM tags win over the referrer. With neither, the visit is "direct".
 * "unknown" is reserved for visits where nothing was captured at all.
 */
export function resolveTouch(raw: unknown, ownHost = ''): Touch | null {
	if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
	const input = raw as RawTouch;
	const landingPage = cleanPath(input.landingPage);
	if (!landingPage) return null;

	let referrerHost = cleanHost(input.referrerHost);
	if (referrerHost && referrerHost === cleanHost(ownHost.split(':')[0])) referrerHost = '';

	const utmSource = cleanTag(input.utm_source).toLowerCase();
	const utmMedium = cleanTag(input.utm_medium).toLowerCase();

	let source: string;
	if (utmSource) {
		const alias: Record<string, string> = { twitter: 'x', 't.co': 'x', fb: 'facebook', ig: 'instagram' };
		const bare = alias[utmSource] ?? utmSource.replace(/\.(com|in|co)$/, '');
		source = bare in SOURCE_LABELS ? bare : classifyHost(utmSource) !== 'referral' ? classifyHost(utmSource) : bare;
	} else if (referrerHost) {
		source = classifyHost(referrerHost);
	} else if (utmMedium === 'email') {
		source = 'email';
	} else {
		source = input.internal === true ? 'unknown' : 'direct';
	}

	let medium = utmMedium;
	if (!medium && source !== 'direct' && source !== 'unknown') {
		if (['google', 'bing'].includes(source)) medium = 'organic';
		else if (['linkedin', 'instagram', 'facebook', 'x', 'reddit'].includes(source)) medium = 'social';
		else if (source === 'email') medium = 'email';
		else if (referrerHost) medium = 'referral';
	}

	return {
		source,
		medium,
		campaign: cleanTag(input.utm_campaign),
		content: cleanTag(input.utm_content),
		term: cleanTag(input.utm_term),
		referrerHost,
		landingPage,
	};
}
