/**
 * Email drawn as a real iPhone: titanium frame, light screen, website colours.
 *
 * Gmail on iPhone recolours emails in dark mode. To keep this design:
 * 1. surfaces are painted with gradients, which Gmail leaves alone;
 * 2. anything written on the light screen is a picture (see scripts/email-assets.mjs);
 * 3. live text sits on coloured bubbles, in blend-mode wrappers that keep it white.
 */
import { ASSETS, type AssetName } from './assets.ts';

export const COLORS = {
	frame: '#85888f',
	frameInner: '#33363b',
	bezel: '#050506',
	screen: '#f4f4f8',
	ink: '#101818',
	line: '#2c3939',
	purple: '#6c66f0',
	lime: '#d4f06d',
	pink: '#ff9e9e',
	gold: '#eaba2b',
	white: '#ffffff',
	soft: '#e4e3ff',
	muted: '#a3adac',
};

const FONT = "-apple-system,BlinkMacSystemFont,'SF Pro Text','Segoe UI',Roboto,Helvetica,Arial,sans-serif";
const WRAP = 'word-break:break-word;overflow-wrap:anywhere;';

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const lines = (value: string) => escapeHtml(value).replace(/\n/g, '<br>');

export const contentId = (name: AssetName) => `${name}@portfolio`;

const paint = (color: string) => `background-color:${color};background-image:linear-gradient(${color},${color});`;
const table = (inner: string, style = '', extra = 'width="100%"') =>
	`<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${extra} style="border-collapse:separate;${extra.includes('width="100%"') ? 'width:100%;table-layout:fixed;' : ''}${style}">${inner}</table>`;
const row = (inner: string, style = '', extra = '') => `<tr><td ${extra} style="${style}">${inner}</td></tr>`;

/** White text that stays white when Gmail inverts colours. */
const text = (html: string, style: string) =>
	`<div class="gm-screen"><div class="gm-diff"><div style="font-family:${FONT};${WRAP}${style}">${html}</div></div></div>`;

/** A small filled shape: dots and bars. */
const shape = (width: number, height: number, color: string, radius = height / 2) =>
	`<div style="display:inline-block;vertical-align:bottom;width:${width}px;height:${height}px;border-radius:${radius}px;${paint(color)}font-size:0;line-height:0;">&nbsp;</div>`;

/** One of the drawn pictures, scaled to the width of the screen. */
export const picture = (name: AssetName) =>
	`<img src="cid:${contentId(name)}" width="${ASSETS[name].width}" alt="${escapeHtml(ASSETS[name].alt)}" style="display:block;width:100%;max-width:100%;height:auto;border:0;outline:none;font-family:${FONT};font-size:14px;color:${COLORS.ink};">`;

/** A picture at its own size, for the parts of the status bar. */
const icon = (name: AssetName) =>
	`<img src="cid:${contentId(name)}" width="${ASSETS[name].width}" height="${ASSETS[name].height}" alt="${escapeHtml(ASSETS[name].alt)}" style="display:inline-block;vertical-align:middle;max-width:100%;height:auto;border:0;outline:none;">`;

/** iPhone status bar showing the given time, e.g. "11:03". */
function statusBar(time: string) {
	const clock = [...time]
		.map((character) => icon(character === ':' ? 'colon' : (`digit${character}` as AssetName)))
		.join('');
	const cell = (width: string, content: string) =>
		`<td width="${width}" align="center" valign="middle" style="font-size:0;line-height:0;white-space:nowrap;">${content}</td>`;
	return table(`<tr>${cell('30%', clock)}${cell('40%', icon('island'))}${cell('30%', icon('statusIcons'))}</tr>`);
}

export const pictureButton = (name: AssetName, href: string) =>
	`<div style="padding:0 0 9px;"><a href="${escapeHtml(href)}" style="display:block;text-decoration:none;">${picture(name)}</a></div>`;

/** A chat bubble. "mine" sits on the right in purple, the other side on the left in ink. */
export function bubble(html: string, side: 'left' | 'right', label = '') {
	const fill = side === 'right' ? COLORS.purple : COLORS.ink;
	const corner = side === 'right' ? 'border-bottom-right-radius:5px;' : 'border-bottom-left-radius:5px;';
	const content = `${label ? text(escapeHtml(label), `padding-bottom:4px;font-size:10px;line-height:1.4;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${COLORS.soft};`) : ''}${text(html, `font-size:15px;line-height:1.5;color:${COLORS.white};`)}`;
	const body = table(row(content, `padding:10px 15px 11px;border-radius:20px;${corner}${paint(fill)}`, `bgcolor="${fill}"`));
	const space = '<td width="13%" style="font-size:0;line-height:0;">&nbsp;</td>';
	const cell = `<td width="87%" valign="top">${body}</td>`;
	return table(`<tr>${side === 'right' ? space + cell : cell + space}</tr>`, 'margin:0 0 8px;');
}

export const say = (value: string) => bubble(lines(value), 'left');
export const quote = (label: string, message: string, side: 'left' | 'right') => bubble(lines(message), side, label);

