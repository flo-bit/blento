<script lang="ts">
	/**
	 * The site's look: a preset (each shown as a small page in that preset, with the site's own
	 * colours, avatar and name), the accent and base colours, and light/dark. Every choice is
	 * passed up at once; the editor writes it into `site.theme` and redraws the page.
	 */
	import { accentNames, baseNames } from '@blento/atmo-theme';
	import { PRESETS, SCHEME_OPTIONS, type Look } from '../look.ts';
	import { adoptCss, previewTheme } from '../../theme.ts';
	import Segmented from './Segmented.svelte';

	let {
		look,
		site,
		avatar,
		name,
		full = true,
		onpreset,
		oncolor,
		onscheme
	}: {
		look: Look;
		/** The stored site theme: the previews keep its colours and scheme. */
		site: unknown;
		avatar?: string;
		name?: string;
		/** False: the presets and the accent only (the first step of a new site). */
		full?: boolean;
		onpreset: (id: (typeof PRESETS)[number]['id']) => void;
		oncolor?: (role: 'accent' | 'base', name: string) => void;
		onscheme?: (scheme: Look['scheme']) => void;
	} = $props();

	const previews = $derived(
		PRESETS.map((preset) => ({
			...preset,
			theme: previewTheme(site, preset.id, `[data-look-preview='${preset.id}']`)
		}))
	);
	$effect(() => adoptCss(previews.map((preview) => preview.theme.css).join('')));

	const title = (color: string) => color[0].toUpperCase() + color.slice(1);
	const swatch =
		'size-7 cursor-pointer rounded-full outline-none transition-shadow hover:ring-2 hover:ring-base-400 hover:ring-offset-2 hover:ring-offset-base-50 dark:hover:ring-base-600 dark:hover:ring-offset-base-950 focus-visible:ring-2 focus-visible:ring-accent-600 focus-visible:ring-offset-2 focus-visible:ring-offset-base-50 dark:focus-visible:ring-offset-base-950 aria-pressed:ring-2 aria-pressed:ring-base-950 aria-pressed:ring-offset-2 aria-pressed:ring-offset-base-50 dark:aria-pressed:ring-base-50 dark:aria-pressed:ring-offset-base-950';
	// Written out in full so that Tailwind finds them.
	const ACCENT: Record<string, string> = {
		red: 'bg-red-500',
		orange: 'bg-orange-500',
		amber: 'bg-amber-500',
		yellow: 'bg-yellow-500',
		lime: 'bg-lime-500',
		green: 'bg-green-500',
		emerald: 'bg-emerald-500',
		teal: 'bg-teal-500',
		cyan: 'bg-cyan-500',
		sky: 'bg-sky-500',
		blue: 'bg-blue-500',
		indigo: 'bg-indigo-500',
		violet: 'bg-violet-500',
		purple: 'bg-purple-500',
		fuchsia: 'bg-fuchsia-500',
		pink: 'bg-pink-500',
		rose: 'bg-rose-500'
	};
	const BASE: Record<string, string> = {
		gray: 'bg-gray-500',
		zinc: 'bg-zinc-500',
		neutral: 'bg-neutral-500',
		stone: 'bg-stone-500',
		slate: 'bg-slate-500',
		mist: 'bg-mist-500',
		mauve: 'bg-mauve-500',
		olive: 'bg-olive-500',
		taupe: 'bg-taupe-500'
	};
	const legend = 'text-base-950 dark:text-base-50 mb-2.5 text-sm font-medium';
</script>

<div class="flex flex-col gap-6">
	<div role="radiogroup" aria-label="Style" class="grid grid-cols-2 gap-3">
		{#each previews as preview (preview.id)}
			{@const chosen = look.preset === preview.id}
			<button
				type="button"
				role="radio"
				aria-checked={chosen}
				aria-label={preview.name}
				data-look={preview.id}
				class={[
					'group focus-visible:outline-accent-600 flex cursor-pointer flex-col gap-1.5 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2'
				]}
				onclick={() => onpreset(preview.id)}
			>
				<!-- A small page in this preset: page, avatar, name, a card, an accent card, a button. -->
				<span
					data-look-preview={preview.id}
					class={[
						'block w-full overflow-hidden rounded-xl p-3 ring-offset-2 transition-shadow',
						'ring-offset-base-50 dark:ring-offset-base-950',
						chosen
							? 'ring-base-950 dark:ring-base-50 ring-2'
							: 'ring-base-200 dark:ring-base-800 group-hover:ring-base-400 dark:group-hover:ring-base-600 ring-1'
					]}
					style:background-color="var(--theme-page-bg)"
					style:color="var(--theme-text)"
					style:font-family="var(--theme-font-body)"
				>
					<span class="flex items-center gap-1.5">
						{#if avatar}
							<img
								src={avatar}
								alt=""
								class="size-5 shrink-0 object-cover"
								style:border-radius="var(--theme-avatar-radius)"
							/>
						{:else}
							<span
								class="block size-5 shrink-0"
								style:background-color="var(--theme-card-accent-bg)"
								style:border-radius="var(--theme-avatar-radius)"
							></span>
						{/if}
						<span
							class="truncate text-xs"
							style:font-family="var(--theme-font-heading)"
							style:font-weight="var(--theme-title-weight)"
						>
							{name || 'Your name'}
						</span>
					</span>
					<span class="mt-2 grid grid-cols-2 gap-1.5">
						<span
							class="block h-8"
							style:background-color="var(--theme-card-bg)"
							style:border="var(--theme-card-border-width) solid var(--theme-card-border)"
							style:border-radius="calc(var(--theme-card-radius) / 2.5)"
							style:box-shadow="var(--theme-card-shadow)"
						></span>
						<span
							class="block h-8"
							style:background-color="var(--theme-card-accent-bg)"
							style:border="var(--theme-card-border-width) solid var(--theme-card-accent-border)"
							style:border-radius="calc(var(--theme-card-radius) / 2.5)"
							style:box-shadow="var(--theme-card-shadow)"
						></span>
					</span>
					<span
						class="mt-1.5 block h-2.5 w-1/2"
						style:background-color="var(--theme-button-bg)"
						style:border-radius="var(--theme-button-radius)"
					></span>
				</span>
				<span
					class={[
						'px-0.5 text-xs',
						chosen
							? 'text-base-950 dark:text-base-50 font-medium'
							: 'text-base-600 dark:text-base-400'
					]}
				>
					{preview.name}
				</span>
			</button>
		{/each}
	</div>

	<fieldset>
		<legend class={legend}>Accent</legend>
		<div class="flex flex-wrap gap-2.5">
			{#each accentNames as color (color)}
				<button
					type="button"
					aria-label={title(color)}
					title={title(color)}
					aria-pressed={look.accent === color}
					class={[swatch, ACCENT[color]]}
					onclick={() => oncolor?.('accent', color)}
				></button>
			{/each}
		</div>
	</fieldset>
	{#if full}
		<fieldset>
			<legend class={legend}>Base</legend>
			<div class="flex flex-wrap gap-2.5">
				{#each baseNames as color (color)}
					<button
						type="button"
						aria-label={title(color)}
						title={title(color)}
						aria-pressed={look.base === color}
						class={[swatch, BASE[color]]}
						onclick={() => oncolor?.('base', color)}
					></button>
				{/each}
			</div>
		</fieldset>
		<div>
			<p class={legend}>Mode</p>
			<Segmented
				label="Mode"
				options={SCHEME_OPTIONS}
				value={look.scheme}
				onchange={(scheme) => onscheme?.(scheme)}
			/>
		</div>
	{/if}
</div>
