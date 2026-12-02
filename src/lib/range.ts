/** Dashboard date filters, in India Standard Time (a fixed offset). */
const OFFSET = 5.5 * 3_600_000;
const DAY = 86_400_000;

export const RANGES = { '7': 'Last 7 days', '30': 'Last 30 days', '90': 'Last 90 days', custom: 'Custom' } as const;
export type RangeKey = keyof typeof RANGES;

const startOfDay = (time: number) => Math.floor((time + OFFSET) / DAY) * DAY - OFFSET;
export const dayString = (time: number) => new Date(time + OFFSET).toISOString().slice(0, 10);

function parseDay(value: string | null) {
	if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
	const time = Date.parse(`${value}T00:00:00+05:30`);
	return Number.isNaN(time) || dayString(time) !== value ? null : time;
}

export function parseRange(params: URLSearchParams, now = Date.now()) {
	const requested = params.get('range') ?? '30';
	let key: RangeKey = requested in RANGES ? (requested as RangeKey) : '30';
	let from: number;
	let to = startOfDay(now) + DAY;
	if (key === 'custom') {
		let first = parseDay(params.get('from'));
		let lastDay = parseDay(params.get('to'));
		if (first !== null || lastDay !== null) {
			first ??= 0;
			lastDay ??= startOfDay(now);
			if (first > lastDay) [first, lastDay] = [lastDay, first];
			from = first;
			to = lastDay + DAY;
			return { key, from, to, fromDay: from ? dayString(from) : '', toDay: dayString(lastDay) };
		}
		key = '30';
	}
	from = startOfDay(now) - (Number(key) - 1) * DAY;
	return { key, from, to, fromDay: dayString(from), toDay: dayString(to - DAY) };
}
