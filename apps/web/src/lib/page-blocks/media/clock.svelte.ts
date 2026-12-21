/** Match FeedEvents' deferred browser time cut, including in Preview. */
export function mediaClock(needed: () => boolean) {
	let now = $state<number>();
	$effect(() => {
		if (!needed()) return;
		const update = () => (now = Date.now());
		update();
		const timer = setInterval(update, 60_000);
		return () => clearInterval(timer);
	});
	return () => now;
}
