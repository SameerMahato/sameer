/**
 * Draws the phone artwork used in the emails and writes it to src/server/email/assets.ts.
 * Pictures keep their colours in every mail app, including Gmail's dark mode.
 * Run after changing a design: node scripts/email-assets.mjs
 */
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const WIDTH = 360;
const SCALE = 3;
const INK = '#0c1212';
const PURPLE = '#6c66f0';
const LIME = '#d4f06d';
const GREY = '#6e737c';
const FONT = "'SF Pro Display','SF Pro Text','Helvetica Neue',Helvetica,Arial,sans-serif";

const text = (x, y, value, size, { weight = 400, fill = INK, anchor = 'start', spacing = 0 } = {}) =>
	`<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${value.replace(/&/g, '&amp;')}</text>`;

// The Dynamic Island and the status icons, in iPhone proportions.
const island = `
<rect x="119" y="10" width="122" height="35" rx="17.5" fill="#000"/>
<circle cx="219" cy="27.5" r="6" fill="#0d1017"/><circle cx="219" cy="27.5" r="2.6" fill="#1b2744"/><circle cx="217.8" cy="26.4" r=".8" fill="#5a6b99"/>
`;
const statusIcons = `
<g fill="${INK}">
<rect x="268" y="29" width="3.2" height="4.5" rx="1"/><rect x="272.8" y="26.8" width="3.2" height="6.7" rx="1"/><rect x="277.6" y="24.4" width="3.2" height="9.1" rx="1"/><rect x="282.4" y="22" width="3.2" height="11.5" rx="1"/>
<path d="M298 22.2c3.3 0 6.3 1.3 8.5 3.4l-1.7 1.8c-1.8-1.7-4.2-2.7-6.8-2.7s-5 1-6.8 2.7l-1.7-1.8c2.2-2.1 5.2-3.4 8.5-3.4zm0 4.9c2 0 3.800.8 5.1 2l-1.8 1.8c-.9-.8-2-1.300-3.3-1.300s-2.4.5-3.3 1.300l-1.800-1.8c1.300-1.200 3.100-2 5.100-2zm0 4.800c.6 0 1.200.2 1.700.7L298 34.4l-1.700-1.800c.5-.5 1.100-.7 1.700-.7z"/>
<rect x="314.500" y="22.200" width="23" height="11.600" rx="3.4" fill="none" stroke="${INK}" stroke-opacity=".38" stroke-width="1.100"/><rect x="316.500" y="24.200" width="19" height="7.600" rx="1.9"/><path d="M339 26v4c.9-.3 1.5-1.100 1.5-2s-.6-1.700-1.500-2z" fill-opacity=".45"/>
</g>`;

