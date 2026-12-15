/** Read only fields intended for the face of the card. Never regenerate the download from these. */
function text(value = '') {
	return value.replace(/\\([nN,;\\])/g, (_, c) => (/[nN]/.test(c) ? ' ' : c)).trim();
}

function parts(value = '') {
	return (value.match(/(?:\\.|[^;\\])*(?:;|$)/g) ?? []).map((part) => text(part.replace(/;$/, '')));
}

function email(value: string) {
	const [local, domain, extra] = value.split('@');
	if (
		extra !== undefined ||
		!domain ||
		!domain.includes('.') ||
		value.length > 254 ||
		local.length > 64 ||
		!/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*$/i.test(local)
	)
		return;
	if (validHost(domain)) return `mailto:${value}`;
}

function phone(value: string) {
	if (!/^\+?(?:\d|[ .-]|\(\d+\))+$/.test(value)) return;
	const number = value.replace(/[ ().-]/g, '');
	if (/^(?:\+[1-9]|\d)\d{2,14}$/.test(number)) return `tel:${number}`;
}

function validHost(domain: string) {
	return (
		domain.includes('.') &&
		domain.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))
	);
}

function website(value: string) {
	if (!/^https?:\/\/[^/]/i.test(value) || /[\s\\]|\p{Cc}/u.test(value)) return;
	try {
		const url = new URL(value);
		if (!url.username && !url.password && validHost(url.hostname)) return url.href;
	} catch {
		/* Invalid authored URL. */
	}
}

export function contactOf(source: string) {
	const lines = source
		.replace(/\r\n?/g, '\n')
		.replace(/\n[ \t]/g, '')
		.trim()
		.split('\n');
	const fields = new Map<string, string[]>();
	const valid =
		/^BEGIN:VCARD$/i.test(lines[0]) &&
		/^END:VCARD$/i.test(lines.at(-1) ?? '') &&
		!lines.slice(1, -1).some((line) => /^(?:BEGIN|END):/i.test(line));
	let available = false;
	if (valid)
		for (const line of lines.slice(1, -1)) {
			// Group prefixes, quoted parameter values (which may contain colons), then the value.
			const match = /^(?:[\w-]+\.)?([\w-]+)(;(?:[^:"]|"[^"]*")*)?:(.*)$/i.exec(line);
			if (!match) continue;
			const key = match[1].toUpperCase();
			const value = match[3].trim();
			if (!value || key === 'VERSION') continue;
			available = true;
			if (
				!['FN', 'N', 'ORG', 'TITLE', 'TEL', 'EMAIL', 'URL'].includes(key) ||
				/;encoding=/i.test(match[2])
			)
				continue;
			if (!fields.has(key)) fields.set(key, []);
			fields.get(key)!.push(value);
		}
	const first = (key: string) => fields.get(key)?.[0];
	const [family, given, middle, prefix, suffix] = parts(first('N'));
	const name =
		text(first('FN')) || [prefix, given, middle, family, suffix].filter(Boolean).join(' ');
	const org = parts(first('ORG'))[0];
	const title = text(first('TITLE'));
	const actions = [] as { kind: 'EMAIL' | 'TEL' | 'URL'; label: string; href: string }[];
	for (const kind of ['EMAIL', 'TEL', 'URL'] as const) {
		for (const field of fields.get(kind) ?? []) {
			const label =
				kind === 'TEL'
					? field.replace(/^tel:/i, '')
					: kind === 'EMAIL'
						? field.replace(/^mailto:/i, '')
						: field;
			const href = { EMAIL: email, TEL: phone, URL: website }[kind](label);
			if (!href) continue;
			actions.push({ kind, label, href });
			break;
		}
	}
	return {
		name,
		org,
		title,
		actions,
		available
	};
}

// qr-code-styling 1.x uses qrcode-generator's byte mode (low byte per JS character).
export function qrBytes(source: string) {
	const bytes = new TextEncoder().encode(source);
	return bytes.length <= 1663 ? String.fromCharCode(...bytes) : undefined; // Version 40, ECC Q
}