export type Field = [name: string, value: string | undefined, href?: string];

/** A window-style card, like the ones on the website. Empty values are left out. */
export function fieldCard(title: string, fields: Field[]) {
	const present = fields.filter((field): field is [string, string, string?] => Boolean(field[1]));
	if (!present.length) return '';
	const bar = table(
		`<tr><td width="52" valign="middle" style="white-space:nowrap;">${shape(8, 8, COLORS.pink)}&nbsp;${shape(8, 8, COLORS.gold)}&nbsp;${shape(8, 8, COLORS.lime)}</td><td valign="middle">${text(escapeHtml(title), `font-size:11px;line-height:1.4;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:${COLORS.white};text-align:right;`)}</td></tr>`,
		'margin:0 0 6px;',
	);
	const rows = present
		.map(([name, value, href]) => {
			const shown = href
				? `<a href="${escapeHtml(href)}" style="color:${COLORS.white};text-decoration:underline;">${escapeHtml(value)}</a>`
				: lines(value);
			return row(
				`<div style="height:1px;${paint(COLORS.line)}font-size:0;line-height:0;">&nbsp;</div>${text(escapeHtml(name), `padding-top:8px;font-size:11px;line-height:1.4;color:${COLORS.muted};`)}${text(shown, `padding-bottom:8px;font-size:14px;line-height:1.5;font-weight:600;color:${COLORS.white};`)}`,
			);
		})
		.join('');
	return table(row(`${bar}${table(rows)}`, `padding:12px 14px 4px;border-radius:20px;${paint(COLORS.ink)}`, `bgcolor="${COLORS.ink}"`), 'margin:0 0 6px;');
}

export interface Shell {
	title: string;
	preheader: string;
	/** The real time for the status bar, "h:mm". */
	time: string;
	/** Conversation header and large title, as pictures. */
	header: AssetName;
	heading: AssetName;
	body: string;
}

/** Wraps content in rounded, painted layers. */
const layer = (inner: string, color: string, padding: string, radius: number) =>
	table(row(inner, `padding:${padding};border-radius:${radius}px;${paint(color)}`, `bgcolor="${color}"`));

export function shell({ title, preheader, time, header, heading, body }: Shell) {
	const homeIndicator = `<div style="padding:14px 0 3px;text-align:center;">${shape(130, 5, COLORS.bezel, 3)}</div>`;
	const screen = `${statusBar(time)}${picture(header)}${picture(heading)}<div style="padding:6px 10px 0;">${body}</div>${homeIndicator}`;

	// Outer to inner: titanium edge, shadow line, black bezel, screen.
	const phone = layer(
		layer(layer(layer(screen, COLORS.screen, '2px 0 5px', 42), COLORS.bezel, '7px', 49), COLORS.frameInner, '1px', 50),
		COLORS.frame,
		'2px',
		52,
	);
	// Side buttons: action and volume on the left, power on the right.
	const key = (height: number) => `<div style="width:3px;height:${height}px;${paint(COLORS.frame)}font-size:0;line-height:0;">&nbsp;</div>`;
	const gap = (height: number) => `<div style="height:${height}px;font-size:0;line-height:0;">&nbsp;</div>`;
	const device = table(
		`<tr><td width="3" valign="top" style="width:3px;font-size:0;line-height:0;">${gap(96)}${key(24)}${gap(18)}${key(46)}${gap(10)}${key(46)}</td><td valign="top">${phone}</td><td width="3" valign="top" style="width:3px;font-size:0;line-height:0;">${gap(150)}${key(72)}</td></tr>`,
		'max-width:390px;margin:0 auto;',
		'width="100%" align="center"',
	);

	return `<!doctype html>
<html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(title)}</title>
<style>
body{margin:0;padding:0;}
a{word-break:break-word;}
u + .body .gm-screen{background:#000;mix-blend-mode:screen;}
u + .body .gm-diff{background:#000;mix-blend-mode:difference;}
</style>
</head>
<body class="body" bgcolor="#ffffff" style="margin:0;padding:0;${paint('#ffffff')}-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
<!-- A white page with room around the phone. Painted with a gradient so dark-mode mail apps leave it white. -->
${table(
	row(
		`<div style="max-width:390px;margin:0 auto;padding:0;filter:drop-shadow(0 18px 28px rgba(16,24,24,0.22));">
<!--[if mso]><table role="presentation" width="390" cellpadding="0" cellspacing="0" border="0" align="center"><tr><td><![endif]-->${device}<!--[if mso]></td></tr></table><![endif]-->
</div>`,
		`padding:28px 22px 36px;${paint('#ffffff')}`,
		'align="center" bgcolor="#ffffff"',
	),
	paint('#ffffff'),
)}
</body>
</html>`;
}

/** The pictures a finished email refers to, so only those are attached. */
export const picturesIn = (html: string) =>
	(Object.keys(ASSETS) as AssetName[]).filter((name) => html.includes(`cid:${contentId(name)}`));
