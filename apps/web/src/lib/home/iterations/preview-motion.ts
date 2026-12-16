// A beat is one visual object, even when the renderer draws it in several pieces
// (two rows per magazine column, two sections for Webspace's right window).
type Beat = { parts: Element[]; delay: number; offscreen?: boolean };

function score(root: HTMLElement) {
	const layout = root.dataset.layoutPreview;
	const beats: Beat[] = [];
	const all = (selector: string) => Array.from(root.querySelectorAll(selector));
	function sequence(selector: string, interval: number, start = 0, size = 1) {
		const parts = all(selector);
		for (let i = 0; i < parts.length; i += size) {
			const delay = start + (i / size) * interval;
			const group = parts.slice(i, i + size);
			// Tiles share timing but can occupy different rows at phone widths.
			if (layout === 'grid' || layout === 'mosaic') {
				for (const part of group) beats.push({ parts: [part], delay });
			} else beats.push({ parts: group, delay });
		}
	}

	const frames = '.section-frame:not(.editing)';
	sequence('.identity, [data-profile-column]', 0);
	switch (layout) {
		case 'links':
			sequence('.row-card', 46, 26);
			break;
		case 'grid':
			sequence('.grid-card', 44, 24, 3);
			break;
		case 'gallery':
			sequence('.track > .tile', 58, 45);
			break;
		case 'magazine':
			sequence('#preview-cover', 0);
			sequence('#preview-contents > .flex-col > *', 48, 96, 2);
			break;
		case 'webspace':
			sequence(`${frames}:has(> #preview-desk)`, 0);
			sequence(`${frames}:has(> :is(#preview-hello, #preview-wall))`, 0, 94, 2);
			break;
		case 'blog':
			sequence(`${frames}:has(> #preview-intro)`, 0);
			sequence('#preview-posts article', 38, 72);
			break;
		case 'music':
			sequence('#preview-release', 0);
			sequence('#preview-tracks .row-card', 40, 84);
			sequence(`${frames}:has(> :is(#preview-liner, #preview-sleeve, #preview-resources))`, 56);
			break;
		case 'mosaic':
			sequence('#preview-opening .grid-card', 52, 0, 3);
			sequence('#preview-beach', 0);
			break;
		default: // Projects, Photo essay and Journal already compose a plate or note per section.
			sequence(frames, 72);
	}
	return beats;
}

// First paint and subsequent entrances share their tempo. Wobbly overshoots,
// rebounds once, then comes to rest; the photographs take longer to develop.
export function cadence(layout: string, theme?: string) {
	const photo = ['gallery', 'carousel', 'essay', 'mosaic'].includes(layout);
	const text = layout === 'blog' || layout === 'strip';
	const pop = layout === 'webspace';
	const duration = photo ? 760 : text ? 440 : pop ? 400 : 360;
	const spring = theme === 'Wobbly';
	return {
		duration: spring ? duration + 180 : duration,
		rise: photo ? 16 : text ? 7 : pop ? 18 : 12,
		opacity: photo ? 0.48 : spring ? 0.84 : 0.65,
		easing: spring
			? 'linear(0, .45 14%, .93 28%, 1.22 44%, 1.06 60%, .96 76%, 1)'
			: pop
				? 'cubic-bezier(.2,.9,.32,1.14)'
				: 'cubic-bezier(.2,.74,.24,1)'
	};
}

export function previewMotion(root: HTMLElement, firstPaint = false) {
	const layout = root.dataset.layoutPreview ?? '';
	const reduce = matchMedia('(prefers-reduced-motion: reduce)');
	if (
		!layout ||
		layout === 'canvas' ||
		reduce.matches ||
		root.closest('[hidden]') ||
		root.querySelector('[data-post]')
	)
		return;

	const pending = new Map<Element, Beat>();
	const active = new Map<Element, Animation>();

	function play({ parts, delay }: Beat) {
		const { rise, duration, easing, opacity } = cadence(layout, root.dataset.homeTheme);
		for (const part of parts) {
			if (part.contains(document.activeElement)) continue;
			// Add, never replace: the grid positions its tiles with translate, and
			// Links keeps its tilt and the independent hover/press transform.
			const motion = part.animate(
				{
					translate: [`0 ${rise}px`, '0 0'],
					opacity: [opacity - 1, 0]
				},
				{
					id: 'preview-entrance',
					composite: 'add',
					duration,
					easing,
					delay: Math.min(delay, 180),
					fill: 'backwards'
				}
			);
			active.set(part, motion);
			motion.onfinish = () => active.delete(part);
		}
	}

	// Start on insertion, before the first observer delivery. The server page
	// already had its own first paint, so hydration must never rewind it.
	const observer = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				const beat = pending.get(entry.target);
				if (!beat) continue;
				if (entry.isIntersecting) {
					if (beat.offscreen) play({ ...beat, delay: 0 });
					pending.delete(entry.target);
					observer.unobserve(entry.target);
				} else {
					for (const part of beat.parts) {
						active.get(part)?.cancel();
						active.delete(part);
					}
					beat.offscreen = true;
				}
			}
		},
		{ rootMargin: '0px 0px 48px' }
	);
	for (const beat of score(root)) {
		if (!firstPaint) play(beat);
		pending.set(beat.parts[0], beat);
		observer.observe(beat.parts[0]);
	}

	// Blog keeps the list mounted under a hidden wrapper while a post is open.
	const list =
		layout === 'blog' ? root.querySelector('#preview-posts')?.closest('.sections, .copy') : null;
	const article = list && new MutationObserver(stop);
	if (list?.parentElement) article?.observe(list.parentElement, { attributeFilter: ['hidden'] });
	function focus() {
		for (const [part, motion] of active) {
			if (part.contains(document.activeElement)) {
				motion.cancel();
				active.delete(part);
			}
		}
	}
	function stop() {
		article?.disconnect();
		observer.disconnect();
		for (const motion of active.values()) motion.cancel();
		active.clear();
		pending.clear();
		reduce.removeEventListener('change', stop);
		root.removeEventListener('focusin', focus);
	}
	reduce.addEventListener('change', stop);
	root.addEventListener('focusin', focus);
	return stop;
}

export function copyMotion(copy: HTMLElement) {
	// The editor restores its document asynchronously. Only its mode attribute
	// matters; never rescan the document in response to content edits.
	let stop: (() => void) | undefined;
	const mode = new MutationObserver(([{ target }]) => {
		if (!(target instanceof HTMLElement) || target.dataset.atmoSite !== 'editor') return;
		stop?.();
		if (!target.hasAttribute('data-editing')) stop = previewMotion(target);
	});
	mode.observe(copy, { subtree: true, attributeFilter: ['data-editing'] });
	return () => {
		mode.disconnect();
		stop?.();
	};
}
