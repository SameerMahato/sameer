/**
 * First-party visit statistics. No cookies, no fingerprinting, no third parties.
 * Random ids live in the browser and only after consent (when consent is required).
 */
import { PUBLIC_ANALYTICS_CONSENT as MODE } from 'astro:env/client';
import type { ClientEvent } from '../lib/events.ts';

interface RawTouch {
	internal?: boolean;
	referrerHost: string;
	landingPage: string;
	utm_source?: string;
	utm_medium?: string;
	utm_campaign?: string;
	utm_content?: string;
	utm_term?: string;
}
interface Visitor {
	id: string;
	first: RawTouch;
	created: number;
}
interface Session {
	id: string;
	last: RawTouch;
	seen: number;
}

export const CONSENT_KEY = 'analytics-consent';
const VISITOR_KEY = 'analytics-visitor';
const SESSION_KEY = 'analytics-session';
const SESSION_IDLE_MS = 30 * 60_000;
const VISITOR_LIFETIME_MS = 180 * 86_400_000;
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'] as const;

const read = <T>(store: () => Storage, key: string): T | null => {
	try {
		return JSON.parse(store().getItem(key) ?? 'null') as T | null;
	} catch {
		return null;
	}
};
const write = (store: () => Storage, key: string, value: unknown) => {
	try {
		store().setItem(key, JSON.stringify(value));
	} catch {
		// Private browsing may block storage; statistics are then simply skipped.
	}
};

// How this page load was reached, captured before any navigation.
const arrival: RawTouch = (() => {
	let referrerHost = '';
	let internal = false;
	try {
		const url = new URL(document.referrer);
		if (url.host !== location.host) referrerHost = url.hostname;
		else internal = true;
	} catch {
		// No referrer.
	}
	const params = new URLSearchParams(location.search);
	const tags = Object.fromEntries(UTM.flatMap((key) => (params.get(key) ? [[key, params.get(key)!.slice(0, 80)]] : [])));
	return { referrerHost, internal, landingPage: location.pathname, ...tags };
})();

export const privacySignal = () =>
	navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;

export const consentChoice = () => read<'granted' | 'denied'>(() => localStorage, CONSENT_KEY);

export function analyticsAllowed() {
	if (MODE === 'off' || privacySignal()) return false;
	const choice = consentChoice();
	return MODE === 'required' ? choice === 'granted' : choice !== 'denied';
}

export function clearAnalytics() {
	try {
		localStorage.removeItem(VISITOR_KEY);
		sessionStorage.removeItem(SESSION_KEY);
	} catch {
		// Nothing stored.
	}
}

function identity() {
	const now = Date.now();
	const fromOutside = Boolean(arrival.referrerHost) || UTM.some((key) => arrival[key]);
	let session = read<Session>(() => sessionStorage, SESSION_KEY);
	// A new session starts after inactivity, or on arrival from a different campaign or site.
	const newSource =
		session && fromOutside
		&& (arrival.referrerHost !== session.last.referrerHost || UTM.some((key) => arrival[key] !== session!.last[key]));
	if (!session || now - session.seen > SESSION_IDLE_MS || newSource) {
		session = { id: crypto.randomUUID(), last: arrival, seen: now };
	}
	session.seen = now;
	write(() => sessionStorage, SESSION_KEY, session);

	let visitor = read<Visitor>(() => localStorage, VISITOR_KEY);
	if (!visitor || now - visitor.created > VISITOR_LIFETIME_MS) {
		visitor = { id: crypto.randomUUID(), first: session.last, created: now };
		write(() => localStorage, VISITOR_KEY, visitor);
	}
	return { session, visitor };
}

/** Sent with the contact form so an enquiry can be linked to how the visitor arrived. */
export function analyticsContext() {
	if (!analyticsAllowed()) return undefined;
	const { session, visitor } = identity();
	return { sessionId: session.id, first: visitor.first, last: session.last };
}

export function track(name: ClientEvent, details: { target?: string; project?: string } = {}) {
	if (!analyticsAllowed()) return;
	try {
		const { session, visitor } = identity();
		const project = details.project ?? document.querySelector<HTMLElement>('[data-project]')?.dataset.project;
		void fetch('/api/track', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			keepalive: true,
			body: JSON.stringify({
				id: crypto.randomUUID(),
				name,
				sessionId: session.id,
				visitorId: visitor.id,
				first: visitor.first,
				last: session.last,
				path: location.pathname,
				target: details.target,
				project,
			}),
		}).catch(() => {});
	} catch {
		// Statistics must never break the page.
	}
}

let viewed = false;

export function trackPageView() {
	if (viewed || !analyticsAllowed()) return;
	viewed = true;
	track('page_view');
	if (document.querySelector('[data-project]')) track('project_view');
}

function trackClick(event: MouseEvent) {
	if (event.type === 'auxclick' && event.button !== 1) return;
	const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
	if (!link) return;
	const url = new URL(link.href, location.href);
	const host = url.hostname.replace(/^www\./, '');
	const project = link.closest<HTMLElement>('[data-project]')?.dataset.project;

	if (url.protocol === 'mailto:') track('email_click', { project });
	else if (url.origin === location.origin) {
		if (url.pathname.startsWith('/resume/')) track('resume_download', { target: url.pathname, project });
	} else if (link.dataset.track === 'project_demo') track('project_demo_click', { target: host, project });
	else if (host === 'linkedin.com') track('linkedin_click', { target: host, project });
	else if (host === 'github.com') track('github_click', { target: host, project });
	else track('external_link_click', { target: host, project });
}

export function startAnalytics() {
	document.addEventListener('click', trackClick);
	document.addEventListener('auxclick', trackClick);
	trackPageView();
}
