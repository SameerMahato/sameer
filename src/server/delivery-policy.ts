/** Pure retry rules, kept separate so they can be tested directly. */

export const MAX_ATTEMPTS = 5;
// Wait after attempt 1, 2, 3 and 4.
const BACKOFF_MS = [5, 30, 120, 720].map((minutes) => minutes * 60_000);

export interface SmtpError {
	code?: string;
	responseCode?: number;
	command?: string;
}

export function errorCategory(error: SmtpError): string {
	const { code, responseCode = 0 } = error;
	if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) return 'authentication';
	if (code === 'ETIMEDOUT') return 'timeout';
	if (['ECONNECTION', 'ECONNREFUSED', 'ECONNRESET', 'ESOCKET', 'EDNS', 'ENOTFOUND', 'ETLS'].includes(code ?? '')) return 'connection';
	if (responseCode >= 400 && responseCode < 500) return 'temporary';
	if (responseCode >= 500) return code === 'EENVELOPE' ? 'recipient_rejected' : 'rejected';
	return 'unknown';
}

/** Permanent refusals are not retried. Everything else may succeed later. */
export function nextStep(category: string, attempts: number, now: number) {
	const permanent = category === 'recipient_rejected' || category === 'rejected';
	if (permanent || attempts >= MAX_ATTEMPTS) return { status: 'failed' as const, nextAttemptAt: now };
	return { status: 'retrying' as const, nextAttemptAt: now + BACKOFF_MS[Math.min(attempts, BACKOFF_MS.length) - 1]! };
}
