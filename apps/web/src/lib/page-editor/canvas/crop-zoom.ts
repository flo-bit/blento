// Trackpad pinches arrive as Ctrl+wheel in Chromium and Firefox, but as
// cumulative gesture events in Safari. Scope both to the active crop only.
export function cropZoom(
	area: HTMLElement,
	begin: (
		x: number,
		y: number
	) => { update: (factor: number) => number; end: () => void } | undefined
) {
	let session: ReturnType<typeof begin>;
	let factor = 1;
	let safari = false;
	let timer: ReturnType<typeof setTimeout>;
	const listeners = new AbortController();
	const options = { passive: false, signal: listeners.signal };
	function finish() {
		clearTimeout(timer);
		safari = false;
		factor = 1;
		const last = session;
		session = undefined;
		last?.end();
	}
	function wheel(event: WheelEvent) {
		if (event.defaultPrevented || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY))
			return;
		session ??= begin(event.clientX, event.clientY);
		if (!session) return;
		event.preventDefault();
		event.stopPropagation();
		if (safari) return;
		const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? area.clientHeight : 1;
		// Accumulate fractional deltas before rounding to the document's integer zoom.
		factor = session.update(
			factor * Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.003))
		);
		clearTimeout(timer);
		timer = setTimeout(finish, 200);
	}
	function gesture(event: Event) {
		const { clientX, clientY, scale } = event as MouseEvent & { scale: number };
		if (event.type === 'gesturestart') {
			if (event.defaultPrevented) return;
			finish();
			session = begin(clientX, clientY);
			safari = !!session;
		}
		if (!safari || !session) return;
		event.preventDefault();
		event.stopPropagation();
		if (event.type === 'gestureend') finish();
		else if (event.type === 'gesturechange' && Number.isFinite(scale)) session.update(scale);
	}
	area.addEventListener('wheel', wheel, options);
	for (const name of ['gesturestart', 'gesturechange', 'gestureend'])
		area.addEventListener(name, gesture, options);
	// Flush before Done, Undo, panning or leaving the crop, not after the next edit.
	for (const name of ['pointerdown', 'keydown', 'input'])
		window.addEventListener(name, finish, { capture: true, signal: listeners.signal });
	window.addEventListener('blur', finish, { signal: listeners.signal });
	return {
		destroy() {
			clearTimeout(timer);
			listeners.abort();
		}
	};
}
