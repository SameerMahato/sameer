import { defineConfig, devices } from '@playwright/test';

/** Browser tests against the production build. They use installed Google Chrome and a mail stand-in. */
export default defineConfig({
	testDir: './tests/e2e',
	fullyParallel: false,
	workers: 1,
	reporter: [['list']],
	use: { baseURL: 'http://localhost:4400', channel: 'chrome', trace: 'retain-on-failure' },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], channel: 'chrome', viewport: { width: 1440, height: 900 } } },
		{
			name: 'phone',
			use: { channel: 'chrome', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
		},
	],
	webServer: { command: 'node tests/helpers/serve.mjs', url: 'http://localhost:4400', reuseExistingServer: false },
});
