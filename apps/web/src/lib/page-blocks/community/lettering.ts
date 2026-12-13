/** Tiny hand-lettered capitals. Each octal digit is one 3-pixel scan line. */
const letters: Record<string, string> = {
	A: '25755',
	B: '65656',
	C: '34443',
	D: '65556',
	E: '74647',
	F: '74644',
	G: '34553',
	H: '55755',
	I: '72227',
	J: '11152',
	K: '55655',
	L: '44447',
	M: '57755',
	N: '57555',
	O: '25552',
	P: '65644',
	Q: '25573',
	R: '65655',
	S: '34216',
	T: '72222',
	U: '55557',
	V: '55552',
	W: '55775',
	X: '55255',
	Y: '55222',
	Z: '71247',
	'0': '75557',
	'1': '26227',
	'2': '71247',
	'3': '71217',
	'4': '55711',
	'5': '74616',
	'6': '34755',
	'7': '71122',
	'8': '75757',
	'9': '55716',
	' ': '00000',
	'.': '00002',
	'/': '11244',
	'!': '22202',
	'?': '61202',
	':': '02020',
	'-': '00700',
	'+': '02720',
	'&': '24256',
	'*': '05250',
	"'": '22000',
	_: '00007'
};

/** Balance long labels at a word break instead of squashing the type. */
export function lettering(label: string, width: number) {
	const lines = label.trim().split('\n');
	if (lines.length > 1) return lines.slice(0, 2);
	const text = lines[0];
	if (text.length * 6 <= width) return lines;
	const breaks = Array.from(text.matchAll(/\s+/g), (match) => match.index);
	const middle = text.length / 2;
	const at = breaks.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
	return at === undefined ? lines : [text.slice(0, at), text.slice(at).trimStart()];
}

/** Fall back to the browser's fonts for other alphabets and symbols. */
export function pixelType(label: string, width: number, size: number, center: number, y: number) {
	const text = label.toUpperCase();
	const units = text.length * 4 - 1;
	if (units > width || units < 1) return;
	const h = Math.max(1, Math.round(size / 5)),
		w = Math.min(Math.floor(width / units), h);
	const left = Math.round(center - (units * w) / 2),
		top = Math.round(y - 2.5 * h);
	let path = '';
	for (let i = 0; i < text.length; i++) {
		const glyph = letters[text[i]];
		if (!glyph) return;
		for (let row = 0; row < 5; row++)
			for (let col = 0; col < 3; col++) {
				if (Number(glyph[row]) & (4 >> col))
					path += `M${left + (4 * i + col) * w} ${top + row * h}h${w}v${h}h-${w}z`;
			}
	}
	return path;
}