const chevron = `<path d="M27 22 L18 31.500 L27 41" fill="none" stroke="${PURPLE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const avatar = (letter) => `<defs><linearGradient id="a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f8aff"/><stop offset="1" stop-color="#554ed6"/></linearGradient></defs><circle cx="180" cy="30" r="26" fill="url(#a)"/>${text(180, 39.500, letter, 26, { weight: 600, fill: '#fff', anchor: 'middle' })}`;
const info = `<circle cx="333" cy="31" r="11" fill="none" stroke="${PURPLE}" stroke-width="2"/>${text(333, 36.5, 'i', 15, { weight: 700, fill: PURPLE, anchor: 'middle' })}`;

// The conversation header of a messaging app.
const navigation = (letter, name, detail) => `${chevron}${avatar(letter)}${info}
${text(180, 74, name, 15, { weight: 700, anchor: 'middle' })}
${text(180, 91, detail, 11.500, { fill: GREY, anchor: 'middle' })}
<rect x="0" y="103" width="${WIDTH}" height="1" fill="#d9dae1"/>`;

const title = (first, last, highlightWidth) => `
${text(14, 34, first, 27, { weight: 800, spacing: -0.7 })}
<rect x="12" y="45" width="${highlightWidth}" height="37" rx="11" fill="${LIME}"/>
${text(23, 72, last, 27, { weight: 800, spacing: -0.7 })}`;

const pill = (label, fill, color) => `<rect x="0.500" y="0.500" width="${WIDTH - 1}" height="51" rx="25.500" fill="${fill}"/>${text(180, 32, label, 16, { weight: 700, fill: color, anchor: 'middle' })}`;

const ASSETS = {
	island: { height: 54, x: 119, width: 122, alt: '', svg: island },
	statusIcons: { height: 54, x: 262, width: 82, alt: '', svg: statusIcons },
	// One picture per character, so the status bar can show the real time.
	...Object.fromEntries(
		[...'0123456789'].map((digit) => [
			`digit${digit}`,
			{ height: 22, width: 10, alt: digit, svg: text(5, 17, digit, 16.5, { weight: 700, anchor: 'middle' }) },
		]),
	),
	colon: { height: 22, width: 5, alt: ':', svg: text(2.5, 16, ':', 16.5, { weight: 700, anchor: 'middle' }) },
	navSender: { height: 104, alt: 'Sameer Mahato, iOS & Flutter Developer', svg: navigation('S', 'Sameer Mahato', 'iOS & Flutter Developer') },
	navInbox: { height: 104, alt: 'Portfolio Inbox', svg: navigation('P', 'Portfolio Inbox', 'New message from your website') },
	titleThanks: { height: 90, alt: 'Thanks for reaching out!', svg: title('Thanks for', 'reaching out!', 202) },
	titleOpportunity: { height: 90, alt: 'Thanks for reaching out about an opportunity!', svg: title('Thanks for reaching out', 'about a role!', 188) },
	titleProject: { height: 90, alt: 'Thanks for sharing your project!', svg: title('Thanks for sharing', 'your project!', 200) },
	titleCollaborate: { height: 90, alt: 'Thanks for reaching out to collaborate!', svg: title('Thanks for reaching out', 'to collaborate!', 214) },
	titleEnquiry: { height: 90, alt: 'New Portfolio Enquiry', svg: title('New Portfolio', 'Enquiry', 126) },
	buttonLinkedIn: { height: 52, alt: 'Connect on LinkedIn', svg: pill('Connect on LinkedIn  →', INK, '#ffffff') },
	buttonResume: { height: 52, alt: 'View my résumé', svg: pill('View my résumé  →', LIME, INK) },
	buttonReply: { height: 52, alt: 'Reply to Visitor', svg: pill('Reply to Visitor  →', PURPLE, '#ffffff') },
	ignore: {
		height: 34,
		alt: "If you didn't send this message, you can safely ignore this email.",
		svg: `${text(180, 13, "If you didn't send this message,", 11.500, { fill: GREY, anchor: 'middle' })}${text(180, 29, 'you can safely ignore this email.', 11.500, { fill: GREY, anchor: 'middle' })}`,
	},
};

const entries = [];
for (const [name, { height, width = WIDTH, x = 0, alt, svg }] of Object.entries(ASSETS)) {
	const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * SCALE}" height="${height * SCALE}" viewBox="${x} 0 ${width} ${height}">${svg}</svg>`;
	const png = await sharp(Buffer.from(source)).png({ compressionLevel: 9, palette: true, quality: 95 }).toBuffer();
	entries.push(`	${name}: { width: ${width}, height: ${height}, alt: ${JSON.stringify(alt)}, png: '${png.toString('base64')}' },`);
	if (process.argv[2]) writeFileSync(`${process.argv[2]}/${name}.png`, png);
}

writeFileSync(
	new URL('../src/server/email/assets.ts', import.meta.url),
	`// Generated by scripts/email-assets.mjs. Do not edit by hand.
export const ASSETS = {
${entries.join('\n')}
} as const;
export type AssetName = keyof typeof ASSETS;
`,
);
console.log('wrote', entries.length, 'assets');
