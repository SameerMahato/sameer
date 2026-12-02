/** Contact form rules shared by the browser, the API and the tests. */

/** Used when the sender does not state a type, as with the website form. */
export const DEFAULT_ENQUIRY_TYPE = 'General Enquiry';

export const ENQUIRY_TYPES = [
	DEFAULT_ENQUIRY_TYPE,
	'Job Opportunity',
	'iOS Development',
	'Flutter Development',
	'Mobile App Development',
	'Website Development',
	'Freelance Project',
	'Collaboration',
	'Technical Discussion',
	'Other',
] as const;
export type EnquiryType = (typeof ENQUIRY_TYPES)[number];

export const CATEGORIES = ['Job', 'Freelance', 'Collaboration', 'Development enquiry', 'Other'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATUSES = ['New', 'Contacted', 'In Progress', 'Shortlisted', 'Completed', 'Archived'] as const;
export type Status = (typeof STATUSES)[number];

export const categoryFor = (type: EnquiryType): Category => {
	if (type === 'Job Opportunity') return 'Job';
	if (type === 'Freelance Project') return 'Freelance';
	if (type === 'Collaboration' || type === 'Technical Discussion') return 'Collaboration';
	if (type === 'Other' || type === DEFAULT_ENQUIRY_TYPE) return 'Other';
	return 'Development enquiry';
};

/** Subject line for replying to an enquiry. */
export function replySubject(subject: string, type: EnquiryType) {
	if (subject) return `Re: ${subject}`;
	return type === DEFAULT_ENQUIRY_TYPE || type === 'Other' ? 'Re: your enquiry' : `Re: your ${type.toLowerCase()} enquiry`;
}

export const LIMITS = { name: 60, email: 254, subject: 120, message: 1000 } as const;

// No spaces, line breaks or address-list characters, which blocks header injection.
const EMAIL_PATTERN = /^[^\s@<>(),;:"[\]\\]+@[^\s@<>(),;:"[\]\\]+\.[^\s@<>(),;:"[\]\\]{2,}$/;
// Names appear in email subjects, so they may not carry links or addresses.
const LINK_LIKE = /(https?:|www\.|@|<|>|\/\/|\b[a-z0-9-]+\.(com|net|org|io|co|in|ru|xyz|info|biz|ly)\b)/i;
const CONTROL_CHARS = /[\u0000-\u0008\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g;

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const oneLine = (value: unknown) => text(value).replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim();

export interface ContactInput {
	name: string;
	email: string;
	subject: string;
	type: EnquiryType;
	message: string;
}

export type Validation = { ok: true; value: ContactInput } | { ok: false; field: string; error: string };

export function validateContact(fields: Record<string, unknown>): Validation {
	const fail = (field: string, error: string): Validation => ({ ok: false, field, error });

	const name = oneLine(fields.name);
	const email = text(fields.email).trim();
	const subject = oneLine(fields.subject);
	const type = (text(fields.type) || DEFAULT_ENQUIRY_TYPE) as EnquiryType;
	const message = text(fields.message).replace(/\r\n?/g, '\n').replace(CONTROL_CHARS, '').trim();

	if (!name) return fail('name', 'Please enter your name.');
	if (name.length > LIMITS.name) return fail('name', 'That name is too long.');
	if (LINK_LIKE.test(name)) return fail('name', 'Please enter your name without links or addresses.');
	if (!email) return fail('email', 'Please enter your email address.');
	if (email.length > LIMITS.email || !EMAIL_PATTERN.test(email)) {
		return fail('email', 'Please enter a valid email address.');
	}
	if (!ENQUIRY_TYPES.includes(type)) return fail('type', 'Please choose an enquiry type.');
	if (subject.length > LIMITS.subject) return fail('subject', 'That subject is too long.');
	if (!message) return fail('message', 'Please write a message.');
	if (message.length > LIMITS.message) return fail('message', 'That message is too long.');

	return { ok: true, value: { name, email, subject, type, message } };
}
