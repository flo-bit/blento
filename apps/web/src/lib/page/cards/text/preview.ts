/** Measure the actual typeset copy, not a second, approximate rendering of the Markdown. */
export function watchPreview(
	box: HTMLElement,
	copy: HTMLElement,
	adaptive: boolean,
	onOverflow: (overflow: boolean) => void
) {
	function measure() {
		if (!box.clientWidth || !box.clientHeight) return;
		const style = getComputedStyle(box);
		const height =
			box.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
		const fits = () => copy.offsetHeight <= height + 1 && copy.scrollWidth <= copy.clientWidth + 1;

		// Display and Quote can overshoot with the actual typeface or explicit breaks. Only
		// take back the extra scale the look added, never shrink below the author's size.
		copy.style.removeProperty('font-size');
		if (adaptive && !fits()) {
			let low = parseFloat(style.fontSize);
			let high = parseFloat(getComputedStyle(copy).fontSize);
			while (high - low > 1) {
				const middle = (low + high) / 2;
				copy.style.fontSize = `${middle}px`;
				if (fits()) low = middle;
				else high = middle;
			}
			copy.style.fontSize = `${low}px`;
		}
		const overflow = !fits();
		onOverflow(overflow);
		// Clipped links cannot be scrolled into view. Keep only the visible ones tabbable;
		// the reader has its own complete copy, including all links.
		const bottom = box.getBoundingClientRect().bottom;
		for (const link of copy.querySelectorAll<HTMLElement>('a, input, audio, video')) {
			link.inert = overflow && link.getBoundingClientRect().top >= bottom - 8;
		}
	}

	let frame = 0;
	function schedule() {
		cancelAnimationFrame(frame);
		frame = requestAnimationFrame(measure);
	}
	const observer = new ResizeObserver(schedule);
	observer.observe(box);
	observer.observe(copy);
	document.fonts.addEventListener('loadingdone', schedule);
	measure();
	return () => {
		observer.disconnect();
		document.fonts.removeEventListener('loadingdone', schedule);
		cancelAnimationFrame(frame);
	};
}
