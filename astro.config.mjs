// @ts-check
import { defineConfig, envField } from 'astro/config';
import vercel from '@astrojs/vercel';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';

const secret = () => envField.string({ context: 'server', access: 'secret', optional: true });

// https://astro.build/config
export default defineConfig({
	// The live address, used for canonical links and sharing tags when set at build time.
	site:
		process.env.PUBLIC_SITE_URL ||
		(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined),
	// Public pages stay static; the API and /admin run on the server.
	adapter: vercel(),
	// React is only used for interactive islands, such as the project gallery.
	integrations: [react()],
	env: {
		schema: {
			// Server settings are read at runtime only. See .env.example.
			SMTP_EMAIL: secret(),
			SMTP_PASSWORD: secret(),
			CONTACT_EMAIL: secret(),
			DATABASE_URL: secret(),
			DATABASE_AUTH_TOKEN: secret(),
			APP_SECRET: secret(),
			ADMIN_PASSWORD_HASH: secret(),
			CRON_SECRET: secret(),
			PUBLIC_SITE_URL: secret(),
			ANALYTICS_RETENTION_DAYS: envField.number({ context: 'server', access: 'secret', optional: true, min: 1 }),
			ENQUIRY_RETENTION_DAYS: envField.number({ context: 'server', access: 'secret', optional: true, min: 30 }),
			// "required" shows a consent prompt before any statistics are collected.
			PUBLIC_ANALYTICS_CONSENT: envField.enum({
				context: 'client',
				access: 'public',
				values: ['required', 'not-required', 'off'],
				// Statistics are off, so visitors are not asked anything. Set "required" to ask and count again.
				default: 'off',
			}),
		},
	},
	server: {
		host: '127.0.0.1',
		port: 4321,
	},
	vite: {
		plugins: [tailwindcss()],
		server: {
			allowedHosts: true,
			watch: {
				// Cursor/agent edits can miss native FSEvents; polling keeps HMR reliable.
				usePolling: true,
				interval: 300,
			},
		},
	},
});
