/**
 * The visual verdict: positions, sizes, computed styles and pixels of every card, the profile and
 * the page. Deliberate changes show here; each is either a decided difference (against blento.app)
 * or an accepted change (`accepted-changes.json`), and everything else is a regression.
 */
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import { FIELDS, type VisualSnapshot } from './capture.ts';
import {
	LIVE,
	SHIFTED,
	TIED,
	allows,
	droppedFor,
	paletteOnly,
	visualChangeFor,
	type AcceptedChange,
	type Finding,
	type Kind,
	type Records
} from './rules.ts';

/** A card differs in pixels when more than this share of its area differs. */
const CARD_TOLERANCE = 0.005;
/** The page outside the cards (profile, background) may differ by this share of its area. */
const PAGE_TOLERANCE = 0.001;

export interface VisualOptions {
	view: string;
	records?: Records;
	/** The old side is blento.app: the decided differences apply. */
	legacy: boolean;
	/** Accepted changes that apply to this site and view. */
	rules: AcceptedChange[];
}

/** The changed fields of two element lines, by name. */
function changedFields(a: string | undefined, b: string | undefined): string[] {
	if (a === undefined || b === undefined) return ['presence'];
	const left = a.split('|');
	const right = b.split('|');
	return FIELDS.filter((_, at) => left[at] !== right[at]);
}

function detail(a: string[], b: string[]): string {
	const out: string[] = [];
	for (let index = 0; index < Math.max(a.length, b.length) && out.length < 3; index++) {
		if (a[index] === b[index]) continue;
		const left = (a[index] ?? '').split('|');
		const right = (b[index] ?? '').split('|');
		const changed = FIELDS.map((name, at) =>
			left[at] === right[at] ? '' : `${name}: ${left[at] ?? '∅'} → ${right[at] ?? '∅'}`
		).filter(Boolean);
		out.push(`[${index}] ${changed.join('; ')}`);
	}
	return out.join(' / ');
}
const near = (a: number[], b: number[]) =>
	a.every((value, index) => Math.abs(value - b[index]) <= 1);

const COLOUR_PROPS = new Set(['color', 'background-color', 'border-top-color']);
/** True when two element lists differ only in colour properties. */
function onlyColours(a: string[], b: string[]): boolean {
	if (a.length !== b.length) return false;
	return a.every((line, index) => {
		const left = line.split('|');
		const right = b[index].split('|');
		return FIELDS.every((name, at) => left[at] === right[at] || COLOUR_PROPS.has(name));
	});
}

/**
 * The accepted changes that explain every difference between two element lists, or undefined.
 * Elements are paired by index; when the lists differ in length, only a rule allowing `presence`
 * on the marked elements explains it (the lists are then compared without the marked elements).
 */
function acceptedFor(
	a: string[],
	b: string[],
	marksA: Record<number, string[]> | undefined,
	marksB: Record<number, string[]> | undefined,
	rules: AcceptedChange[],
	cardType: string | undefined
): AcceptedChange[] | undefined {
	if (!rules.length) return undefined;
	const used = new Set<AcceptedChange>();
	const typeRules = rules.filter((rule) => cardType && rule.cardTypes?.includes(cardType));
	const rulesAt = (marks: Record<number, string[]> | undefined, index: number) => [
		...rules.filter((rule) => rule.selector && marks?.[index]?.includes(rule.id)),
		...typeRules.filter((rule) => !rule.selector)
	];
	let [left, right] = [a, b];
	let [leftMarks, rightMarks] = [marksA, marksB];
	if (a.length !== b.length) {
		// Drop the elements a `presence` rule covers, on both sides, and compare the rest.
		const drop = (lines: string[], marks: Record<number, string[]> | undefined) => {
			const keep: string[] = [];
			const kept: Record<number, string[]> = {};
			lines.forEach((line, index) => {
				const presence = rulesAt(marks, index).filter((rule) => allows(rule, 'presence'));
				if (presence.length) presence.forEach((rule) => used.add(rule));
				else {
					if (marks?.[index]) kept[keep.length] = marks[index];
					keep.push(line);
				}
			});
			return [keep, kept] as const;
		};
		[left, leftMarks] = drop(a, marksA);
		[right, rightMarks] = drop(b, marksB);
		if (left.length !== right.length) return undefined;
	}
	for (let index = 0; index < left.length; index++) {
		if (left[index] === right[index]) continue;
		const fields = changedFields(left[index], right[index]);
		const candidates = [...rulesAt(leftMarks, index), ...rulesAt(rightMarks, index)];
		for (const field of fields) {
			const rule = candidates.find((candidate) => {
				if (!allows(candidate, field)) return false;
				if (field !== 'size' || candidate.id !== 'link-photo-frame') return true;
				// The preview margin moved outside its wrapper. Neither its width nor
				// any other height change is part of that adjustment.
				const size = (line: string) =>
					line.split('|')[FIELDS.indexOf('size')].split('x').map(Number);
				const [w, h] = size(left[index]);
				const [nextW, nextH] = size(right[index]);
				return w === nextW && h - nextH === 8;
			});
			if (!rule) return undefined;
			used.add(rule);
		}
	}
	return used.size ? [...used] : undefined;
}

