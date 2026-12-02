import { sourceLabel, type Touch } from '../../lib/attribution.ts';
import { replySubject, type ContactInput, type EnquiryType } from '../../lib/contact.ts';
import type { AssetName } from './assets.ts';
import { fieldCard, picture as pictureOnly, pictureButton, picturesIn, quote, say, shell, type Field } from './layout.ts';

export const BRAND = {
	name: 'Sameer Mahato',
	role: 'iOS & Flutter Developer',
	badge: 'Swift • iOS & Flutter Developer',
	tagline: 'Native iOS apps in Swift and SwiftUI, now building with Flutter.',
	linkedin: 'https://www.linkedin.com/in/sameer3131',
	resumePath: '/resume/Sameer-Mahato-Resume.pdf',
};

export interface Email {
	subject: string;
	html: string;
	text: string;
	/** Artwork referenced by the HTML, attached when sending. */
	images: AssetName[];
}

export interface EnquiryForEmail extends ContactInput {
	id: string;
	createdAt: number;
}

export interface VisitorContext {
	attribution?: { first: Touch | null; last: Touch | null } | null;
	device?: string;
	pages?: string[];
	resumeDownloads?: number | null;
}

export const shortReference = (id: string) => id.slice(0, 8).toUpperCase();

/** Status bar clock for the moment the message arrived (India time, no AM/PM, as iPhones show it). */
export const clockTime = (time: number) =>
	new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })
		.format(time)
		.replace(/\s?[AP]M$/i, '');

export const formatTime = (time: number) =>
	`${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(time)} IST`;

/** Stops the acknowledgement being used to forward links to someone else's inbox. */
export const removeLinks = (value: string) =>
	value.replace(/\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|net|org|io|co|in|ru|xyz|info|biz|ly|app|dev|me)\b(?:\/\S*)?/gi, '[link removed]');

interface Acknowledgement {
	title: string;
	picture: AssetName;
	body: string;
}

const ACKNOWLEDGEMENTS: Partial<Record<EnquiryType, Acknowledgement>> = {
	'Job Opportunity': {
		title: 'Thanks for reaching out about an opportunity!',
		picture: 'titleOpportunity',
		body: "Thank you for visiting my portfolio and getting in touch about a role. I've successfully received your message and appreciate you considering me.\n\nI'll review the details and get back to you as soon as possible. My résumé is linked below for convenience.",
	},
	'Freelance Project': {
		title: 'Thanks for sharing your project!',
		picture: 'titleProject',
		body: "Thank you for visiting my portfolio and telling me about your project. I've successfully received your message.\n\nI'll review what you're looking for and get back to you as soon as possible. Any details on scope or platforms are welcome in a reply.",
	},
	Collaboration: {
		title: 'Thanks for reaching out to collaborate!',
		picture: 'titleCollaborate',
		body: "Thank you for visiting my portfolio and suggesting we work together. I've successfully received your message.\n\nI'll read it carefully and get back to you as soon as possible.",
	},
};
const DEFAULT_ACKNOWLEDGEMENT: Acknowledgement = {
	title: 'Thanks for reaching out!',
	picture: 'titleThanks',
	body: "Thank you for visiting my portfolio and getting in touch. I've successfully received your message and appreciate your interest in connecting with me.\n\nI'll review your message and get back to you as soon as possible.",
};

const firstName = (name: string) => name.split(' ')[0]!;
export function visitorEmail(enquiry: EnquiryForEmail, options: { siteUrl: string; contactEmail: string }): Email {
	const { title, picture, body } = ACKNOWLEDGEMENTS[enquiry.type] ?? DEFAULT_ACKNOWLEDGEMENT;
	const greeting = `Hi ${firstName(enquiry.name)},`;
	const message = removeLinks(enquiry.message);
	const resumeUrl = enquiry.type === 'Job Opportunity' && options.siteUrl ? options.siteUrl + BRAND.resumePath : '';
	const ignore = "If you didn't send this message, you can safely ignore this email.";

	const html = shell({
		title,
		preheader: "I've received your message and will get back to you.",
		time: clockTime(enquiry.createdAt),
		header: 'navSender',
		heading: picture,
		body: [
			quote('Your message', message, 'right'),
			say(greeting),
			...body.split('\n\n').map(say),
			'<div style="height:4px;font-size:0;line-height:0;">&nbsp;</div>',
			resumeUrl ? pictureButton('buttonResume', resumeUrl) : '',
			pictureButton('buttonLinkedIn', BRAND.linkedin),
			pictureOnly('ignore'),
		].join(''),
	});

	return {
		subject: `Thanks for reaching out, ${firstName(enquiry.name)}!`,
		html,
		images: picturesIn(html),
		text: [
			title,
			'',
			greeting,
			'',
			body,
			'',
			'YOUR MESSAGE',
			message,
			'',
			...(resumeUrl ? [`Résumé: ${resumeUrl}`, ''] : []),
			`Reference: ${shortReference(enquiry.id)}`,
			ignore,
			'',
			'--',
			BRAND.name,
			BRAND.role,
			`LinkedIn: ${BRAND.linkedin}`,
			...(options.siteUrl ? [`Portfolio: ${options.siteUrl}`] : []),
			`Email: ${options.contactEmail}`,
		].join('\n'),
	};
}

