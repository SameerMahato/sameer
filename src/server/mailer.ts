import nodemailer from 'nodemailer';
import { config } from './env.ts';
import type { Email } from './email/templates.ts';
import { ASSETS } from './email/assets.ts';
import { contentId } from './email/layout.ts';

export const isMailConfigured = () => Boolean(config.smtpEmail && config.smtpPassword);

/**
 * Hands one email to Gmail SMTP. Resolving means Gmail accepted it,
 * which is not the same as confirmed delivery to the recipient.
 */
export async function sendEmail(to: string, replyTo: string, email: Email, messageKey: string) {
	if (!isMailConfigured()) throw Object.assign(new Error('Mail is not configured'), { code: 'ECONFIG' });

	const transport = nodemailer.createTransport({
		host: 'smtp.gmail.com',
		port: 465,
		secure: true,
		auth: {
			user: config.smtpEmail,
			// Google displays App Passwords in spaced groups; the spaces are not part of it.
			pass: config.smtpPassword!.replace(/\s+/g, ''),
		},
		connectionTimeout: 7000,
		greetingTimeout: 7000,
		socketTimeout: 9000,
		// Message content may never pull in local files or remote URLs.
		disableFileAccess: true,
		disableUrlAccess: true,
	});

	const info = await transport.sendMail({
		from: { name: 'Sameer Mahato Portfolio', address: config.smtpEmail! },
		to: { name: '', address: to },
		replyTo: { name: '', address: replyTo },
		subject: email.subject,
		text: email.text,
		html: email.html,
		// Artwork travels inside the email, so nothing is fetched when it is opened.
		attachments: email.images.map((name) => ({
			cid: contentId(name),
			filename: `${name}.png`,
			content: Buffer.from(ASSETS[name].png, 'base64'),
			contentType: 'image/png',
			contentDisposition: 'inline' as const,
		})),
		// The same delivery keeps the same Message-ID across retries.
		messageId: `<${messageKey}@portfolio.mail>`,
	});
	if (!info.accepted?.length) throw Object.assign(new Error('Recipient refused'), { code: 'EENVELOPE', responseCode: 550 });
}
