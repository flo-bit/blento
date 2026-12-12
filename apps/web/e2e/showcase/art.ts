// Original studies drawn in the isolated browser. Only the resulting raster files
// enter the draft, through the same pasteFile path as an ordinary image drop.
export async function illustration(name: string, wide = false) {
	const canvas = document.createElement('canvas');
	const w = (canvas.width = wide ? 1800 : 1000),
		h = (canvas.height = 1000);
	const c = canvas.getContext('2d', { willReadFrequently: true })!;
	let seed = Array.from(name).reduce((a, b) => (a * 31 + b.charCodeAt(0)) | 0, 43);
	const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
	const { sin, cos, PI } = Math;
	type Paint = string | CanvasGradient;
	function grad(...colors: string[]) {
		const g = c.createLinearGradient(0, 0, 0, h);
		colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v));
		return g;
	}
	function rect(color: Paint, x = 0, y = 0, width = w, height = h) {
		c.fillStyle = color;
		c.fillRect(x, y, width, height);
	}
	function oval(color: Paint, x: number, y: number, a: number, b = a, angle = 0) {
		c.beginPath();
		c.ellipse(x, y, a, b, angle, 0, 2 * PI);
		c.fillStyle = color;
		c.fill();
	}
	function path(color: Paint, points: number[], stroke = 0) {
		c.beginPath();
		for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
		if (stroke) {
			c.lineWidth = stroke;
			c.strokeStyle = color;
			c.stroke();
		} else {
			c.fillStyle = color;
			c.fill();
		}
	}
	function curve(color: Paint, d: string, stroke = 0) {
		const p = new Path2D(d);
		if (stroke) {
			c.lineWidth = stroke;
			c.strokeStyle = color;
			c.stroke(p);
		} else {
			c.fillStyle = color;
			c.fill(p);
		}
	}
	function around(x: number, y: number, angle: number, draw: () => void) {
		c.save();
		c.translate(x, y);
		c.rotate(angle);
		draw();
		c.restore();
	}
	function bird(x: number, y: number, s: number, color: string) {
		around(x, y, rand() * 0.45 - 0.22, () => {
			c.scale(s, s);
			curve(color, 'M-63 -15Q-40 -24 0 0Q35 -28 60 -19Q32 -17 0 9Q-25 -9 -63 -15');
		});
	}
	let grain = 22;
	if (name.startsWith('sea')) {
		// A contact sheet: layers of wind, silver grain, a long exposure under the pier.
		const i = Number(name.slice(-1));
		const warm = i === 2 || i === 4 || i === 5;
		const ink = '#101a21';
		const edge = [540, 350, 630, 435, 470, 510][i];
		rect(
			warm
				? grad('#914639', '#ffab72', '#ffdfb4', '#5b3534')
				: grad('#5b6d74', '#d9ded8', '#a7b3b0', '#1b2d36')
		);
		for (let j = 0; j < 1750; j++)
			oval(
				rand() > 0.5 ? '#fefffa05' : '#0a1c2604',
				w * rand(),
				rand() * edge,
				rand() * 300,
				rand() * 14
			);
		if (warm) oval('#fffcd0', 620, 315, i === 2 ? 72 : 31);
		rect(
			warm ? grad('#a15643', '#ce8564', '#2c2327') : grad('#c2c6c3', '#738389', '#09141b'),
			0,
			edge
		);
		for (let j = 0; j < 28000; j++) {
			const t = rand(),
				x = rand() * w,
				y = edge + t * (h - edge);
			const refl = warm && Math.abs(x - 620) < rand() * t * 170 + 13;
			rect(
				refl ? '#ffe89d82' : rand() > 0.42 ? '#0c182021' : '#fffedf26',
				x,
				y,
				(1 + t * 10) * rand() * 16,
				0.5 + t * rand() * 3
			);
		}
		function rock(x: number, y: number, size: number, depth: number) {
			const p = [x - size, y];
			let v = 0;
			for (let j = -size; j <= size; j++) {
				v = 0.965 * v + rand() * 2 - 1;
				p.push(
					x + j,
					y -
						Math.max(
							0,
							depth * (1 - (j / size) ** 2) * (1 + 0.12 * sin(j / 62) + 0.05 * sin(j / 17)) + v * 3
						)
				);
			}
			path(ink, p);
		}
		if (i === 0 || i === 2) {
			rock(w * 0.76, edge + 24, 320, 59);
			const x = w * 0.75,
				y = edge - 43;
			path('#e5dfce', [x - 12, y, x - 7, y - 56, x + 7, y - 56, x + 13, y]);
			rect(ink, x - 10, y - 64, 20, 11);
			rect('#fff4ac', x - 6, y - 62, 9, 6);
			path(ink, [x - 13, y - 64, x, y - 73, x + 13, y - 64]);
			rock(0, edge + 135, 410, 96);
		}
		if (i === 0 || i === 1) {
			for (let j = 0; j < 8; j++) {
				const k = 1 / (1 + j * 0.48),
					x = (i === 1 ? 150 : 230) + (1 - k) * w * 0.53,
					y = edge + 395 * k;
				rect(ink, x, y - 525 * k, 44 * k, 525 * k);
				rect('#15202a55', x - 6, y, 54 * k, 300 * k);
				for (let z = 0; z < 80; z++)
					rect('#10171f55', x - 45 * rand(), y + 220 * rand(), rand() * 130, 2);
			}
		}
		if (i === 3) {
			for (let j = 0; j < 20; j++)
				rock(w * rand(), edge + rand() * 600, Math.floor(35 + rand() * 130), rand() * 75);
		}
		if (i === 4) rock(920, 690, 440, 280);
		if (i === 5) {
			rock(900, 535, 350, 65);
			rock(90, 650, 325, 214);
			path(ink, [411, 560, 491, 560, 475, 575, 426, 575]);
			rect(ink, 452, 435, 3, 130);
			path(ink, [449, 448, 449, 549, 414, 549]);
			path(ink, [459, 475, 459, 549, 485, 549]);
		}
		for (let j = 0; j < (i === 4 ? 68 : 7); j++)
			bird(
				w * (0.34 + rand() * 0.37),
				edge * (0.23 + rand() * 0.5),
				0.04 + rand() * (i === 4 ? 0.65 : 0.24),
				ink
			);
		grain = 38;
	} else if (name === 'orbit') {
		rect('#191224');
		for (let j = 0; j < 800; j++) oval('#ffbaff', rand() * w, rand() * h, rand() * 1.7);
		for (let j = 0; j < 150; j++) {
			const t = j / 150;
			around(500 + 50 * sin(t * PI * 2), 500 + t * 80, 2.1 * t - 0.9, () => {
				c.beginPath();
				c.ellipse(0, 0, 500 - 300 * t, 170 + 42 * cos(t * PI * 3), 0, 0, PI * 2);
				c.strokeStyle = `hsl(${12 - 93 * t} 100% ${58 + 17 * t}%)`;
				c.lineWidth = 2;
				c.stroke();
			});
		}
		oval(grad('#ff275a', '#ff6036', '#ffce44'), 500, 510, 118);
		grain = 25;
	} else if (name === 'room') {
		const cream = '#ffecc7',
			ink = '#2e303c',
			ginger = '#e66633';
		rect('#f8c56d');
		for (let j = 0; j < w; j += 65) rect('#ffe4a0', j, 0, 20);
		rect('#b63d2b', 119, 65, 622, 590);
		rect('#7cabc7', 140, 86, 580, 545);
		oval(cream, 555, 244, 99);
		for (let j = 0; j < 13; j++) {
			const x = 140 + 42 * j,
				y = 410 + 70 * sin(j * 4);
			rect(cream, x, y, 60, 220);
			path('#ec6531', [x - 4, y, x + 30, y - 60, x + 62, y]);
			rect(ink, x + 16, y + 25, 12, 35);
		}
		rect('#b63d2b', 397, 70, 19, 570);
		rect('#b63d2b', 130, 325, 590, 19);
		rect('#d9462d', 0, 650);
		for (let i = 0; i < 12; i++) {
			rect('#ffe6b35a', i * 95, 650, 42);
			rect('#ffe6b35a', 0, 650 + i * 95, w, 42);
		}
		oval(ink, 670, 715, 284, 142);
		curve(ink, 'M415 645 Q360 395 430 301L513 380 Q592 340 665 385L763 304 Q829 597 710 657 Z');
		for (const x of [504, 670]) {
			oval('#f6d575', x, 493, 58, 43);
			oval(ink, x - 13, 493, 12, 42);
			oval(cream, x - 18, 480, 5);
		}
		path('#f5a492', [574, 532, 600, 532, 587, 544]);
		for (let j = 0; j < 3; j++) {
			path(cream, [467, 552 + 13 * j, 310, 525 + 37 * j], 3);
			path(cream, [707, 550 + 13 * j, 861, 525 + 37 * j], 3);
		}
		curve(ink, 'M855 728 C1055 425 749 286 903 119', 65);
		oval(cream, 253, 821, 202, 61);
		oval('#b2321a', 228, 805, 125, 30);
		rect(cream, 121, 631, 215, 154);
		oval(cream, 229, 781, 107, 35);
		oval(cream, 229, 631, 108, 32);
		oval('#703522', 229, 631, 96, 23);
		curve(cream, 'M324 675c126 -65 86 110 0 80', 25);
		for (let i = 0; i < 4; i++) oval(ginger, 148 + i * 54, 723, 15, 53);
		curve(cream, 'M200 560c80 -92 -80 -72 0 -162', 11);
		grain = 36;
	} else if (name === 'fern' || name === 'press') {
		const press = name === 'press';
		const ink = press ? '#f8eaca' : '#c3fc87';
		rect(press ? '#1f4397' : '#142624');
		if (!press)
			for (let y = 20; y < h; y += 32) for (let x = 20; x < w; x += 32) rect('#748982', x, y, 2, 2);
		function branch(x: number, y: number, len: number, angle: number, n: number) {
			const dx = cos(angle) * len,
				dy = sin(angle) * len;
			path(ink, [x, y, x + dx, y + dy], n + 1);
			if (n > 0) {
				for (const dir of [-1, 1])
					branch(
						x + dx,
						y + dy,
						len * (0.68 + rand() * 0.14),
						angle + dir * (0.24 + rand() * 0.45),
						n - 1
					);
			} else oval(ink, x + dx, y + dy, 10, 3, angle);
		}
		if (!press) branch(500, 940, 208, -PI / 2, 9);
		else {
			for (let j = 0; j < 9; j++) {
				around(500, 1100, (j - 4) * 0.26, () => {
					const length = 450 + rand() * 670;
					path(ink, [0, 0, 0, -length], 4);
					for (let i = 0; i < 23; i++) {
						const t = i / 23;
						const size = 15 + 72 * sin(PI * t);
						for (const d of [-1, 1])
							oval(
								ink,
								d * size * 0.72,
								-length * (0.3 + t * 0.7),
								size,
								5 + 8 * sin(PI * t),
								d * (-0.9 + 0.3 * t)
							);
					}
				});
			}
		}
		grain = press ? 62 : 9;
	} else if (name.startsWith('court')) {
		const night = name === 'court2';
		rect(night ? grad('#153446', '#ffcf98') : grad('#658da6', '#bfd3d7', '#ffffff'));
		const concrete = night ? '#64594f' : '#e0d7c6',
			shade = night ? '#2a2b30' : '#787979';

		path(shade, [0, 300, 900, 520, 1800, 390, 1800, 1000, 0, 1000]);
		path(concrete, [0, 100, 700, 390, 700, 850, 0, 980]);
		path('#353538', [700, 390, 980, 343, 980, 800, 700, 850]);
		path(concrete, [960, 341, 1460, 141, 1460, 850, 960, 800]);
		path(shade, [1460, 141, 1800, 255, 1800, 960, 1460, 850]);
		path('#363634', [0, 545, 700, 643, 700, 843, 0, 980]);
		path(night ? '#fcc177' : '#171e20', [0, 606, 530, 687, 530, 865, 0, 980]);
		for (let x = 22; x < 530; x += 74) rect('#414342', x, 605 + x * 0.15, 8, 355 - x * 0.36);
		path(concrete, [0, 916, 960, 775, 1800, 860, 1800, 1000, 0, 1000]);
		path(shade, [0, 916, 960, 775, 1600, 840, 850, 1000, 0, 1000]);
		path(night ? '#ffd18d' : '#29292a', [1130, 493, 1270, 460, 1270, 807, 1130, 794]);
		path('#171c21', [1130, 493, 1270, 460, 1270, 500, 1180, 519, 1180, 800, 1130, 794]);
		for (let x = 0; x < w; x += 108) {
			for (let y = 0; y < 850; y += 110) {
				const py = y + (x < 700 ? x * 0.25 : 0);
				if (
					(x < 700 && py > 100 + x * 0.42 && py < 545 + x * 0.14) ||
					(x > 970 && x < 1460 && py > 341 - (x - 960) * 0.4 && py < 770)
				)
					oval('#00000044', x, py, 3);
			}
		}
		path('#29292a', [575, 588, 615, 593, 615, 837, 575, 844]);
		for (let j = 0; j < 1300; j++) {
			const x = rand() * w;
			rect(
				'#372e2509',
				x,
				Math.max(145, Math.min(390, x * 0.42 + 100, 341 - (x - 960) * 0.4)) + rand() * 800,
				rand() * 4,
				rand() * 200
			);
		}
		grain = 24;
	} else if (name.startsWith('port')) {
		const red = '#e34828',
			paper = '#ffe6b6',
			blue = '#144787';
		rect('#f9c478');
		oval(red, 680, 241, 140);
		rect(blue, 0, 528);
		for (let j = 0; j < 450; j++)
			rect(j % 4 ? '#428bb7' : paper, rand() * w, 531 + rand() * 470, rand() * 65, 3);
		if (name !== 'port2')
			for (let j = 0; j < 4; j++)
				for (let i = 0; i < 6 - j; i++) {
					const x = i * 102 - 80,
						y = 300 + i * 45 + j * 87;
					rect(j % 2 ? red : paper, x, y, 128, 184);
					path(blue, [x - 8, y, x + 64, y - 64, x + 140, y]);
					for (let k = 0; k < 3; k++) rect(blue, x + 11 + k * 38, y + 14, 18, 40);
				}
		const x = name === 'port2' ? 390 : 735;
		around(x, 635, -0.07, () => {
			path(paper, [-134, 40, 120, 40, 88, 84, -85, 84]);
			path(red, [-85, 84, 88, 84, 68, 101, -70, 101]);
			rect(paper, 0, -230, 6, 280);
			path(paper, [-8, -209, -118, 23, -8, 23]);
			path(red, [15, -160, 15, 23, 99, 23]);
		});
		for (let j = 0; j < 5; j++) bird(230 + rand() * 300, 60 + rand() * 120, 0.4, blue);
		for (let j = 0; j < 11; j++)
			around(name === 'port2' ? 870 : 100, 1120, (j - 5) * 0.24, () => {
				const l = 180 + rand() * 350;
				oval('#124c46', 0, -l * 0.5, 33, l * 0.5);
				path('#d1cd61', [0, 0, 0, -l * 0.87], 3);
			});
		grain = 57;
	} else if (name === 'cue') {
		rect('#e4e0ff');
		for (let j = 0; j < 4; j++)
			around(500, 505 + j * 22, -0.13, () => {
				c.fillStyle = ['#a49aff', '#bab4ff', '#8674ff', '#222135'][j];
				c.beginPath();
				c.roundRect(-405, -306, 810, 550, 62);
				c.fill();
				if (j !== 3) return;
				for (let i = 0; i < 93; i++) {
					const t = i / 93;
					const a = 5 + (45 + rand() * 105) * (0.1 + Math.abs(sin(t * 11)) ** 2);
					rect(i < 46 ? '#b8aaff' : '#f9f8ff', -361 + i * 7.8, -a - 29, 5, a * 2);
				}
				rect('#ff8358', 0, -254, 4, 392);
				path('#ff8358', [-16, -254, 20, -254, 2, -222]);
				path('#ffffff', [-321, 135, -321, 198, -270, 168]);
				for (let x = -218; x < 330; x += 18) rect('#8d8aab', x, 157, 4, 19);
				oval('#ff8358', 95, 166, 19);
			});
		grain = 6;
	} else if (name === 'modem') {
		const ink = '#1d0f49';
		rect(ink);
		for (let i = 0; i < 190; i++) {
			const x = Math.floor(rand() * 100) * 10,
				y = Math.floor(rand() * 100) * 10;
			const color = i % 2 ? '#ff8ade' : '#6dffff';
			rect(color, x - 10, y, 30, 10);
			rect(color, x, y - 10, 10, 30);
		}
		const rainbow = ['#ff408c', '#ff9552', '#fff156', '#9eff54', '#79fdff', '#af78ff'];
		for (let i = 0; i < 27; i++)
			rainbow.forEach((color, j) =>
				rect(color, i * 40, 480 + Math.floor(sin(i / 2) * 2) * 25 + j * 36, 40, 36)
			);
		[
			'11           11',
			'1211       1121',
			'122211111112221',
			'122222222222221',
			'122222222222221',
			'122112222211221',
			'122112222211221',
			'133222141222331',
			'122221222122221',
			' 1222222222221 ',
			'  11111111111  '
		].forEach((line, y) =>
			[...line].forEach((p, x) => {
				if (p !== ' ')
					rect(['', ink, '#fff6ff', '#fa9bde', '#ff33a3'][+p], 200 + x * 40, 240 + y * 40, 40, 40);
			})
		);
		grain = 0;
	} else if (name === 'pear') {
		const paper = '#f8baca';
		rect(paper);
		around(1175, 515, 0.46, () => {
			curve(
				'#ef391e',
				'M-55 -372 C-125 -374 -185 -120 -307 -39 C-579 329 -40 581 288 388 C594 130 225 -91 166 -240 Q99 -404 -55 -372'
			);
			curve('#19191b', 'M-25 -310 Q15 -425 -105 -554L-60 -568 Q56 -480 0 -310');
			curve('#171717', 'M0 -430 Q175 -633 403 -389 Q186 -261 0 -430');
			c.clip(
				new Path2D(
					'M-55 -372 C-125 -374 -185 -120 -307 -39 C-579 329 -40 581 288 388 C594 130 225 -91 166 -240 Q99 -404 -55 -372'
				)
			);
			for (let y = -400; y < 540; y += 12)
				for (let x = -500; x < 500; x += 12)
					oval('#20181a', x, y, Math.max(0.05, 3 + 4 * sin(x / 170) + y / 190 + rand() * 2));
		});
		grain = 42;
	} else throw Error(name);
	if (grain) {
		const image = c.getImageData(0, 0, w, h);
		for (let i = 0; i < image.data.length; i += 4) {
			const d = (rand() + rand() - 1) * grain;
			for (let j = i; j < i + 3; j++) image.data[j] += d;
		}
		c.putImageData(image, 0, 0);
	}
	const blob = await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob((b) => (b ? resolve(b) : reject(Error(name))), 'image/webp', 0.94)
	);
	return new File([blob], name + '.webp', { type: blob.type });
}
