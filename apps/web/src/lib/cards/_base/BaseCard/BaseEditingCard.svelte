<script lang="ts">
	import type { WithElementRef } from 'bits-ui';
	import type { HTMLAttributes } from 'svelte/elements';
	import BaseCard from './BaseCard.svelte';
	import type { Item } from '#lib/types.ts';
	import { Button, Label, Popover } from '@atmo-dev/kit';
	import { cn } from '#lib/cn.ts';
	import ColorSelect from '#lib/components/ui/ColorSelect.svelte';
	import { AllCardDefinitions, CardDefinitionsByType, getColor } from '../..';
	import { COLUMNS } from '#lib';
	import {
		getCanEdit,
		getIsCoarse,
		getIsMobile,
		getIsRealMobile,
		getSelectedCardId,
		getSelectCard,
		getToggleCardSettings,
		getPanelSettings,
		hasPanelSettings
	} from '#lib/website/data/context.ts';
	import PlainTextEditor from '#lib/components/PlainTextEditor.svelte';

	const customColorChoices = [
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

	const specialColors = ['base', 'accent', 'transparent'] as const;
	const colorModes = ['base', 'accent', 'transparent', 'custom'] as const;
	type ColorMode = (typeof colorModes)[number];

	let lastCustomColor = $state('rose');

	export type BaseEditingCardProps = {
		item: Item;
		ondelete: () => void;
		onsetsize?: (newW: number, newH: number) => void;
		showGridControls?: boolean;
	} & WithElementRef<HTMLAttributes<HTMLDivElement>>;

	let {
		item = $bindable(),
		children,
		ref = $bindable(null),
		onsetsize,
		ondelete,
		showGridControls = true,
		...rest
	}: BaseEditingCardProps = $props();

	const currentColor = $derived(getColor(item));
	const colorMode = $derived<ColorMode>(
		(specialColors as readonly string[]).includes(currentColor)
			? (currentColor as ColorMode)
			: 'custom'
	);
	const selectedCustomColor = $derived(
		colorMode === 'custom' ? customColorChoices.find((c) => c.label === currentColor) : undefined
	);

	function setColorMode(mode: ColorMode) {
		if (mode === 'custom') {
			item.color = lastCustomColor;
			return;
		}
		if (colorMode === 'custom') lastCustomColor = currentColor;
		item.color = mode;
	}

	function pickCustomColor(label: string) {
		item.color = label;
		lastCustomColor = label;
	}

	let canEdit = getCanEdit();
	let isMobile = getIsMobile();
	let isRealMobile = getIsRealMobile();
	let isCoarse = getIsCoarse();

	let selectedCardId = getSelectedCardId();
	let selectCard = getSelectCard();
	let toggleCardSettings = getToggleCardSettings();
	// The settings panel has colour and size: no toolbar under the card.
	const panelSettings = hasPanelSettings() && getPanelSettings();
	let isSelected = $derived(selectedCardId?.() === item.id);

	let overlayDownX = 0;
	let overlayDownY = 0;
	function handleOverlayPointerDown(e: PointerEvent) {
		overlayDownX = e.clientX;
		overlayDownY = e.clientY;
	}
	function handleOverlayPointerUp(e: PointerEvent) {
		const dx = Math.abs(e.clientX - overlayDownX);
		const dy = Math.abs(e.clientY - overlayDownY);
		if (dx >= 5 || dy >= 5) return;
		// Defer to next frame so the synthetic click from this tap fires while
		// the overlay is still mounted — otherwise the click falls through to
		// whatever inner button is now exposed (file picker, popover trigger, …).
		requestAnimationFrame(() => selectCard?.(item.id));
	}

	let colorPopoverOpen = $state(false);

	const cardDef = $derived(CardDefinitionsByType[item.cardType] ?? {});

	const minW = $derived(cardDef.minW ?? (isMobile() ? 2 : 2));
	const minH = $derived(cardDef.minH ?? (isMobile() ? 2 : 2));

	const maxW = $derived(cardDef.maxW ?? COLUMNS);
	const maxH = $derived(cardDef.maxH ?? (isMobile() ? 12 : 6));

	// Resize handle state
	let isResizing = $state(false);
	let resizeStartX = $state(0);
	let resizeStartY = $state(0);
	let resizeStartW = $state(0);
	let resizeStartH = $state(0);

	function handleResizeStart(e: PointerEvent) {
		e.preventDefault();
		e.stopPropagation();
		isResizing = true;
		resizeStartX = e.clientX;
		resizeStartY = e.clientY;
		// For mobile view, sizes are doubled so we need to account for that
		resizeStartW = isMobile() ? (item.mobileW ?? item.w) : item.w;
		resizeStartH = isMobile() ? (item.mobileH ?? item.h) : item.h;

		document.addEventListener('pointermove', handleResizeMove);
		document.addEventListener('pointerup', handleResizeEnd);
	}

	function handleResizeMove(e: PointerEvent) {
		if (!isResizing || !ref) return;

		// Get the container width to calculate cell size
		const container = ref.closest('.\\@container\\/grid') as HTMLElement;
		if (!container) return;

		const containerRect = container.getBoundingClientRect();
		const cellSize = containerRect.width / COLUMNS;

		// Calculate delta in grid units (each visual unit is 2 grid units)
		const deltaX = e.clientX - resizeStartX;
		const deltaY = e.clientY - resizeStartY;

		// Convert pixel delta to grid units (2 grid units = 1 visual cell)
		const gridDeltaW = Math.round(deltaX / cellSize);
		const gridDeltaH = Math.round(deltaY / cellSize);

		let newW = resizeStartW + gridDeltaW;
		let newH = resizeStartH + gridDeltaH;

		if (isMobile()) {
			newW = Math.round(newW / 4) * 4;
		} else {
			newW = Math.round(newW / 2) * 2;
		}
		let mult = isMobile() ? 2 : 1;

		// Clamp to min/max
		newW = Math.max(minW * mult, Math.min(maxW, newW));
		newH = Math.max(minH * mult, Math.min(maxH, newH));

		// Only call onsetsize if size changed
		const currentW = isMobile() ? (item.mobileW ?? item.w) : item.w;
		const currentH = isMobile() ? (item.mobileH ?? item.h) : item.h;

		if (newW !== currentW || newH !== currentH) {
			onsetsize?.(newW, newH);
		}
	}

	function handleResizeEnd() {
		isResizing = false;
		document.removeEventListener('pointermove', handleResizeMove);
		document.removeEventListener('pointerup', handleResizeEnd);
	}

	function canSetSize(w: number, h: number) {
		if (!cardDef) return false;

		if (isMobile()) {
			return w >= minW && w * 2 <= maxW && h >= minH && h * 2 <= maxH;
		}

		return w >= minW && w <= maxW && h >= minH && h <= maxH;
	}

	function setSize(w: number, h: number) {
		if (isMobile()) {
			w *= 2;
			h *= 2;
		}
		onsetsize?.(w, h);
	}

	let changePopoverOpen = $state(false);

	const changeOptions = $derived(AllCardDefinitions.filter((def) => def.canChange?.(item)));

	function applyChange(def: (typeof AllCardDefinitions)[number]) {
		const updated = def.change ? def.change(item) : item;
		if (updated && updated !== item) {
			item = updated;
		}
		item.cardType = def.type;
		changePopoverOpen = false;
	}

	function getChangeLabel(def: (typeof AllCardDefinitions)[number]) {
		return def.name;
	}
</script>

<BaseCard
	{item}
	isEditing={true}
	data-card-type={item.cardType}
	bind:ref
	showOutline={isResizing || isSelected}
	class={[
		'scale-100 starting:scale-0 starting:opacity-0',
		isSelected ? 'outline-accent-500 z-10 touch-none' : ''
	]}
	{...rest}
>
	{#if !isSelected}
		<!-- Overlay captures pointer events so dragging cards doesn't accidentally
			 select text / trigger inner content. Click (no drag) selects the card. -->
		<div
			role="button"
			aria-label="Select card"
			tabindex="-1"
			class="absolute inset-0 z-30 cursor-pointer focus:outline-none"
			onpointerdown={handleOverlayPointerDown}
			onpointerup={handleOverlayPointerUp}
		></div>
	{/if}
	<div class={isSelected ? 'contents' : 'inert-content'}>
		{@render children?.()}
	</div>

	{#if cardDef.canHaveLabel}
		<div
			class={cn(
				'bg-base-200/70 dark:bg-base-900/70 absolute top-2 left-2 z-100 w-fit max-w-[calc(100%-1rem)] rounded-md rounded-tl-2xl px-2.25 py-0.75 backdrop-blur-md',
				!item.cardData.label && 'hidden lg:group-hover/card:block'
			)}
		>
			<PlainTextEditor
				class="text-base-900 dark:text-base-50 w-fit text-base font-semibold"
				key="label"
				bind:contentDict={item.cardData}
				placeholder="Label"
			/>
		</div>
	{/if}

	{#snippet controls()}
		<!-- class="bg-base-100 border-base-200 dark:bg-base-800 dark:border-base-700 absolute -top-3 -left-3 hidden cursor-pointer items-center justify-center rounded-full border p-2 shadow-lg group-focus-within:inline-flex group-hover/card:inline-flex" -->
		{#if canEdit()}
			{#if changeOptions.length > 1}
				<div
					class={[
						'absolute -top-3 -right-3 hidden lg:group-focus-within:inline-flex lg:group-hover/card:inline-flex',
						changePopoverOpen ? 'inline-flex' : ''
					]}
				>
					<Popover bind:open={changePopoverOpen} class="bg-base-50 dark:bg-base-900">
						{#snippet trigger({ props })}
							<Button size="icon" variant="secondary" {...props}>
								<svg
									xmlns="http://www.w3.org/2000/svg"
									fill="none"
									viewBox="0 0 24 24"
									stroke-width="1.5"
									stroke="currentColor"
									class="size-6"
								>
									<path
										stroke-linecap="round"
										stroke-linejoin="round"
										d="M7.5 21 3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5"
									/>
								</svg>

								<span class="sr-only">Change card type</span>
							</Button>
						{/snippet}

						<div class="flex min-w-36 flex-col gap-1">
							<Label class="mb-2">Card type</Label>
							{#each changeOptions as changeDef, i (i)}
								<Button
									class="justify-start"
									variant={changeDef.type === item.cardType ? 'primary' : 'ghost'}
									onclick={() => applyChange(changeDef)}
								>
									{getChangeLabel(changeDef)}
								</Button>
							{/each}
						</div>
					</Popover>
				</div>
			{/if}

			<Button
				size="icon"
				variant="secondary"
				onclick={() => {
					ondelete();
				}}
				class="absolute -top-3 -left-3 hidden border-rose-500/30 bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 lg:group-focus-within:inline-flex lg:group-hover/card:inline-flex dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
			>
				<svg
					xmlns="http://www.w3.org/2000/svg"
					fill="none"
					viewBox="0 0 24 24"
					stroke-width="1.5"
					stroke="currentColor"
					class="size-4"
				>
					<path
						stroke-linecap="round"
						stroke-linejoin="round"
						d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0"
					/>
				</svg>

				<span class="sr-only">Delete card</span>
			</Button>

			{#if !panelSettings}
				<div
					class={[
						'translate absolute -bottom-7 w-full items-center justify-center pt-1.5 text-xs lg:group-focus-within:inline-flex lg:group-hover/card:inline-flex',
						isRealMobile() ? 'hidden' : colorPopoverOpen || isSelected ? 'inline-flex' : 'hidden'
					]}
				>
					<div
						class="bg-base-100 border-base-200 dark:bg-base-800 dark:border-base-700 z-100 inline-flex items-center gap-0.5 rounded-xl border p-0.5 px-1.5 shadow-md"
					>
						{#if cardDef.allowSetColor !== false}
							<Popover bind:open={colorPopoverOpen}>
								{#snippet trigger({ props })}
									<button
										{...props}
										class={[
											'm-1.5 size-3 cursor-pointer rounded-full',
											!item.color || item.color === 'base' || item.color === 'transparent'
												? 'text-base-800 dark:text-base-200'
												: 'text-accent-500'
										]}
									>
										<svg
											xmlns="http://www.w3.org/2000/svg"
											fill="none"
											viewBox="0 0 24 24"
											stroke-width="2.25"
											stroke="currentColor"
											class="size-3"
										>
											<path
												stroke-linecap="round"
												stroke-linejoin="round"
												d="M9.53 16.122a3 3 0 0 0-5.78 1.128 2.25 2.25 0 0 1-2.4 2.245 4.5 4.5 0 0 0 8.4-2.245c0-.399-.078-.78-.22-1.128Zm0 0a15.998 15.998 0 0 0 3.388-1.62m-5.043-.025a15.994 15.994 0 0 1 1.622-3.395m3.42 3.42a15.995 15.995 0 0 0 4.764-4.648l3.876-5.814a1.151 1.151 0 0 0-1.597-1.597L14.146 6.32a15.996 15.996 0 0 0-4.649 4.763m3.42 3.42a6.776 6.776 0 0 0-3.42-3.42"
											/>
										</svg>
									</button>
								{/snippet}
								<div class="flex flex-col gap-2 p-1">
									<div class="grid grid-cols-4 gap-1.5">
										{#each colorModes as mode (mode)}
											<button
												type="button"
												class={[
													'group flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-1.5 transition-colors',
													colorMode === mode
														? 'border-accent-500 bg-accent-500/10'
														: 'border-base-200 dark:border-base-700 hover:bg-base-100 dark:hover:bg-base-800'
												]}
												onclick={() => setColorMode(mode)}
												aria-pressed={colorMode === mode}
											>
												<span
													class={[
														'block size-5 overflow-hidden rounded-full ring-1 transition-colors',
														colorMode === mode
															? 'ring-accent-500'
															: 'ring-base-300 dark:ring-base-700'
													]}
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
												<span
													class={[
														'text-[10px] capitalize',
														colorMode === mode
															? 'text-accent-600 dark:text-accent-400 font-medium'
															: 'text-base-600 dark:text-base-400'
													]}
												>
													{mode}
												</span>
											</button>
										{/each}
									</div>
									{#if colorMode === 'custom'}
										<ColorSelect
											label="Card color"
											selected={selectedCustomColor}
											colors={customColorChoices}
											onselected={(color) => {
												if (typeof color === 'string') return;
												pickCustomColor(color.label);
											}}
											class="w-64"
										/>
									{/if}
								</div>
							</Popover>
						{/if}

						{#if showGridControls && canSetSize(2, 2)}
							<button
								onclick={() => {
									setSize(2, 2);
								}}
								class="hover:bg-accent-500/10 cursor-pointer rounded-lg p-1.5"
							>
								<div class="border-base-900 dark:border-base-50 size-2 rounded-xs border"></div>

								<span class="sr-only">set size to 1x1</span>
							</button>
						{/if}

						{#if showGridControls && canSetSize(4, 2)}
							<button
								onclick={() => {
									setSize(4, 2);
								}}
								class="hover:bg-accent-500/10 cursor-pointer rounded-lg p-1.5"
							>
								<div class="border-base-900 dark:border-base-50 h-2 w-3.5 rounded-xs border"></div>
								<span class="sr-only">set size to 2x1</span>
							</button>
						{/if}
						{#if showGridControls && canSetSize(2, 4)}
							<button
								onclick={() => {
									setSize(2, 4);
								}}
								class="hover:bg-accent-500/10 cursor-pointer rounded-lg p-1.5"
							>
								<div class="border-base-900 dark:border-base-50 h-3.5 w-2 rounded-xs border"></div>

								<span class="sr-only">set size to 1x2</span>
							</button>
						{/if}
						{#if showGridControls && canSetSize(4, 4)}
							<button
								onclick={() => {
									setSize(4, 4);
								}}
								class="hover:bg-accent-500/10 cursor-pointer rounded-lg p-1.5"
							>
								<div class="border-base-900 dark:border-base-50 size-3.5 rounded-xs border"></div>

								<span class="sr-only">set size to 2x2</span>
							</button>
						{/if}

						<button
							onclick={() => toggleCardSettings?.(item.id)}
							class="hover:bg-accent-500/10 cursor-pointer rounded-lg p-1.5"
						>
							<svg
								xmlns="http://www.w3.org/2000/svg"
								fill="none"
								viewBox="0 0 24 24"
								stroke-width="2"
								stroke="currentColor"
								class="size-3.5"
							>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.43.992a7.723 7.723 0 0 1 0 .255c-.008.378.137.75.43.991l1.004.827c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.47 6.47 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.281c-.09.543-.56.94-1.11.94h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.991a6.932 6.932 0 0 1 0-.255c.007-.38-.138-.751-.43-.992l-1.004-.827a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.28Z"
								/>
								<path
									stroke-linecap="round"
									stroke-linejoin="round"
									d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z"
								/>
							</svg>
							<span class="sr-only">Card settings</span>
						</button>
					</div>
				</div>
			{/if}

			{#if showGridControls && cardDef.canResize !== false}
				<!-- Resize handle at bottom right corner -->
				<div
					role="separator"
					onpointerdown={handleResizeStart}
					class={[
						'bg-base-300/70 dark:bg-base-900/70 pointer-events-auto absolute right-2 bottom-2 z-40 cursor-se-resize touch-none rounded-md rounded-br-2xl p-1.5 lg:group-hover/card:block',
						// Touch has no hover: the selected card shows its handle, a little larger.
						isSelected && isCoarse() ? 'block p-2.5' : 'hidden'
					]}
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						class="dark:text-base-300 text-base-600 size-4"
					>
						<circle cx="9" cy="12" r="1" />
						<circle cx="9" cy="5" r="1" />
						<circle cx="9" cy="19" r="1" />
						<circle cx="15" cy="12" r="1" />
						<circle cx="15" cy="5" r="1" />
						<circle cx="15" cy="19" r="1" />
					</svg>
					<span class="sr-only">Resize card</span>
				</div>
			{/if}
		{/if}
	{/snippet}
</BaseCard>

<style>
	.inert-content {
		display: contents;
	}
	.inert-content :global(*) {
		pointer-events: none !important;
	}
</style>
