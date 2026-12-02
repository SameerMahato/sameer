/** Local stand-in for Gmail: speaks just enough SMTP to capture what would be sent. */
import net from 'node:net';

export function startStub({ port = 0, delayMs = 0 } = {}) {
	// rejections maps a recipient address to the SMTP code it should receive.
	const state = { messages: [], failAuth: false, rejections: new Map(), delayMs };
	const server = net.createServer((socket) => {
		let buffer = '';
		let data = null;
		let envelope = { to: [] };
		const say = (line) => socket.writable && socket.write(`${line}\r\n`);
		say('220 stub');
		socket.on('data', (chunk) => {
			buffer += chunk.toString('utf8');
			let end;
			while ((end = buffer.indexOf('\r\n')) >= 0) {
				const line = buffer.slice(0, end);
				buffer = buffer.slice(end + 2);
				if (data !== null) {
					if (line === '.') {
						const message = { ...envelope, raw: data.join('\n') };
						data = null;
						setTimeout(() => {
							state.messages.push(message);
							say('250 queued');
						}, state.delayMs);
					} else data.push(line.startsWith('..') ? line.slice(1) : line);
					continue;
				}
				const command = line.toUpperCase();
				if (command.startsWith('EHLO')) say('250-stub\r\n250 AUTH PLAIN');
				else if (command.startsWith('AUTH')) say(state.failAuth ? '535 bad credentials SECRET-SERVER-DETAIL' : '235 ok');
				else if (command.startsWith('MAIL FROM')) {
					envelope = { to: [] };
					say('250 ok');
				} else if (command.startsWith('RCPT TO')) {
					const address = /<([^>]*)>/.exec(line)?.[1] ?? '';
					const code = state.rejections.get(address);
					if (code) say(`${code} refused`);
					else {
						envelope.to.push(address);
						say('250 ok');
					}
				} else if (command === 'DATA') {
					data = [];
					say('354 go');
				} else if (command === 'QUIT') {
					say('221 bye');
					socket.end();
				} else say('250 ok');
			}
		});
		socket.on('error', () => {});
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ state, server, port: server.address().port })));
}

/** Decodes headers and quoted-printable / base64 parts so tests can read them. */
export function readMessage(raw) {
	const unfolded = raw.replace(/\n[ \t]+/g, ' ');
	const words = (value = '') =>
		value.replace(/=\?UTF-8\?([BQ])\?([^?]*)\?=\s*/gi, (_, kind, body) =>
			kind.toUpperCase() === 'B'
				? Buffer.from(body, 'base64').toString()
				: decodeQuoted(body.replace(/_/g, ' ')),
		);
	const header = (name) => words(new RegExp(`^${name}: (.*)$`, 'mi').exec(unfolded)?.[1]);
	const part = (type) => {
		const match = new RegExp(`Content-Type: ${type}[\\s\\S]*?\\n\\n([\\s\\S]*?)(?=\\n--|$)`, 'i').exec(raw);
		if (!match) return '';
		const head = match[0].slice(0, match[0].indexOf('\n\n'));
		if (/base64/i.test(head)) return Buffer.from(match[1].replace(/\s/g, ''), 'base64').toString();
		return /quoted-printable/i.test(head) ? decodeQuoted(match[1].replace(/=\n/g, '')) : match[1];
	};
	return { subject: header('Subject'), replyTo: header('Reply-To'), to: header('To'), messageId: header('Message-ID'), text: part('text/plain'), html: part('text/html') };
}

const decodeQuoted = (value) =>
	Buffer.from(value.replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1').toString('utf8');
