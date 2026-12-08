<script lang="ts">
	import { COLUMNS } from '#lib';
	import { CardDefinitionsByType, getColor } from '#lib/cards/index.ts';
	import type { Item } from '#lib/types.ts';
	import type { CardDefinition } from '#lib/cards/types.ts';
	import { Button, Icon, IconButton } from '@atmo-dev/kit';
	import X from '@sketchyicons/svelte/icons/x';
	import Trash from '@sketchyicons/svelte/icons/trash';
	import ColorSelect from '#lib/components/ui/ColorSelect.svelte';
	import SettingsSection from '#lib/cards/_settings/SettingsSection.svelte';
	import SettingsField from '#lib/cards/_settings/SettingsField.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import { dev } from '$app/env';
	import { tick } from 'svelte';

	let {
		open,
		item,
		isMobile,
		onResize,
		ondelete,
		onclose,
		definition
	}: {
		open: boolean;
		item: Item | null;
		/** For a card without a definition of its own (the page.atmo editor's lists and groups). */
		definition?: Partial<CardDefinition>;
		isMobile: boolean;
		onResize: (w: number, h: number) => void;
		ondelete: () => void;
		onclose: () => void;
	} = $props();

	const cardDef = $derived(
		item ? (CardDefinitionsByType[item.cardType] ?? definition ?? null) : null
	);

	// Focus follows the panel: into its heading when it opens, back to what opened it when it
	// closes (or to the card, when that control is gone or hidden). No trap: the page behind stays
	// usable.
	let panel: HTMLElement | undefined = $state();
	let heading: HTMLElement | undefined = $state();
	let opener: HTMLElement | null = null;
	let openedFor: string | null = null;
	let wasOpen = false;

	$effect(() => {
		if (open === wasOpen) return;
		wasOpen = open;
		if (open) {
			const active = document.activeElement;
			opener =
				active instanceof HTMLElement && active !== document.body && !panel?.contains(active)
					? active
					: null;
			openedFor = item?.id ?? null;
			tick().then(() => heading?.focus({ preventScroll: true }));
			return;
		}
		const target = opener;
		const cardId = openedFor;
		opener = openedFor = null;
		tick().then(() => {
			// Only when focus is still in the panel, or was dropped with it.
			const active = document.activeElement;
			if (active && active !== document.body && !panel?.contains(active)) return;
			if (target?.isConnected) target.focus({ preventScroll: true });
			if (target && document.activeElement === target) return;
			const card = cardId ? document.getElementById(cardId) : null;
			card
				?.querySelector<HTMLElement>('[aria-label="Select card"]')
				?.focus({ preventScroll: true });
		});
	});

	const specialColors = ['base', 'accent', 'transparent'] as const;
	const colorModes = ['base', 'accent', 'transparent', 'custom'] as const;
	type ColorMode = (typeof colorModes)[number];
	const colorModeLabels: Record<ColorMode, string> = {
		base: 'Base',
		accent: 'Accent',
		transparent: 'None',
		custom: 'Custom'
	};

	let lastCustomColor = $state('rose');

	const currentColor = $derived(item ? getColor(item) : 'base');
	const colorMode = $derived<ColorMode>(
		(specialColors as readonly string[]).includes(currentColor)
			? (currentColor as ColorMode)
			: 'custom'
	);

	function setColorMode(mode: ColorMode) {
		if (!item) return;
		if (mode === 'custom') {
			item.color = lastCustomColor;
			return;
		}
		if (colorMode === 'custom') {
			lastCustomColor = currentColor;
		}
		item.color = mode;
	}

	function pickCustomColor(label: string) {
		if (!item) return;
		item.color = label;
		lastCustomColor = label;
	}

	const minW = $derived(cardDef?.minW ?? 2);
	const minH = $derived(cardDef?.minH ?? 2);
	const maxW = $derived(cardDef?.maxW ?? COLUMNS);
	const maxH = $derived(cardDef?.maxH ?? (isMobile ? 12 : 6));

	function canSetSize(w: number, h: number) {
		if (!cardDef) return false;
		if (isMobile) {
			return w >= minW && w * 2 <= maxW && h >= minH && h * 2 <= maxH;
		}
		return w >= minW && w <= maxW && h >= minH && h <= maxH;
	}

	function setSize(w: number, h: number) {
		if (isMobile) {
			w *= 2;
			h *= 2;
		}
		onResize(w, h);
	}

	const allColorChoices = [
		{ class: 'text-red-500', label: 'red' },
		{ class: 'text-orange-500', label: 'orange' },
		{ class: 'text-amber-500', label: 'amber' },
		{ class: 'text-yellow-500', label: 'yellow' },
		{ class: 'text-lime-500', label: 'lime' },
		{ class: 'text-green-500', label: 'green' },
		{ class: 'text-emerald-500', label: 'emerald' },
		{ class: 'text-teal-500', label: 'teal' },
		{ class: 'text-cyan-500', label: 'cyan' },
		{ class: 'text-sky-500', label: 'sky' },
		{ class: 'text-blue-500', label: 'blue' },
		{ class: 'text-indigo-500', label: 'indigo' },
		{ class: 'text-violet-500', label: 'violet' },
		{ class: 'text-purple-500', label: 'purple' },
		{ class: 'text-fuchsia-500', label: 'fuchsia' },
		{ class: 'text-pink-500', label: 'pink' },
		{ class: 'text-rose-500', label: 'rose' }
	];

	const selectedCustomColor = $derived(
		colorMode === 'custom' ? allColorChoices.find((c) => c.label === currentColor) : undefined
	);

	const sizeOptions = [
		{ w: 2, h: 2, label: 'Small', preview: 'size-2.5' },
		{ w: 4, h: 2, label: 'Wide', preview: 'h-2.5 w-5' },
		{ w: 2, h: 4, label: 'Tall', preview: 'h-5 w-2.5' },
		{ w: 4, h: 4, label: 'Large', preview: 'size-5' }
	] as const;
	const availableSizes = $derived(sizeOptions.filter((s) => canSetSize(s.w, s.h)));

	function isCurrentSize(w: number, h: number) {
		if (!item) return false;
		const currentW = isMobile ? item.mobileW : item.w;
		const currentH = isMobile ? item.mobileH : item.h;
		const targetW = isMobile ? w * 2 : w;
		const targetH = isMobile ? h * 2 : h;
		return currentW === targetW && currentH === targetH;
	}

	const showColor = $derived(cardDef?.allowSetColor !== false);
	const showSize = $derived(cardDef?.canResize !== false && availableSizes.length > 1);

	// One look for every "pick one" tile in the panel.
	const choice =
		'rounded-ui border-base-300 dark:border-base-800 hover:border-base-400 dark:hover:border-base-700 text-base-700 dark:text-base-300 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 flex cursor-pointer items-center border text-xs transition-colors duration-(--atmo-duration) focus-visible:outline-2 focus-visible:outline-offset-2';
	const chosen =
		'border-accent-700 dark:border-accent-300 hover:border-accent-700 dark:hover:border-accent-300 bg-accent-50 dark:bg-accent-950/30 text-base-950 dark:text-base-50 font-medium';
