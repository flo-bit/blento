/**
 * What the parity checks compare (docs/phase-2.md, "Checks for every PR"): every card of a rendered
 * site by id (where it is, what it says, the computed styles of all its elements) and the profile.
 * Used by `scripts/parity.ts` (old renderer against new) and by the browser tests (a site before
 * and after its first page.atmo save).
 */
import type { Page } from '@playwright/test';

const PROPS = [
	'display',
	'position',
	'color',
	'background-color',
	'font-family',
	'font-size',
	'font-weight',
	'line-height',
	'text-align',
	'border-radius',
	'border-top-width',
	'border-top-color',
	'box-shadow',
	'opacity',
	'padding-top',
	'padding-left',
	'overflow-x',
	'object-fit',
	'rotate'
];

export interface Snapshot {
	title: string;
	height: number;
	cards: Record<string, { rect: number[]; text: string; elements: string[] }>;
	profile: string[];
	htmlClass: string;
	body: string[];
	errors: string[];
}

/** Every card, by id: where it is, what it says, and the computed styles of all its elements. */
export async function snapshot(page: Page, errors: string[]): Promise<Snapshot> {
	const data = await page.evaluate((props) => {
		const describe = (el: Element) => {
			const style = getComputedStyle(el);
			const rect = el.getBoundingClientRect();
			return [
				el.tagName.toLowerCase(),
				`${Math.round(rect.width)}x${Math.round(rect.height)}`,
				...props.map((prop) => style.getPropertyValue(prop))
			].join('|');
		};
		const cards: Snapshot['cards'] = {};
		for (const card of document.querySelectorAll<HTMLElement>('.card[id]')) {
			const rect = card.getBoundingClientRect();
			cards[card.id] = {
				rect: [rect.x, rect.y + scrollY, rect.width, rect.height].map(Math.round),
				text: (card.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 300),
				elements: [card, ...card.querySelectorAll('*')]
					.filter((el) => !el.closest('svg') || el.tagName === 'svg')
					.map(describe)
			};
		}
		// The profile block, wherever it sits: the element around the avatar, name and description.
		const profile = document.querySelector('div:has(> div > div.text-4xl.font-bold)');
		return {
			title: document.title,
			height: document.documentElement.scrollHeight,
			cards,
			profile: profile ? [profile, ...profile.querySelectorAll('*')].map(describe) : [],
			htmlClass: [...document.documentElement.classList].sort().join(' '),
			body: [describe(document.body)]
		};
	}, PROPS);
	return { ...data, errors: [...errors] };
}

/** The properties that differ between two element descriptions, at most three elements. */
function detail(a: string[], b: string[]): string {
	const names = ['tag', 'size', ...PROPS];
	const out: string[] = [];
	for (let index = 0; index < Math.max(a.length, b.length) && out.length < 3; index++) {
		if (a[index] === b[index]) continue;
		const left = (a[index] ?? '').split('|');
		const right = (b[index] ?? '').split('|');
		const changed = names
			.map((name, at) => (left[at] === right[at] ? '' : `${name}: ${left[at]} → ${right[at]}`))
			.filter(Boolean);
		out.push(`[${index}] ${changed.join('; ')}`);
	}
	return out.join(' / ');
}

export function compare(before: Snapshot, after: Snapshot): string[] {
	const diff: string[] = [];
	if (before.title !== after.title) diff.push(`title: "${before.title}" → "${after.title}"`);
	if (before.htmlClass !== after.htmlClass)
		diff.push(`html classes: "${before.htmlClass}" → "${after.htmlClass}"`);
	if (before.body[0] !== after.body[0]) diff.push(`body: ${detail(before.body, after.body)}`);
	if (before.profile.join('\n') !== after.profile.join('\n')) {
		const changed = before.profile.filter((line, index) => line !== after.profile[index]).length;
		diff.push(
			`profile: ${before.profile.length} → ${after.profile.length} elements, ${changed} differ: ${detail(before.profile, after.profile)}`
		);
	}
	const ids = new Set([...Object.keys(before.cards), ...Object.keys(after.cards)]);
	for (const id of ids) {
		const a = before.cards[id];
		const b = after.cards[id];
		if (!a) diff.push(`card ${id}: only in new ("${b.text.slice(0, 60)}")`);
		else if (!b) diff.push(`card ${id}: missing in new ("${a.text.slice(0, 60)}")`);
		else {
			if (a.rect.join() !== b.rect.join()) diff.push(`card ${id}: rect ${a.rect} → ${b.rect}`);
			if (a.elements[0] !== b.elements[0])
				diff.push(`card ${id}: surface: ${detail([a.elements[0]], [b.elements[0]])}`);
			if (a.text !== b.text)
				diff.push(`card ${id}: text "${a.text.slice(0, 70)}" → "${b.text.slice(0, 70)}"`);
			else if (a.elements.join('\n') !== b.elements.join('\n')) {
				const changed = a.elements.filter((line, index) => line !== b.elements[index]).length;
				diff.push(
					`card ${id}: ${a.elements.length} → ${b.elements.length} elements, ${changed} differ: ${detail(a.elements, b.elements)}`
				);
			}
		}
	}
	if (before.height !== after.height) diff.push(`height: ${before.height} → ${after.height}`);
	for (const error of after.errors) {
		if (!before.errors.includes(error)) diff.push(`page error only in new: ${error}`);
	}
	return diff;
}
