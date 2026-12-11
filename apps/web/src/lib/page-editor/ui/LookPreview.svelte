<script lang="ts">
	/**
	 * A preset as a small page: the site's avatar and name, then three cards, a plain one, an
	 * accent one and one with a button, drawn with the preset's own variables (fonts, radii,
	 * surfaces, shadows, density) at a fixed size and zoomed to fit, so borders and text stay sharp.
	 * The variables come from the `[data-look-preview]` rules of `Look.svelte`.
	 */
	let {
		id,
		scheme,
		avatar,
		name
	}: {
		id: string;
		/** `light` or `dark` for a site with a fixed mode; none follows the editor's. */
		scheme?: string;
		avatar?: string;
		name?: string;
	} = $props();

	const WIDTH = 280;
	let width = $state(0);

	const card = (accent = false) =>
		[
			`background-color: var(--theme-card${accent ? '-accent' : ''}-bg)`,
			`border: var(--theme-card-border-width) solid var(--theme-card${accent ? '-accent' : ''}-border)`,
			'border-radius: calc(var(--theme-card-radius) * 0.5)',
			'box-shadow: var(--theme-card-shadow)'
		].join(';');
	const line = (accent: boolean, w: string, strong = false) =>
		`width: ${w}; background-color: var(--theme-card${accent ? '-accent' : ''}-${strong ? 'text' : 'text-muted'}); opacity: ${strong ? 0.85 : 0.45}`;
</script>

<span bind:clientWidth={width} class="block aspect-[7/5] w-full overflow-hidden">
	<span
		data-look-preview={id}
		class={['flex flex-col', scheme]}
		style:width="{WIDTH}px"
		style:height="{WIDTH * (5 / 7)}px"
		style:zoom={width ? width / WIDTH : 1}
		style:visibility={width ? undefined : 'hidden'}
		style:padding="18px 20px"
		style:gap="14px"
		style:background-color="var(--theme-page-bg)"
		style:color="var(--theme-text)"
		style:font-family="var(--theme-font-body)"
	>
		<span class="flex min-w-0 items-center gap-2.5">
			{#if avatar}
				<img
					src={avatar}
					alt=""
					class="size-9 shrink-0 object-cover"
					style:border-radius="var(--theme-avatar-radius)"
					style:border="1px solid var(--theme-avatar-border)"
				/>
			{:else}
				<span
					class="block size-9 shrink-0"
					style:background-color="var(--theme-card-accent-bg)"
					style:border-radius="var(--theme-avatar-radius)"
				></span>
			{/if}
			<span
				class="truncate text-[22px] leading-tight"
				style:font-family="var(--theme-font-heading)"
				style:font-weight="var(--theme-title-weight)"
			>
				{name || 'Your name'}
			</span>
		</span>
		<span
			class="grid min-h-0 flex-1 grid-cols-2 grid-rows-2"
			style:gap="calc(var(--theme-card-margin) * 0.75 + 4px)"
		>
			<!-- The preset's type, large, then a line of text under it. -->
			<span class="row-span-2 flex flex-col justify-between px-3.5 py-3" style={card()}>
				<span
					class="text-[34px] leading-none"
					style:color="var(--theme-card-heading)"
					style:font-family="var(--theme-font-heading)"
					style:font-weight="var(--theme-title-weight)"
				>
					Aa
				</span>
				<span class="flex flex-col gap-1.5">
					<span class="block h-2.5 rounded-full" style={line(false, '80%', true)}></span>
					<span class="block h-2 rounded-full" style={line(false, '55%')}></span>
				</span>
			</span>
			<span class="flex flex-col justify-end gap-1.5 p-3" style={card(true)}>
				<span class="block h-2.5 rounded-full" style={line(true, '65%', true)}></span>
			</span>
			<span class="flex items-end p-2.5" style={card()}>
				<span
					class="block h-4 w-14"
					style:background-color="var(--theme-button-bg)"
					style:border="var(--theme-button-border-width) solid var(--theme-button-border)"
					style:border-radius="var(--theme-button-radius)"
				></span>
			</span>
		</span>
	</span>
</span>
