// Small pen drawings in a 256-unit sketchbook. Paths are authored here, never read from records.
type Ink = CanvasRenderingContext2D;
const red = '#e63529';
const blue = '#1844b1';
const gold = '#ffbd27';
function line(c: Ink, d: string, color: string, width: number) {
	c.lineCap = c.lineJoin = 'round';
	c.strokeStyle = color;
	c.lineWidth = width;
	c.stroke(new Path2D(d));
}
function fill(c: Ink, d: string, color: string) {
	c.fillStyle = color;
	c.fill(new Path2D(d));
}

// Keep the fibres in exactly the same places in thumbnails and finished PNGs.
function grain(c: Ink) {
	let seed = 798;
	const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
	c.globalCompositeOperation = 'source-atop';
	for (let i = 0; i < 6200; i++) {
		c.fillStyle = i % 2 ? '#7c461721' : '#fffceb59';
		c.fillRect(random() * 256, random() * 256, random() * 3, 0.9);
	}
}
function tape(c: Ink, checks: boolean) {
	c.translate(128, 128);
	c.rotate(checks ? 0.09 : -0.13);
	c.translate(-128, -128);
	c.clip(
		new Path2D(
			'M10 91 L245 94 239 99 246 105 241 115 246 122 239 126 245 137 240 144 246 151 241 155 246 164 10 162 16 153 11 146 16 139 8 130 14 122 11 112 18 105 12 100 15 96Z'
		)
	);
	c.fillStyle = checks ? '#ffebdfdc' : '#ffda79eb';
	c.fillRect(0, 0, 256, 256);
	if (checks) {
		c.fillStyle = '#e8263580';
		for (let i = 0; i < 256; i += 26) {
			c.fillRect(i, 0, 13, 256);
			c.fillRect(0, i, 256, 13);
		}
	} else {
		for (let i = -10; i < 270; i += 30) line(c, `M${i} 85 q-9 36 -39 89`, '#e78421', 6);
	}
	grain(c);
}
function scrap(c: Ink) {
	c.translate(128, 128);
	c.rotate(-0.11);
	c.translate(-128, -128);
	c.clip(
		new Path2D(
			'M36 37 L72 39 83 36 90 40 127 36 148 39 192 35 218 40 217 98 220 119 217 148 220 183 211 192 201 189 185 198 174 194 155 206 148 202 118 209 104 205 87 213 77 210 66 215 36 211 Z'
		)
	);
	c.fillStyle = '#fffae8';
	c.fillRect(0, 0, 256, 256);
	for (let i = 43; i < 219; i += 17) line(c, `M${i} 35v190 M30 ${i}h200`, '#8ebadd', 1.2);
	line(c, 'M62 36v192', '#fb8b82', 1.5);
	grain(c);
	c.globalCompositeOperation = 'destination-out';
	for (let y = 53; y < 210; y += 34) {
		c.beginPath();
		c.arc(46, y, 6, 0, 2 * Math.PI);
		c.fillStyle = 'black';
		c.fill();
		c.fillRect(32, y - 1, 15, 2);
	}
	c.globalCompositeOperation = 'source-over';
	line(
		c,
		'M137 172 C31 91 113 54 133 105 C161 50 231 94 133 171 M135 168 C53 101 100 67 131 103',
		red,
		6
	);
}
function note(c: Ink) {
	// Two lines of joined handwriting, “love this!”
	line(
		c,
		'M44 98 C77 70 86 5 64 43 C46 78 39 129 80 82 C83 65 100 63 96 81 C87 106 64 95 85 72 C100 82 110 69 114 64 Q104 115 135 58 Q134 78 151 68 C177 58 154 42 148 73 Q145 95 188 63',
		blue,
		6.5
	);
	line(
		c,
		'M83 112 Q58 204 107 146 M51 143 L104 132 M98 177 C113 137 137 82 120 111 Q108 121 103 166 C144 111 111 193 147 149 M154 135 Q138 182 175 143 M159 119 l1 -4 M193 128 C156 140 198 145 185 159 Q177 170 165 159 M216 101 L204 140 M201 157 l-1 4',
		blue,
		6.5
	);
	line(c, 'M49 208 Q104 183 215 188 M116 206 L197 197', red, 5);
}
export const marks = [
	{
		name: 'Loop arrow',
		tags: 'red pen point curve',
		draw: (c: Ink) => {
			line(
				c,
				'M19 92 C47 180 158 186 140 124 C121 71 52 157 133 170 Q188 177 228 75 M161 96 Q201 87 231 67 Q220 103 230 136',
				red,
				9
			);
			line(c, 'M18 88 Q40 149 88 149 M200 130 L226 85', red, 4);
		}
	},
	{ name: 'Honey tape', tags: 'yellow stripe washi', draw: (c: Ink) => tape(c, false) },
	{ name: 'Love this!', tags: 'handwriting handwritten note margin blue pen', draw: note },
	{
		name: 'Double underline',
		tags: 'red pen line emphasis',
		draw: (c: Ink) => {
			fill(
				c,
				'M9 135 Q115 102 244 112 L248 117 Q132 116 11 146 Z M53 148 Q137 126 215 130 Q134 138 62 155 Z',
				red
			);
			line(c, 'M32 131 Q159 102 233 112', red, 3);
		}
	},
	{ name: 'Notebook heart', tags: 'torn paper scrap graph love', draw: scrap },
	{ name: 'Gingham tape', tags: 'check pink washi plaid', draw: (c: Ink) => tape(c, true) },
	{
		name: 'Ink circle',
		tags: 'blue pen highlight oval',
		draw: (c: Ink) => {
			line(
				c,
				'M155 66 C20 74 -44 205 127 185 C260 171 285 40 124 72 C-22 103 -8 213 172 171',
				blue,
				6
			);
			line(c, 'M192 49 l13 -23 M209 56 l27 -13 M216 71 l27 1', blue, 7);
		}
	},
	{
		name: 'Pencil stars',
		tags: 'gold yellow spark doodle',
		draw: (c: Ink) => {
			fill(
				c,
				'M95 35 Q98 122 179 129 Q106 142 89 225 Q83 146 12 140 Q83 126 95 35Z M192 14 Q198 65 244 69 Q205 75 188 123 Q181 75 148 68 Q183 60 192 14Z',
				gold
			);
			line(
				c,
				'M96 35 Q83 130 9 139 Q90 151 89 224 Q102 146 174 131 Q98 115 96 35 M187 155 l-8 64 M150 192 l67 -12 M165 169 l38 39 M163 213 l40 -53',
				'#ea761c',
				5
			);
		}
	}
];

export function drawMark(mark: (typeof marks)[number], size: number) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = size;
	const c = canvas.getContext('2d')!;
	c.scale(size / 256, size / 256);
	mark.draw(c);
	return canvas;
}
