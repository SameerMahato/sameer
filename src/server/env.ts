import {
	ADMIN_PASSWORD_HASH,
	ANALYTICS_RETENTION_DAYS,
	APP_SECRET,
	CONTACT_EMAIL,
	CRON_SECRET,
	DATABASE_AUTH_TOKEN,
	DATABASE_URL,
	ENQUIRY_RETENTION_DAYS,
	PUBLIC_SITE_URL,
	SMTP_EMAIL,
	SMTP_PASSWORD,
} from 'astro:env/server';

/** The only place that reads server settings. */
export const config = {
	smtpEmail: SMTP_EMAIL,
	smtpPassword: SMTP_PASSWORD,
	contactEmail: CONTACT_EMAIL || SMTP_EMAIL,
	// A local file is only a safe default while developing: hosted file systems are wiped.
	databaseUrl: DATABASE_URL || (import.meta.env.DEV ? 'file:.data/portfolio.db' : ''),
	databaseToken: DATABASE_AUTH_TOKEN,
	appSecret: APP_SECRET && APP_SECRET.length >= 32 ? APP_SECRET : '',
	adminPasswordHash: ADMIN_PASSWORD_HASH,
	cronSecret: CRON_SECRET && CRON_SECRET.length >= 16 ? CRON_SECRET : '',
	siteUrl: (PUBLIC_SITE_URL || '').replace(/\/+$/, ''),
	analyticsRetentionDays: ANALYTICS_RETENTION_DAYS ?? 180,
	enquiryRetentionDays: ENQUIRY_RETENTION_DAYS ?? 730,
};