const ruleNames = (rules: AcceptedChange[]) =>
	rules.map((rule) => `accepted: ${rule.id} (${rule.pr})`).join('; ');

export function compareVisual(
	before: VisualSnapshot,
	after: VisualSnapshot,
	options: VisualOptions
): Finding[] {
	const { view, records, legacy, rules } = options;
	const findings: Finding[] = [];
	const push = (kind: Kind, what: string, extra: Partial<Finding> = {}) =>
		findings.push({ layer: 'visual', kind, view, what, ...extra });

	if (before.status !== 200 || after.status !== 200) return findings;
	if (legacy && before.empty && !after.empty) return findings;
	const ids = new Set([...Object.keys(before.cards), ...Object.keys(after.cards)]);
	const hexAccent = legacy && /(^|\s)#[0-9a-f]{6}(\s|$)/i.test(before.htmlClass);
	const dropped: Kind[] = [];
	// A rule applies on this page only where it matched: its selector matched an element (before
	// or after), or a card of one of its types is on the page.
	const types = new Set(
		[...ids].map((id) => records?.cards.get(id)?.type).filter((type): type is string => !!type)
	);
	const selectorMatched = (rule: AcceptedChange) =>
		!!rule.selector &&
		(!!before.pageMarks?.includes(rule.id) || !!after.pageMarks?.includes(rule.id));
	const typeMatched = (rule: AcceptedChange) => !!rule.cardTypes?.some((type) => types.has(type));
	const pageRules = (property: string) =>
		rules.filter((rule) => allows(rule, property) && (selectorMatched(rule) || typeMatched(rule)));
	// Where accepted changes may have moved what is below them: the top of each element a layout
	// rule matched (before or after), and of each card a rule accepted a move or resize of.
	const layoutTops: { y: number; rule: AcceptedChange }[] = [];
	for (const rule of rules.filter(
		(rule) => (allows(rule, 'rect') || allows(rule, 'height')) && selectorMatched(rule)
	)) {
		for (const [, y] of [
			...(before.markRects?.[rule.id] ?? []),
			...(after.markRects?.[rule.id] ?? [])
		])
			layoutTops.push({ y, rule });
	}
	// An empty grid section drew its padding on blento.app; atmo.page draws nothing (decided).
	let layoutExplained = legacy && !!records?.emptyGrids;
	for (const id of ids) {
		const a = before.cards[id];
		const b = after.cards[id];
		const record = records?.cards.get(id);
		const type = record?.type;
		const hero = legacy && !!record?.section && !!records?.heroSections.has(record.section);
		const expected = hero
			? 'hero section gone; card in a grid'
			: legacy
				? visualChangeFor(record)
				: undefined;
		if (!a || !b) {
			// Missing cards are the content verdict's; here they only explain the moves below.
			const reason = legacy && records ? droppedFor(record, records) : undefined;
			dropped.push(reason || !a ? 'expected' : 'regression');
			continue;
		}
		const cardRules = rules.filter(
			(rule) =>
				(type && rule.cardTypes?.includes(type)) ||
				(rule.selector && (a.marks?.[0]?.includes(rule.id) || b.marks?.[0]?.includes(rule.id)))
		);
		if (!near(a.rect, b.rect)) {
			const tie = legacy && !expected && !!records?.tied.has(id);
			const accepted = cardRules.filter((rule) => allows(rule, 'rect'));
			push(
				expected || tie ? 'expected' : accepted.length ? 'accepted' : 'regression',
				`rect ${a.rect} → ${b.rect}`,
				{
					card: id,
					type,
					reason: expected ?? (tie ? TIED : accepted.length ? ruleNames(accepted) : undefined)
				}
			);
			if (hero || tie) layoutExplained = true;
			if (!expected && !tie && accepted.length)
				for (const rule of accepted) layoutTops.push({ y: Math.min(a.rect[1], b.rect[1]), rule });
		}
		if (a.text === b.text && a.elements.join('\n') !== b.elements.join('\n')) {
			const changed = a.elements.filter((line, index) => line !== b.elements[index]).length;
			// Same text, different elements in a live card with the same surface: live data
			// (images still loading, levels relative to fresh data).
			const live = !!type && LIVE.has(type) && a.elements[0] === b.elements[0];
			const accent = hexAccent && onlyColours(a.elements, b.elements);
			const accepted = acceptedFor(a.elements, b.elements, a.marks, b.marks, rules, type);
			const kind: Kind = expected
				? 'expected'
				: accent
					? 'expected'
					: accepted
						? 'accepted'
						: live
							? 'live'
							: 'regression';
			push(
				kind,
				`${a.elements.length} → ${b.elements.length} elements, ${changed} differ: ${detail(a.elements, b.elements)}`,
				{
					card: id,
					type,
					reason:
						expected ??
						(accent ? 'hex accent now applies' : accepted ? ruleNames(accepted) : undefined)
				}
			);
		}
	}
	// Cards that moved because a card above them is gone: they follow that cause's kind.
	const shiftKind: Kind | undefined = dropped.includes('regression')
		? 'regression'
		: dropped.length || layoutExplained
			? 'expected'
			: undefined;
	// Cards that moved because an accepted change above them moved or resized something: only
	// cards that start below the top of a changed element.
	const ruleTop = layoutTops.length ? Math.min(...layoutTops.map((top) => top.y)) : Infinity;
	const shiftRules = [...new Set(layoutTops.map((top) => top.rule))];
	let ruleShifted = false;
	for (const finding of findings) {
		if (finding.kind !== 'regression' || !finding.what.startsWith('rect ')) continue;
		if (shiftKind) {
			finding.kind = shiftKind;
			finding.reason = SHIFTED;
		} else if (finding.card && before.cards[finding.card].rect[1] >= ruleTop) {
			finding.kind = 'accepted';
			finding.reason = `${SHIFTED}; ${ruleNames(shiftRules)}`;
			ruleShifted = true;
		}
	}
	if (before.htmlClass !== after.htmlClass) {
		const palette = legacy && paletteOnly(before.htmlClass, after.htmlClass);
		const accepted = pageRules('class');
		push(
			palette ? 'expected' : accepted.length ? 'accepted' : 'regression',
			`html classes "${before.htmlClass}" → "${after.htmlClass}"`,
			{
				reason: palette
					? before.htmlClass.includes('#')
						? 'hex accent now applies'
						: 'theme as CSS variables, no palette classes'
					: accepted.length
						? ruleNames(accepted)
						: undefined
			}
		);
	}
	// The body's size follows the page height (compared below); only its other properties count.
	const bodyProps = (body: string) =>
		body
			.split('|')
			.filter((_, at) => at !== 1)
			.join('|');
	if (bodyProps(before.body) !== bodyProps(after.body)) {
		const fields = changedFields(before.body, after.body).filter((field) => field !== 'size');
		const accepted = rules.filter(
			(rule) => rule.selector?.trim() === 'body' && fields.every((field) => allows(rule, field))
		);
		push(
			accepted.length ? 'accepted' : 'regression',
			`body: ${detail([before.body], [after.body])}`,
			{
				reason: accepted.length ? ruleNames(accepted) : undefined
			}
		);
	}
	if (before.profile.join('\n') !== after.profile.join('\n')) {
		const changed = before.profile.filter((line, index) => line !== after.profile[index]).length;
		const accepted = acceptedFor(
			before.profile,
			after.profile,
			before.profileMarks,
			after.profileMarks,
			rules.filter((rule) => rule.selector),
			undefined
		);
		push(
			accepted ? 'accepted' : 'regression',
			`profile: ${before.profile.length} → ${after.profile.length} elements, ${changed} differ: ${detail(before.profile, after.profile)}`,
			{ reason: accepted ? ruleNames(accepted) : undefined }
		);
	}
	if (Math.abs(before.height - after.height) > 1) {
		// The page may grow or shrink by a matched element that allows `height`, or as a
		// consequence of cards an accepted change moved.
		const accepted = [...new Set([...pageRules('height'), ...(ruleShifted ? shiftRules : [])])];
		push(
			shiftKind ?? (accepted.length ? 'accepted' : 'regression'),
			`page height ${before.height} → ${after.height}`,
			{ reason: shiftKind ? SHIFTED : accepted.length ? ruleNames(accepted) : undefined }
		);
	}
	for (const error of after.errors) {
		if (!before.errors.includes(error)) push('regression', `page error only in new: ${error}`);
	}
	return findings;
}

