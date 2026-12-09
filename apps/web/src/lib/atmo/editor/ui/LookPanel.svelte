<script lang="ts">
	/**
	 * The site's look, beside the page: left on a wide screen, a sheet from the bottom on a phone,
	 * like the card settings, so each change shows on the page at once. Site-wide on every page.
	 */
	import { Icon, IconButton } from '@atmo-dev/kit';
	import X from '@sketchyicons/svelte/icons/x';
	import { setColor, setPreset, setScheme, type Look } from '../look.ts';
	import type { EditorDoc } from '../tree.ts';
	import LookPicker from './LookPicker.svelte';
	import { closesPanel, panelFocus } from './panel.svelte.ts';

	let {
		open,
		look,
		site,
		avatar,
		name,
		onchange,
		onclose
	}: {
		open: boolean;
		look: Look;
		site: unknown;
		avatar?: string;
		name?: string;
		onchange: (change: (doc: EditorDoc) => void) => void;
		onclose: () => void;
	} = $props();

	let panel: HTMLElement | undefined = $state();
	let heading: HTMLElement | undefined = $state();
	panelFocus(
		() => open,
		() => panel,
		() => heading
	);
</script>

<svelte:window
	onkeydowncapture={(event) => {
		if (open && closesPanel(event)) onclose();
	}}
/>

<aside
	bind:this={panel}
	aria-label="Look"
	inert={!open}
	data-atmo-look
	class={[
		'bg-base-50 dark:bg-base-950 border-base-200 dark:border-base-800 fixed z-40 flex flex-col transition-transform duration-200 motion-reduce:transition-none',
		'inset-x-0 bottom-0 mx-auto max-h-[62dvh] max-w-xl rounded-t-2xl border-t sm:border-x',
		'lg:top-13 lg:right-auto lg:mx-0 lg:max-h-none lg:w-72 lg:max-w-none lg:rounded-none lg:border-t-0 lg:border-l-0',
		open ? 'translate-0' : 'translate-y-full lg:-translate-x-full lg:translate-y-0'
	]}
>
	<header
		class="border-base-200 dark:border-base-800 flex shrink-0 items-center justify-between gap-2 border-b py-2 pr-2 pl-4"
	>
		<h2
			bind:this={heading}
			tabindex="-1"
			class="text-base-950 dark:text-base-50 text-sm font-medium focus:outline-none"
		>
			Look
		</h2>
		<IconButton label="Close look" size="sm" onclick={onclose}>
			<Icon img={X} size={17} />
		</IconButton>
	</header>
	<div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
		<LookPicker
			{look}
			{site}
			{avatar}
			{name}
			onpreset={(id) => onchange((doc) => setPreset(doc, id))}
			oncolor={(role, color) => onchange((doc) => setColor(doc, role, color))}
			onscheme={(scheme) => onchange((doc) => setScheme(doc, scheme))}
		/>
	</div>
</aside>
