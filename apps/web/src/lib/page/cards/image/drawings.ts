import { drawingBlob } from '@blento/legacy-migrate';

// The same bundled originals used by the app and its starter pages. An exact
// CID match is safe to draw offline even before the owner's first upload.
let originals: Map<string, string> | undefined;
export function bundledDrawing(cid: string) {
	originals ??= new Map(
		[bicycle].map(({ strokesJson, viewBox }) => {
			const { blob, svg } = drawingBlob(strokesJson, viewBox);
			return [blob.ref.$link, svg];
		})
	);
	return originals.get(cid);
}

/** A bicycle, in the stroke format the editor's Drawing card records. */
type Point = [number, number];

/** A pen line through the given points, sampled like pointer moves. */
function line(points: Point[], size = 4) {
	const out: [number, number, number][] = [];
	const at = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))];
	for (let i = 0; i < points.length - 1; i++)
		for (let step = 0; step < 8; step++) {
			const t = step / 8;
			const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
			const on = (k: 0 | 1) =>
				0.5 *
				(2 * b[k] +
					(c[k] - a[k]) * t +
					(2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
					(3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
			out.push([Math.round(on(0) * 10) / 10, Math.round(on(1) * 10) / 10, 0.5]);
		}
	out.push([...points[points.length - 1], 0.5]);
	return { points: out, size };
}

/** A hand-drawn circle: slightly uneven, and it overshoots where it closes. */
function ring(x: number, y: number, radius: number, size?: number) {
	const points = Array.from({ length: 18 }, (_, i): Point => {
		const angle = (i / 16) * Math.PI * 2 - 1.2;
		const r = radius + 1.1 * Math.sin(i * 1.7);
		return [x + r * Math.cos(angle), y + r * Math.sin(angle)];
	});
	return line(points, size);
}

const [rear, front, crank, seat, head]: Point[] = [
	[48, 126],
	[152, 126],
	[92, 128],
	[78, 80],
	[134, 78]
];

export const bicycle = {
	viewBox: '0 0 200 200',
	strokesJson: JSON.stringify([
		ring(...rear, 34),
		ring(...front, 34),
		// Frame: rear triangle, then the main one.
		line([rear, [63, 102], seat], 5),
		line([rear, [70, 128], crank], 5),
		line([[74, 66], seat, [85, 104], crank], 5),
		line([seat, [106, 78], head], 5),
		line([crank, [113, 103], head], 5),
		// Fork, handlebar and saddle.
		line([[130, 60], head, [141, 100], front], 5),
		line(
			[
				[130, 60],
				[142, 55],
				[153, 58],
				[154, 67],
				[146, 71]
			],
			5
		),
		line(
			[
				[60, 65],
				[74, 65],
				[89, 62]
			],
			8
		),
		// Mina's camera bag hangs just below the bars.
		line([
			[150, 68],
			[157, 63],
			[168, 61],
			[176, 63],
			[179, 78],
			[175, 82],
			[154, 85],
			[150, 68]
		]),
		line(
			[
				[152, 72],
				[163, 72],
				[177, 69]
			],
			3
		),
		line(
			[
				[165, 69],
				[166, 75]
			],
			4
		),
		// Crank, pedals and hubs.
		ring(...crank, 8),
		line([[84, 142], crank, [100, 114]]),
		line(
			[
				[78, 143],
				[90, 142]
			],
			5
		),
		line(
			[
				[94, 113],
				[106, 113]
			],
			5
		),
		ring(...rear, 3),
		ring(...front, 3),
		line(
			[
				[10, 163],
				[60, 161],
				[120, 163],
				[190, 161]
			],
			3
		)
	])
};