export function ownerEmail(enquiry: EnquiryForEmail, context: VisitorContext, options: { siteUrl: string; hasDashboard: boolean }): Email {
	const first = context.attribution?.first ?? null;
	const last = context.attribution?.last ?? null;
	const source = last ? sourceLabel(last.source) : 'Unknown';

	const contact: Field[] = [
		['Name', enquiry.name],
		['Email', enquiry.email, `mailto:${enquiry.email}`],
		['Enquiry type', enquiry.type],
		['Subject', enquiry.subject],
		['Submitted', formatTime(enquiry.createdAt)],
		['Reference', shortReference(enquiry.id)],
	];
	const origin: Field[] = [
		['Source', source],
		['Medium', last?.medium],
		['Campaign', last?.campaign],
		['Content', last?.content],
		['Term', last?.term],
		['Referring site', last?.referrerHost],
		[
			'First visit came from',
			first && last && (first.source !== last.source || first.campaign !== last.campaign)
				? [sourceLabel(first.source), first.campaign].filter(Boolean).join(' · ')
				: undefined,
		],
	];
	const visit: Field[] = [
		['Landing page', last?.landingPage],
		['Device', context.device],
		['Pages viewed this session', context.pages?.length ? context.pages.join('\n') : undefined],
		['Résumé downloads this session', context.resumeDownloads == null ? undefined : context.resumeDownloads ? String(context.resumeDownloads) : 'None recorded'],
	];

	const replyHref = `mailto:${encodeURIComponent(enquiry.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(replySubject(enquiry.subject, enquiry.type))}`;
	const dashboardUrl = options.hasDashboard && options.siteUrl ? `${options.siteUrl}/admin/enquiries/${enquiry.id}` : '';
	const actions: [string, string][] = [
		['Reply to Visitor', replyHref],
		...(dashboardUrl ? ([['Open in Dashboard', dashboardUrl]] as [string, string][]) : []),
		...(options.siteUrl ? ([['Open Portfolio', options.siteUrl]] as [string, string][]) : []),
		...(last?.source === 'linkedin' ? ([['Open LinkedIn', 'https://www.linkedin.com/messaging/']] as [string, string][]) : []),
	];

	const textBlock = (title: string, fields: Field[]) => {
		const present = fields.filter((field) => field[1]);
		return present.length ? [title, ...present.map(([name, value]) => `${name}: ${value!.replace(/\n/g, ', ')}`), ''] : [];
	};

	const html = shell({
		title: 'New Portfolio Enquiry',
		preheader: `${enquiry.name} · ${enquiry.type} · via ${source}`,
		time: clockTime(enquiry.createdAt),
		header: 'navInbox',
		heading: 'titleEnquiry',
		body: [
			quote(formatTime(enquiry.createdAt), enquiry.name, 'left'),
			quote(enquiry.subject || 'Message', enquiry.message, 'left'),
			'<div style="height:4px;font-size:0;line-height:0;">&nbsp;</div>',
			pictureButton('buttonReply', replyHref),
			// Only what is needed to answer; the full visit record is in the dashboard.
			fieldCard('Details', [
				['Email', enquiry.email, `mailto:${enquiry.email}`],
				['Source', source],
				['Campaign', last?.campaign],
			]),
		].join(''),
	});

	return {
		subject: `New Portfolio Enquiry | ${enquiry.name} | ${enquiry.type}`,
		html,
		images: picturesIn(html),
		text: [
			'NEW PORTFOLIO ENQUIRY',
			'',
			...textBlock('CONTACT DETAILS', contact),
			'MESSAGE',
			enquiry.message,
			'',
			...textBlock('VISITOR SOURCE', origin),
			...textBlock('VISITOR DETAILS', visit),
			...actions.map(([text, href]) => `${text}: ${href}`),
		].join('\n'),
	};
}
