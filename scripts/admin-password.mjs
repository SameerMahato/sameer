/**
 * Sets the dashboard password. Run: npm run admin:password
 * Writes only a hash to .env.local, and creates APP_SECRET and CRON_SECRET if missing.
 */
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { hashPassword } from '../src/lib/auth.ts';

const file = new URL('../.env.local', import.meta.url);

function ask(question) {
	return new Promise((resolve) => {
		const input = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
		process.stdout.write(question);
		// Nothing typed is echoed to the screen.
		input._writeToOutput = () => {};
		input.question('', (answer) => {
			input.close();
			process.stdout.write('\n');
			resolve(answer);
		});
	});
}

if (!process.stdin.isTTY) {
	console.error('Run this in a terminal so the password can be typed privately.');
	process.exit(1);
}

const password = await ask('New dashboard password (at least 12 characters): ');
if (password.length < 12) {
	console.error('Use at least 12 characters. Nothing was changed.');
	process.exit(1);
}
if (password !== (await ask('Type it again: '))) {
	console.error('The passwords do not match. Nothing was changed.');
	process.exit(1);
}

let text = existsSync(file) ? readFileSync(file, 'utf8') : '';
const current = (name) => new RegExp(`^${name}=(.*)$`, 'm').exec(text)?.[1]?.trim() ?? '';
function set(name, value) {
	const line = `${name}=${value}`;
	text = new RegExp(`^${name}=.*$`, 'm').test(text)
		? text.replace(new RegExp(`^${name}=.*$`, 'm'), () => line)
		: `${text.replace(/\n*$/, text ? '\n' : '')}${line}\n`;
}

set('ADMIN_PASSWORD_HASH', hashPassword(password));
for (const name of ['APP_SECRET', 'CRON_SECRET']) {
	if (current(name).length < 32) set(name, randomBytes(32).toString('base64url'));
}
writeFileSync(file, text, { mode: 0o600 });
console.log('Saved to .env.local. Copy ADMIN_PASSWORD_HASH, APP_SECRET and CRON_SECRET into your host settings.');
