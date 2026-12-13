import { tick } from 'svelte';

// Move the keyed frames, not their children: keep focus, uploads and local editor state.
export function sectionMotion(site: HTMLElement | undefined, scale: number) {
	if (!site || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	const frames = [...site.querySelectorAll<HTMLElement>('.section-frame.editing')];
	const before = frames.map((frame) => frame.getBoundingClientRect().top);
	void tick().then(() => {
		for (const [i, frame] of frames.entries()) {
			if (!frame.isConnected) continue;
			for (const animation of frame.getAnimations()) {
				if (animation.id === 'section-move') animation.cancel();
			}
			const dy = (before[i] - frame.getBoundingClientRect().top) / scale;
			if (dy)
				frame.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
					id: 'section-move',
					duration: 210,
					easing: 'ease-out'
				});
		}
	});
}
