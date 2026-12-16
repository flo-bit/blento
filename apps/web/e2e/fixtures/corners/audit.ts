export type Problem = { card: string; type: string; problem: string };

/** Corner geometry of every card, in the browser. */
export function audit(): Problem[] {
	const px = (value: string) => parseFloat(value) || 0;
	const radii = (style: CSSStyleDeclaration) => [
		px(style.borderTopLeftRadius),
		px(style.borderTopRightRadius),
		px(style.borderBottomRightRadius),
		px(style.borderBottomLeftRadius)
	];
	const visible = (el: Element) => {
		const s = getComputedStyle(el);
		return s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.01;
	};
	const paints = (el: Element) => {
		const s = getComputedStyle(el);
		if (['IMG', 'VIDEO', 'IFRAME', 'CANVAS', 'svg'].includes(el.tagName)) return true;
		const bg = s.backgroundColor;
		return (
			(bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) || s.backgroundImage !== 'none'
		);
	};
	const problems: Problem[] = [];
	if (!document.querySelector('[data-atmo-site] .card > .card-inner'))
		problems.push({ card: '', type: '', problem: 'no cards rendered' });
	for (const card of document.querySelectorAll<HTMLElement>('[data-atmo-site] .card')) {
		const inner = card.querySelector<HTMLElement>(':scope > .card-inner');
		if (!inner || !visible(card)) continue;
		const id = card.id;
		const type = '';
		const shell = getComputedStyle(card);
		const outer = radii(shell);
		const border = px(shell.borderTopWidth);
		const own = radii(getComputedStyle(inner));
		// A full-bleed card is the section: no second border or shadow around it.
		if (card.closest("[data-frame='bleed']") && (border > 0 || shell.boxShadow !== 'none'))
			problems.push({ card: id, type, problem: `bleed frame ${border}px ${shell.boxShadow}` });
		const box = inner.getBoundingClientRect();
		// The inner clip must follow the outer shape, inset by the border.
		own.forEach((r, i) => {
			const expected = Math.max(0, outer[i] - border);
			if (Math.abs(r - expected) > 0.6)
				problems.push({ card: id, type, problem: `inner corner ${i} ${r} != ${expected}` });
		});
		if (getComputedStyle(inner).overflow === 'visible') continue;
		const corners = [
			[box.left, box.top],
			[box.right, box.top],
			[box.right, box.bottom],
			[box.left, box.bottom]
		];
		for (const el of inner.querySelectorAll<Element>('*')) {
			if (!visible(el) || !paints(el)) continue;
			const r = el.getBoundingClientRect();
			if (r.width < 8 || r.height < 8) continue;
			const mine = radii(getComputedStyle(el));
			// Rounding of a clipping ancestor below the card's inner box also shapes the paint.
			for (let a = el.parentElement; a && a !== inner; a = a.parentElement) {
				const s = getComputedStyle(a);
				if (s.overflow === 'visible' && s.clipPath === 'none') continue;
				const ar = a.getBoundingClientRect();
				radii(s).forEach((v, i) => {
					const [cx, cy] = corners[i];
					const sameX = Math.abs((i === 0 || i === 3 ? ar.left : ar.right) - cx) < 1.5;
					const sameY = Math.abs((i < 2 ? ar.top : ar.bottom) - cy) < 1.5;
					if (sameX && sameY) mine[i] = Math.max(mine[i], v);
				});
			}
			corners.forEach(([cx, cy], i) => {
				const sameX = Math.abs((i === 0 || i === 3 ? r.left : r.right) - cx) < 1.5;
				const sameY = Math.abs((i < 2 ? r.top : r.bottom) - cy) < 1.5;
				if (!sameX || !sameY) return;
				if (mine[i] > own[i] + 0.6)
					problems.push({
						card: id,
						type,
						problem: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} corner ${i} radius ${mine[i]} > ${own[i]}`
					});
			});
		}
	}
	return problems;
}