/** Pixel diff of two screenshots, attributed to cards; classified like the DOM differences. */
export function comparePixels(
	oldShot: Buffer,
	newShot: Buffer,
	before: VisualSnapshot,
	after: VisualSnapshot,
	options: VisualOptions,
	domFindings: Finding[]
): { findings: Finding[]; diff: Buffer; ratio: number } {
	const { view, records, legacy, rules } = options;
	const a = PNG.sync.read(oldShot);
	const b = PNG.sync.read(newShot);
	const width = Math.min(a.width, b.width);
	const height = Math.min(a.height, b.height);
	const crop = (png: PNG) => {
		if (png.width === width && png.height === height) return png.data;
		const out = Buffer.alloc(width * height * 4);
		for (let y = 0; y < height; y++)
			png.data.copy(out, y * width * 4, y * png.width * 4, y * png.width * 4 + width * 4);
		return out;
	};
	const diff = new PNG({ width, height });
	const total = pixelmatch(crop(a), crop(b), diff.data, width, height, {
		threshold: 0.15,
		alpha: 0.2
	});
	const data = diff.data;
	const red = (index: number) =>
		data[index * 4] === 255 && data[index * 4 + 1] === 0 && data[index * 4 + 2] === 0;
	// Pixels covered by accepted rules that allow `pixels` (where the elements were and are).
	const acceptedArea = new Uint8Array(width * height);
	const pixelRules = rules.filter((rule) => rule.selector && allows(rule, 'pixels'));
	for (const rule of pixelRules) {
		for (const [x, y, w, h] of [
			...(before.markRects?.[rule.id] ?? []),
			...(after.markRects?.[rule.id] ?? [])
		]) {
			for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
				for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
					acceptedArea[row * width + col] = 1;
		}
	}
	// Pixels of third-party images (on either side): counted apart, as live data.
	const thirdParty = new Uint8Array(width * height);
	for (const [x, y, w, h] of [...(before.thirdParty ?? []), ...(after.thirdParty ?? [])]) {
		for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
			for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
				thirdParty[row * width + col] = 1;
	}
	const usedPixelRules = pixelRules.filter(
		(rule) => before.markRects?.[rule.id] || after.markRects?.[rule.id]
	);
	// Count differing pixels (pure red in pixelmatch's output) per card, by the old position.
	const rects = Object.entries(before.cards).map(([id, card]) => ({
		id,
		rect: card.rect,
		count: 0,
		external: 0
	}));
	const inside = new Uint8Array(width * height);
	for (const entry of rects) {
		const [x, y, w, h] = entry.rect;
		for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
			for (let col = Math.max(0, x); col < Math.min(width, x + w); col++) {
				const at = row * width + col;
				inside[at] = 1;
				if (red(at) && !acceptedArea[at]) {
					if (thirdParty[at]) entry.external++;
					else entry.count++;
				}
			}
	}
	let outside = 0;
	let outsideArea = 0;
	let outsideAccepted = 0;
	for (let index = 0; index < width * height; index++) {
		if (inside[index]) continue;
		outsideArea++;
		if (red(index) && !thirdParty[index]) {
			if (acceptedArea[index]) outsideAccepted++;
			else outside++;
		}
	}
	const findings: Finding[] = [];
	const push = (finding: Omit<Finding, 'layer' | 'view'>) =>
		findings.push({ layer: 'visual', view, ...finding });
	const explained = (card?: string) =>
		domFindings.find((finding) => finding.card === card && finding.kind !== 'regression');
	const shift = domFindings.find(
		(finding) =>
			finding.reason === SHIFTED ||
			finding.reason === TIED ||
			finding.reason?.startsWith(`${SHIFTED};`)
	);
	if (legacy && before.empty && !after.empty)
		return { findings: [], diff: PNG.sync.write(diff), ratio: total / (width * height) };
	const pageExplained = domFindings.find(
		(finding) => finding.what.startsWith('page height') && finding.kind !== 'regression'
	);
	for (const entry of rects) {
		const area = Math.max(1, entry.rect[2] * entry.rect[3]);
		if (entry.count / area <= CARD_TOLERANCE) {
			if ((entry.count + entry.external) / area > CARD_TOLERANCE)
				push({
					kind: 'live',
					what: `pixels: ${((entry.external / area) * 100).toFixed(1)}% of the card differ, in third-party images`,
					card: entry.id,
					type: records?.cards.get(entry.id)?.type,
					reason: 'third-party image'
				});
			continue;
		}
		const record = records?.cards.get(entry.id);
		const type = record?.type;
		const known = explained(entry.id);
		const text = before.cards[entry.id]?.text === after.cards[entry.id]?.text;
		const typeRules = rules.filter(
			(rule) => type && rule.cardTypes?.includes(type) && allows(rule, 'pixels')
		);
		let kind: Kind = 'regression';
		let reason: string | undefined;
		if (known) [kind, reason] = [known.kind, known.reason];
		else if (legacy && visualChangeFor(record))
			[kind, reason] = ['expected', visualChangeFor(record)];
		else if (typeRules.length) [kind, reason] = ['accepted', ruleNames(typeRules)];
		else if (type && LIVE.has(type)) [kind, reason] = ['live', text ? 'live media' : undefined];
		push({
			kind,
			what: `pixels: ${((entry.count / area) * 100).toFixed(1)}% of the card differ`,
			card: entry.id,
			type,
			reason
		});
	}
	if (outside / Math.max(1, outsideArea) > PAGE_TOLERANCE) {
		push({
			kind: shift?.kind ?? (pageExplained ? pageExplained.kind : 'regression'),
			what: `pixels: ${((outside / outsideArea) * 100).toFixed(2)}% outside the cards differ`,
			reason: shift || pageExplained ? (shift ?? pageExplained)!.reason : undefined
		});
	} else if (outsideAccepted / Math.max(1, outsideArea) > PAGE_TOLERANCE && usedPixelRules.length) {
		push({
			kind: 'accepted',
			what: `pixels: ${((outsideAccepted / outsideArea) * 100).toFixed(2)}% outside the cards differ, inside accepted elements`,
			reason: ruleNames(usedPixelRules)
		});
	}
	return { findings, diff: PNG.sync.write(diff), ratio: total / (width * height) };
}