</script>

<!--
	Left of the page on a wide screen, a sheet from the bottom on a phone or tablet, so the card being
	edited stays in view above it.
-->
<aside
	bind:this={panel}
	aria-label="Card settings"
	inert={!open}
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
			class="text-base-950 dark:text-base-50 flex min-w-0 items-center gap-2 text-sm font-medium focus:outline-none"
		>
			{#if cardDef?.icon}
				<span class="text-base-600 dark:text-base-400 shrink-0">{@html cardDef.icon}</span>
			{/if}
			<span class="truncate">{cardDef?.name ?? 'Card'}</span>
		</h2>
		<IconButton label="Close card settings" size="sm" onclick={onclose}>
			<Icon img={X} size={17} />
		</IconButton>
	</header>

	{#if item && cardDef}
		<div
			class="divide-base-200 dark:divide-base-800 flex min-h-0 flex-1 flex-col divide-y overflow-y-auto overscroll-contain"
		>
			{#if cardDef.settingsComponent || cardDef.canHaveLabel}
				<div class="flex flex-col gap-4 p-4">
					{#if cardDef.settingsComponent}
						<!-- Keyed: a settings form keeps drafts (a URL being typed) that belong to one card. -->
						{#key item.id}
							<cardDef.settingsComponent {item} {onclose} />
						{/key}
					{/if}
					{#if cardDef.canHaveLabel}
						<SettingsField label="Label">
							<Input bind:value={item.cardData.label} placeholder="Shown on the card" />
						</SettingsField>
					{/if}
				</div>
			{/if}

			{#if showColor || showSize}
				<div class="flex flex-col gap-5 p-4">
					{#if showColor}
						<SettingsSection title="Color">
							<div class="grid grid-cols-2 gap-1.5">
								{#each colorModes as mode (mode)}
									<button
										type="button"
										class={[choice, 'gap-2 px-2.5 py-2', colorMode === mode && chosen]}
										onclick={() => setColorMode(mode)}
										aria-pressed={colorMode === mode}
									>
										<span
											class="ring-base-300 dark:ring-base-700 block size-4 shrink-0 overflow-hidden rounded-full ring-1"
											style={mode === 'transparent'
												? 'background-image: linear-gradient(45deg, #cbd5e1 25%, transparent 25%, transparent 75%, #cbd5e1 75%), linear-gradient(45deg, #cbd5e1 25%, transparent 25%, transparent 75%, #cbd5e1 75%); background-size: 6px 6px; background-position: 0 0, 3px 3px;'
												: undefined}
										>
											{#if mode === 'base'}
												<span class="bg-base-300 dark:bg-base-700 block size-full"></span>
											{:else if mode === 'accent'}
												<span class="bg-accent-500 block size-full"></span>
											{:else if mode === 'custom'}
												{@const swatchColor =
													colorMode === 'custom' ? currentColor : lastCustomColor}
												<span
													class="block size-full"
													style={`background-color: var(--color-${swatchColor}-500)`}
												></span>
											{/if}
										</span>
										{colorModeLabels[mode]}
									</button>
								{/each}
							</div>
							{#if colorMode === 'custom'}
								<ColorSelect
									label="Card color"
									selected={selectedCustomColor}
									colors={allColorChoices}
									onselected={(color) => {
										if (typeof color === 'string') return;
										pickCustomColor(color.label);
									}}
									class="w-full gap-1.5"
								/>
							{/if}
						</SettingsSection>
					{/if}

					{#if showSize}
						<SettingsSection title="Size">
							<div class="grid grid-cols-4 gap-1.5">
								{#each availableSizes as size (`${size.w}x${size.h}`)}
									{@const selected = isCurrentSize(size.w, size.h)}
									<button
										type="button"
										class={[choice, 'flex-col gap-1 px-1 pt-1.5 pb-1', selected && chosen]}
										onclick={() => setSize(size.w, size.h)}
										aria-pressed={selected}
									>
										<span class="flex h-6 items-center justify-center">
											<span class={['rounded-[3px] border-2 border-current', size.preview]}></span>
										</span>
										{size.label}
									</button>
								{/each}
							</div>
						</SettingsSection>
					{/if}
				</div>
			{/if}

			<div class="p-2">
				<Button
					variant="ghost"
					size="sm"
					class="w-full justify-start gap-2 text-rose-700 dark:text-rose-300"
					onclick={ondelete}
				>
					<Icon img={Trash} size={16} />
					Delete card
				</Button>
			</div>

			{#if dev}
				<div class="text-base-500 dark:text-base-400 px-4 py-2 font-mono text-xs">
					<span class="opacity-60">type:</span>
					{item.cardType}
				</div>
			{/if}
		</div>
	{/if}
</aside>
