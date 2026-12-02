import { database } from './db.ts';
import type { Touch } from '../lib/attribution.ts';
import { SUCCESS_EVENT } from '../lib/events.ts';

const DUPLICATE_WINDOW_MS = 10_000;

export interface TrackedEvent {
	id: string;
	name: string;
	sessionId: string;
	project: string;
	path: string;
	target: string;
}

export async function recordEvent(
	event: TrackedEvent,
	session: { visitorId: string; first: Touch; last: Touch; device: string },
	now = Date.now(),
) {
	const db = await database();
	const { first, last } = session;
	await db.batch(
		[
			{
				sql: `INSERT INTO sessions (id, visitor_id, source, medium, campaign, content, term, referrer_host, landing_page,
						first_source, first_campaign, device, started_at, last_seen_at)
					VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
					ON CONFLICT (id) DO UPDATE SET last_seen_at = excluded.last_seen_at`,
				args: [event.sessionId, session.visitorId, last.source, last.medium, last.campaign, last.content, last.term,
					last.referrerHost, last.landingPage, first.source, first.campaign, session.device, now, now],
			},
			{
				// Repeated requests (same id, or the same action seconds apart) count once.
				sql: `INSERT OR IGNORE INTO events (id, name, session_id, project, path, target, created_at)
					SELECT ?, ?, ?, ?, ?, ?, ?
					WHERE NOT EXISTS (SELECT 1 FROM events WHERE session_id = ? AND name = ? AND path = ? AND target = ? AND project = ? AND created_at > ?)`,
				args: [event.id, event.name, event.sessionId, event.project, event.path, event.target, now,
					event.sessionId, event.name, event.path, event.target, event.project, now - DUPLICATE_WINDOW_MS],
			},
		],
		'write',
	);
}

/** Marks a conversion only for sessions that agreed to analytics and already exist. */
export async function recordConversion(sessionId: string, enquiryId: string, now = Date.now()) {
	const db = await database();
	await db.execute({
		sql: `INSERT OR IGNORE INTO events (id, name, session_id, path, created_at)
			SELECT ?, ?, id, '/contact', ? FROM sessions WHERE id = ?`,
		args: [`success-${enquiryId}`, SUCCESS_EVENT, now, sessionId],
	});
}

export async function sessionActivity(sessionId: string) {
	const db = await database();
	const known = await db.execute({ sql: 'SELECT 1 FROM sessions WHERE id = ?', args: [sessionId] });
	if (!known.rows.length) return null;
	const result = await db.execute({
		sql: 'SELECT name, path FROM events WHERE session_id = ? ORDER BY created_at LIMIT 200',
		args: [sessionId],
	});
	const pages = [...new Set(result.rows.filter((r) => r.name === 'page_view').map((r) => String(r.path)))].slice(0, 12);
	return { pages, resumeDownloads: result.rows.filter((r) => r.name === 'resume_download').length };
}

export interface Range {
	from: number;
	to: number;
}

export async function overview({ from, to }: Range) {
	const db = await database();
	const args = [from, to];
	const [totals, enquiries, resume, conversions, trafficSources, enquirySources, projects, campaigns, actions] = await db.batch(
		[
			{ sql: 'SELECT COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS visitors FROM sessions WHERE started_at >= ? AND started_at < ?', args },
			{
				sql: `SELECT COUNT(*) AS total, SUM(status = 'New') AS fresh, SUM(status = 'Contacted') AS contacted,
						SUM(status = 'In Progress') AS progress, SUM(status = 'Archived') AS archived
					FROM enquiries WHERE created_at >= ? AND created_at < ?`,
				args,
			},
			{ sql: `SELECT COUNT(*) AS total FROM events WHERE name = 'resume_download' AND created_at >= ? AND created_at < ?`, args },
			{
				sql: `SELECT COUNT(DISTINCT e.session_id) AS total FROM events e JOIN sessions s ON s.id = e.session_id
					WHERE e.name = 'contact_form_success' AND s.started_at >= ? AND s.started_at < ?`,
				args,
			},
			{ sql: 'SELECT source, COUNT(*) AS visits, COUNT(DISTINCT visitor_id) AS visitors FROM sessions WHERE started_at >= ? AND started_at < ? GROUP BY source ORDER BY visits DESC', args },
			{ sql: 'SELECT source, COUNT(*) AS enquiries FROM enquiries WHERE created_at >= ? AND created_at < ? GROUP BY source', args },
			{
				sql: `SELECT project, COUNT(DISTINCT CASE WHEN name = 'project_view' THEN session_id END) AS viewers,
						SUM(name = 'project_view') AS views, SUM(name = 'github_click') AS github, SUM(name = 'project_demo_click') AS demo
					FROM events WHERE project != '' AND created_at >= ? AND created_at < ? GROUP BY project ORDER BY views DESC`,
				args,
			},
			{ sql: `SELECT source, medium, campaign, COUNT(*) AS visits FROM sessions WHERE campaign != '' AND started_at >= ? AND started_at < ? GROUP BY source, medium, campaign ORDER BY visits DESC LIMIT 20`, args },
			{ sql: 'SELECT name, COUNT(*) AS total, COUNT(DISTINCT session_id) AS sessions FROM events WHERE created_at >= ? AND created_at < ? GROUP BY name', args },
		],
		'read',
	);

	const number = (value: unknown) => Number(value ?? 0);
	const t = totals!.rows[0]!;
	const e = enquiries!.rows[0]!;
	const visits = number(t.visits);
	const converted = number(conversions!.rows[0]!.total);

	const sources = new Map<string, { source: string; visits: number; visitors: number; enquiries: number }>();
	const entry = (source: string) => {
		if (!sources.has(source)) sources.set(source, { source, visits: 0, visitors: 0, enquiries: 0 });
		return sources.get(source)!;
	};
	for (const r of trafficSources!.rows) Object.assign(entry(String(r.source)), { visits: number(r.visits), visitors: number(r.visitors) });
	for (const r of enquirySources!.rows) entry(String(r.source)).enquiries = number(r.enquiries);

	return {
		visits,
		visitors: number(t.visitors),
		enquiries: number(e.total),
		statuses: { New: number(e.fresh), Contacted: number(e.contacted), 'In Progress': number(e.progress), Archived: number(e.archived) },
		resumeDownloads: number(resume!.rows[0]!.total),
		conversionRate: visits ? (converted / visits) * 100 : null,
		sources: [...sources.values()].sort((a, b) => b.visits - a.visits || b.enquiries - a.enquiries),
		projects: projects!.rows.map((r) => ({ project: String(r.project), views: number(r.views), viewers: number(r.viewers), github: number(r.github), demo: number(r.demo) })),
		campaigns: campaigns!.rows.map((r) => ({ source: String(r.source), medium: String(r.medium), campaign: String(r.campaign), visits: number(r.visits) })),
		actions: Object.fromEntries(actions!.rows.map((r) => [String(r.name), { total: number(r.total), sessions: number(r.sessions) }])),
	};
}
