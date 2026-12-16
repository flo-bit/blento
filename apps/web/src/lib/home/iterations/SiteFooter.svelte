<script lang="ts">
	// atmo.page's own legal pages, in the margin around a preview. Never part of a layout: a copy
	// for the editor is made from the layout's nodes alone.
	let {
		canvas
	}: {
		/** The board fills the screen: a corner of it instead of the end of the page. */
		canvas: boolean;
	} = $props();

	const links = [
		{ href: '/privacy', label: 'Privacy' },
		{ href: '/terms', label: 'Terms' },
		{ href: '/imprint', label: 'Imprint' }
	];

	let open = $state(false);
	let menu = $state<HTMLDetailsElement>();
	const outside = (target: EventTarget | null) => !menu?.contains(target as Node | null);

	function keydown(event: KeyboardEvent) {
		if (!open || event.key !== 'Escape') return;
		if (!outside(document.activeElement)) menu?.querySelector('summary')?.focus();
		open = false;
	}
</script>

<svelte:window
	onkeydown={keydown}
	onpointerdowncapture={({ target }) => {
		if (outside(target)) open = false;
	}}
/>

<footer class={{ canvas }}>
	<details
		bind:this={menu}
		bind:open
		onfocusout={({ relatedTarget }) => {
			if (relatedTarget && outside(relatedTarget)) open = false;
		}}
	>
		<summary><span>atmo.page · Legal</span></summary>
		<nav aria-label="atmo.page legal">
			{#each links as { href, label } (href)}
				<a {href}>{label}</a>
			{/each}
		</nav>
	</details>
</footer>

<style>
	/* Below the content, or at the bottom of the screen when the page is shorter: the top it asks
	 * for is past the end of the page, which stops it. The space for the dock follows. */
	footer {
		position: sticky;
		z-index: 2;
		top: 100dvh;
		display: flex;
		justify-content: center;
		font:
			500 12px/1 system-ui,
			sans-serif;
		letter-spacing: 0;
	}
	details {
		position: relative;
	}
	/* A small label with a whole fingertip around it. */
	summary {
		display: flex;
		align-items: center;
		height: 44px;
		list-style: none;
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary span,
	nav {
		border: 1px solid color-mix(in srgb, var(--theme-text) 16%, transparent);
		background: var(--theme-page-bg);
		color: var(--theme-text);
	}
	summary span {
		padding: 7px 11px;
		border-radius: 99px;
	}
	summary:hover span,
	details[open] summary span {
		border-color: color-mix(in srgb, var(--theme-text) 45%, transparent);
	}
	nav {
		position: absolute;
		bottom: 100%;
		left: 50%;
		translate: -50% 0;
		display: flex;
		flex-direction: column;
		min-width: 100%;
		padding: 4px;
		border-radius: 14px;
		box-shadow: 0 4px 16px #09090b26;
	}
	a {
		display: flex;
		align-items: center;
		height: 44px;
		padding-inline: 12px;
		border-radius: 10px;
		font-size: 13px;
	}
	a:hover {
		background: color-mix(in srgb, var(--theme-text) 9%, transparent);
	}
	summary:focus-visible {
		outline: none;
	}
	summary:focus-visible span,
	a:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 1px;
	}
	a:focus-visible {
		outline-offset: -2px;
	}

	/* Beside the dock, level with it, where the page already leaves room. */
	@media (width >= 48rem) {
		footer:not(.canvas) {
			height: 0;
		}
		footer:not(.canvas) details {
			position: absolute;
			bottom: calc(17px - 5rem);
			left: 16px;
		}
		nav {
			left: 0;
			translate: none;
		}
	}

	/* Across from the board's own controls. */
	.canvas {
		position: fixed;
		top: max(12px, env(safe-area-inset-top));
		left: max(12px, env(safe-area-inset-left));
	}
	.canvas nav {
		top: 100%;
		bottom: auto;
		left: 0;
		translate: none;
	}
</style>
