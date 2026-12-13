<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, IconButton, Input, Modal } from '@atmo-dev/kit';
	import Picker from '../stickers/Picker.svelte';
	import { pin, type Pin } from '../stickers/records.ts';
	import {
		ImagePlus,
		Crop,
		Check,
		Sticker,
		Type,
		Shapes,
		Copy,
		ArrowDown,
		ArrowUp,
		Lock,
		LockOpen,
		Trash2,
		SlidersHorizontal,
		Plus,
		ChevronLeft,
		ChevronRight,
		Layers
	} from '@sketchyicons/svelte';
	import type { EditorProps } from '../types.ts';
	import { safeHref } from '#lib/page/safe.ts';
	import {
		readScene,
		paper,
		forms,
		faces,
		maxSheets,
		clamp,
		turn,
		type Piece,
		type Kind
	} from './scene.ts';
	import { change } from './changes.ts';
	import Board from './Board.svelte';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	import Inspector from '#lib/page-editor/ui/Sheet.svelte';
	import Sheet from './Sheet.svelte';
	import Art from './Art.svelte';
	let { ed, section, options, leaves, kind }: EditorProps = $props();
	const zine = $derived(kind === 'zine');
	const stock = $derived(paper(options, zine));
	const items = $derived((section.children ?? []).map((node) => leaves.get(node.id)));
	const scene = $derived(readScene(options));
	let pageKey = $state('cover'),
		selection = $state<string>(),
		shapes = $state(false),
		details = $state(false);
	const sheet = $derived(scene.sheets.includes(pageKey) ? pageKey : scene.sheets[0]);
	const index = $derived(scene.sheets.indexOf(sheet));
	const pieces = $derived(scene.pieces.filter((p) => p.sheet === sheet));
	const active = $derived(
		!ed.selected && ed.section?.id === section.id
			? pieces.find((p) => p.key === selection)
			: undefined
	);
	let artboard: HTMLDivElement;
	let smallType = $state<number>();
	// Read the actual rendered font; a resize or face change can make the
	// same lettering quite different. Keep the warning in the existing slot.
	$effect(() => {
		smallType = undefined;
		if (zine || ed.arrangement !== 'default' || active?.kind !== 'type') return;
		const field = artboard.querySelector(`textarea[data-piece="${CSS.escape(active.key)}"]`);
		if (!field) return;
		const observer = new ResizeObserver(() => {
			const size = parseFloat(getComputedStyle(field).fontSize);
			smallType = size < 12 ? Math.floor(size) : undefined;
		});
		observer.observe(field);
		return () => observer.disconnect();
	});
	let detailsButton = $state<HTMLButtonElement | null>(null);
	let cropping = $state<string>();
	let cropButton = $state<HTMLButtonElement | null>(null);
	$effect(() => {
		if (active?.key !== cropping || active?.locked || details) cropping = undefined;
	});
	function finishCrop() {
		cropping = undefined;
		cropButton?.focus({ preventScroll: true });
	}
	let fileInput: HTMLInputElement,
		board: Board,
		strip = $state<HTMLDivElement>();
	type Target = { page: string; id: string; sheet: string };
	let target: Target | undefined;
	let picker = $state.raw<Target>();
	function current(destination?: Target) {
		return (
			!!destination &&
			destination.page === ed.open &&
			destination.id === section.id &&
			destination.sheet === sheet &&
			!!ed.find(section.id)
		);
	}
	function activate() {
		if (ed.currentId !== section.id || ed.selected) {
			ed.select(null);
			ed.currentId = section.id;
		}
	}
	function select(key?: string) {
		activate();
		shapes = false;
		if (key !== selection) details = false;
		selection = key;
	}
	function navigate(key?: string) {
		if (!key) return;
		select();
		pageKey = key;
		void tick().then(() =>
			strip
				?.querySelector('[aria-pressed=true]')
				?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
		);
	}
	function shift(by: number) {
		const sheets = [...scene.sheets];
		sheets.splice(index, 1);
		sheets.splice(index + by, 0, sheet);
		ed.setBlock(section, { sheets });
		navigate(sheet);
	}
	function layer(p: Piece, by: number) {
		const other = pieces[pieces.indexOf(p) + by];
		if (!other) return;
		const list = [...scene.pieces];
		list[scene.pieces.indexOf(p)] = other;
		list[scene.pieces.indexOf(other)] = p;
		ed.setBlock(section, { pieces: list });
	}
	function patch(p: Piece, delta: Partial<Piece>, typing?: string) {
		ed.setBlock(
			section,
			{ pieces: scene.pieces.map((item) => (item.key === p.key ? { ...item, ...delta } : item)) },
			typing
		);
	}
	function remove(p: Piece) {
		if (!p.locked && change(ed, section).drop(sheet, p.key)) select();
	}
	function duplicate(p: Piece) {
		const key = change(ed, section).duplicate(p);
		if (key) {
			select(key);
			void tick().then(() => board.focus(key));
		}
	}
	function add(type: Kind, file?: File, point?: { x: number; y: number }) {
		const key = change(ed, section).add(sheet, type, file, point);
		if (!key) return;
		select(key);
		void tick().then(() => board.focus(key));
	}
	// Sticker drawers and local files follow the same pending-image path.
	export function placeSticker(file: File, point?: { x: number; y: number }) {
		add('photo', file, point);
	}
	function placePin(value: Pin) {
		const ref = pin(value);
		if (!ref || !current(picker)) return;
		picker = undefined;
		const key = change(ed, section).add(sheet, 'photo', undefined, undefined, ref);
		if (key) select(key);
	}
	function choose() {
		target = { page: ed.open, id: section.id, sheet };
		fileInput.click();
	}
	function picked() {
		const file = fileInput.files?.[0];
		fileInput.value = '';
		if (file && current(target)) placeSticker(file);
		target = undefined;
	}
	function address(p: Piece, input: HTMLInputElement) {
		const value = input.value.trim();
		const href =
			safeHref(value) ||
			(!value
				? ''
				: /^[\w.-]+\.[a-z]+(\/|$)/i.test(value)
					? safeHref(`https://${value}`)
					: undefined);
		if (href === undefined) {
			ed.say('Check the link address.');
			input.value = p.href;
			return;
		}
		input.value = href;
		patch(p, { href });
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events (stop section delegation for nested actions) -->
<div
	class="studio"
	onclick={(e) => {
		e.stopPropagation();
		activate();
	}}
>
	<input
		hidden
		type="file"
		accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
		aria-label="Upload artwork"
		bind:this={fileInput}
		onchange={picked}
	/>
	<div class="tools create">
		<Button size="sm" variant="ghost" class="gap-1.5" onclick={choose}>
			<Icon img={ImagePlus} size={17} />Photo
		</Button>
		<Button
			size="sm"
			variant="ghost"
			class="gap-1.5"
			onclick={() => {
				picker = { page: ed.open, id: section.id, sheet };
			}}
		>
			<Icon img={Sticker} size={17} />Sticker
		</Button>
		<Button size="sm" variant="ghost" class="gap-1.5" onclick={() => add('type')}>
			<Icon img={Type} size={17} />Text
		</Button>
		<Button
			size="sm"
			variant="ghost"
			class="gap-1.5"
			aria-expanded={shapes}
			onclick={() => (shapes = !shapes)}
		>
			<Icon img={Shapes} size={17} />Shape
		</Button>
	</div>
	{#snippet layers()}
		{#if pieces.length}
			<label
				class="relative flex h-8 shrink-0 items-center justify-center gap-1 rounded-lg px-1.5 text-xs focus-within:ring-2"
				title="Select layer"
			>
				<Icon img={Layers} size={17} />{#if !active}Layers{/if}
				<select
					class="absolute inset-0 w-full cursor-pointer opacity-0"
					aria-label="Select layer"
					value={active?.key ?? ''}
					onchange={(e) => select(e.currentTarget.value)}
				>
					<option value="">Layers</option>
					{#each [...pieces].reverse() as p, i (p.key)}<option value={p.key}>
							{pieces.length - i} · {String(
								items[p.slot]?.item.cardData.text || items[p.slot]?.item.cardData.alt || p.kind
							).slice(0, 30)}{p.locked ? ' (locked)' : ''}
						</option>{/each}
				</select>
			</label>
		{/if}
	{/snippet}
	<div class="relative" bind:this={artboard}>
		{#if shapes}<div
				class="tools absolute top-1 left-1/2 z-20 w-max max-w-full -translate-x-1/2 rounded-xl bg-white p-1 text-zinc-900 shadow-md dark:bg-zinc-800 dark:text-white"
			>
				{#each forms as shape (shape)}
					<button
						class="grid size-9 place-items-center rounded-lg hover:bg-zinc-500/10"
						aria-label={`Add ${shape}`}
						onclick={() => add(shape)}
					>
						<span class="w-6"><Art piece={{ kind: shape, color: 'currentColor' } as Piece} /></span>
					</button>
				{/each}
			</div>{/if}
		<Board
			bind:this={board}
			{pieces}
			{items}
			ratio={stock.ratio}
			background={stock.background}
			selected={active}
			{select}
			{patch}
			{remove}
			{duplicate}
			placeFile={placeSticker}
			editText={(p, value) => change(ed, section).text(p, value)}
		>
			{#snippet crop(p, image)}
				{@const node = section.children?.[p.slot]}
				{#if cropping === p.key && node}<InlineCrop
						{ed}
						{node}
						layer={{ image, angle: p.angle, finish: finishCrop }}
					/>{/if}
			{/snippet}
		</Board>
	</div>
	<div class="tools layer-tools" data-layer-tools>
		{@render layers()}
		{#if active}
			{@const p = active}
			{@const data = items[p.slot]?.item.cardData}
			{#key p.key}
				{#if !p.locked}
					{#if p.kind === 'photo' && !p.sticker}
						<IconButton
							label={cropping === p.key ? 'Done' : 'Crop image'}
							class={cropping === p.key ? 'bg-accent-500! text-accent-950!' : ''}
							size="sm"
							bind:ref={cropButton}
							aria-pressed={cropping === p.key}
							onclick={() => {
								details = false;
								cropping = cropping === p.key ? undefined : p.key;
							}}
						>
							<Icon img={cropping === p.key ? Check : Crop} size={17} />
						</IconButton>
					{/if}
					{#if p.kind !== 'photo'}<input
							type="color"
							class="size-8 cursor-pointer"
							value={p.color}
							aria-label="Layer color"
							oninput={(e) => patch(p, { color: e.currentTarget.value }, `color:${p.key}`)}
						/>{/if}
					{#if p.kind === 'type'}<label
							class="face"
							title={smallType !== undefined
								? 'Small on phone. Enlarge the text layer.'
								: `Typeface: ${p.face}`}
						>
							{#if smallType !== undefined}<span
									class="text-accent-700 dark:text-accent-300 font-sans text-xs underline decoration-dotted"
								>
									{smallType}px
								</span><span class="sr-only" role="status">
									Small on phone. Enlarge the text layer.
								</span>{:else}<span aria-hidden="true">Aa</span>{/if}
							<select
								class="absolute inset-0 w-full cursor-pointer opacity-0"
								aria-label="Typeface"
								value={p.face}
								onchange={(e) => patch(p, { face: e.currentTarget.value as Piece['face'] })}
							>
								{#each faces as face (face)}<option>{face}</option>{/each}
							</select>
						</label>{/if}
					<IconButton
						label="Send backward"
						size="sm"
						disabled={pieces[0] === p}
						onclick={() => layer(p, -1)}
					>
						<Icon img={ArrowDown} size={17} />
					</IconButton>
					<IconButton
						label="Bring forward"
						size="sm"
						disabled={pieces.at(-1) === p}
						onclick={() => layer(p, 1)}
					>
						<Icon img={ArrowUp} size={17} />
					</IconButton>
					<IconButton
						label="Layer details"
						bind:ref={detailsButton}
						size="sm"
						aria-expanded={details}
						onclick={() => (details = !details)}
					>
						<Icon img={SlidersHorizontal} size={17} />
					</IconButton>
				{/if}
				<IconButton
					label={p.locked ? 'Unlock' : 'Lock'}
					size="sm"
					onclick={() => {
						details = false;
						patch(p, { locked: !p.locked });
					}}
				>
					<Icon img={p.locked ? LockOpen : Lock} size={17} />
				</IconButton>
				<IconButton label="Duplicate layer" size="sm" onclick={() => duplicate(p)}>
					<Icon img={Copy} size={17} />
				</IconButton>
				<IconButton label="Delete layer" size="sm" disabled={p.locked} onclick={() => remove(p)}>
					<Icon img={Trash2} size={17} />
				</IconButton>
				{#if !p.locked}
					<Inspector
						title="Layer details"
						bind:open={details}
						anchor={detailsButton}
						toggleAnchor
						side="top"
					>
						<div class="grid gap-2 text-sm">
							<div class="grid grid-cols-2 gap-2">
								<label>
									Width (%)<Input
										type="number"
										min="6"
										max="180"
										step="0.1"
										value={p.width / 10}
										onchange={(e) =>
											patch(p, { width: clamp(Number(e.currentTarget.value) * 10, 60, 1800) })}
									/>
								</label>
								<label>
									Angle (°)<Input
										type="number"
										min="-180"
										max="180"
										value={p.angle}
										onchange={(e) => patch(p, { angle: turn(Number(e.currentTarget.value)) })}
									/>
								</label>
							</div>
							{#if p.kind === 'photo' && !p.sticker}<label>
									Alt text<Input
										maxlength={1000}
										value={String(data?.alt ?? '')}
										oninput={(e) => change(ed, section).alt(p, e.currentTarget.value)}
									/>
								</label>{/if}
							<label>
								Link<Input
									value={p.href}
									maxlength={2000}
									placeholder="https://"
									onchange={(e) => address(p, e.currentTarget)}
								/>
							</label>
						</div>
					</Inspector>
				{/if}
			{/key}
		{/if}
	</div>
	{#if zine}
		<div class="strip" bind:this={strip}>
			{#each scene.sheets as id, i (id)}
				<button
					class="thumb"
					aria-label={i === 0 ? 'Cover' : `Page ${i + 1}`}
					aria-pressed={id === sheet}
					onclick={() => navigate(id)}
				>
					<span style:aspect-ratio={stock.ratio} style:background={stock.background}>
						<Sheet thumbnail pieces={scene.pieces.filter((p) => p.sheet === id)} {items} />
					</span>
					{i === 0 ? 'Cover' : i + 1}
				</button>
			{/each}
			<IconButton
				label="Add zine page"
				disabled={scene.sheets.length >= maxSheets}
				onclick={() => navigate(change(ed, section).insert(sheet, false))}
			>
				<Icon img={Plus} size={18} />
			</IconButton>
		</div>
		<div class="tools">
			<IconButton
				label="Move page earlier"
				size="sm"
				disabled={index === 0}
				onclick={() => shift(-1)}
			>
				<Icon img={ChevronLeft} size={17} />
			</IconButton>
			<IconButton
				label="Move page later"
				size="sm"
				disabled={index === scene.sheets.length - 1}
				onclick={() => shift(1)}
			>
				<Icon img={ChevronRight} size={17} />
			</IconButton>
			<IconButton
				label="Duplicate zine page"
				size="sm"
				disabled={scene.sheets.length >= maxSheets}
				onclick={() => navigate(change(ed, section).insert(sheet, true))}
			>
				<Icon img={Copy} size={17} />
			</IconButton>
			<IconButton
				label="Remove zine page"
				size="sm"
				disabled={scene.sheets.length === 1}
				onclick={() => {
					const next = scene.sheets[index - 1] ?? scene.sheets[1];
					if (change(ed, section).drop(sheet)) navigate(next);
				}}
			>
				<Icon img={Trash2} size={17} />
			</IconButton>
		</div>
	{/if}
</div>

{#if picker}
	{@const destination = picker}
	<Modal
		title="Add sticker"
		bind:open={
			() => !!picker,
			(v) => {
				if (!v) picker = undefined;
			}
		}
	>
		<Picker
			onfile={(file) => {
				if (picker !== destination || !current(destination)) return;
				picker = undefined;
				placeSticker(file);
			}}
			onupload={() => {
				if (!current(picker)) return;
				picker = undefined;
				choose();
			}}
			onselect={placePin}
		/>
	</Modal>
{/if}

<style>
	.studio {
		container-type: inline-size;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
		max-width: 100%;
		margin-inline: auto;
	}
	/* Keep only the controls above inactive page stickers, not the paper or empty gutters. */
	.studio > .tools,
	.strip {
		z-index: 17;
		pointer-events: none;
	}
	.studio > .tools > :global(*),
	.strip > :global(*) {
		pointer-events: auto;
	}
	.tools {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 2px;
	}
	.layer-tools {
		height: 40px;
		min-width: 0;
		flex-wrap: nowrap;
		justify-content: safe center;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.layer-tools > :global(*) {
		flex-shrink: 0;
	}
	/* Native selects can otherwise extend over the next layer tool. */
	.layer-tools label {
		overflow: hidden;
	}
	.layer-tools select {
		min-width: 0;
		max-width: 100%;
		padding: 0;
	}
	.face {
		position: relative;
		display: grid;
		place-items: center;
		width: 32px;
		height: 32px;
		font:
			bold 16px Georgia,
			serif;
		border-radius: 8px;
	}
	.face:focus-within,
	.face:hover {
		background: #8882;
	}
	@container (width < 380px) {
		.create :global(button) {
			flex-direction: column;
			gap: 2px;
			height: 46px;
			padding: 2px 6px;
			font-size: 12px;
		}
		.layer-tools :global(button),
		.layer-tools label,
		.layer-tools input {
			width: 29px;
			padding-inline: 2px;
		}
		.layer-tools label:only-child {
			width: auto;
		}
	}
	.strip {
		display: flex;
		justify-content: safe center;
		align-items: center;
		gap: 10px;
		padding: 5px;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.thumb {
		width: 54px;
		flex-shrink: 0;
		font:
			500 11px/1.5 system-ui,
			sans-serif;
		cursor: pointer;
	}
	.thumb > span {
		display: block;
		position: relative;
		overflow: hidden;
		border-radius: 3px;
		margin-bottom: 4px;
		box-shadow: 0 0 0 1px #8885;
	}
	.thumb[aria-pressed='true'] > span {
		outline: 2px solid #6366f1;
		outline-offset: 2px;
	}
</style>
