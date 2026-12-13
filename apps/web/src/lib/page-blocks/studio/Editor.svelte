<script lang="ts">
	import { tick } from 'svelte';
	import { Button, Icon, Input, Modal } from '@atmo-dev/kit';
	import { ImagePlus, Sticker, Type, ArrowDown, ArrowUp } from '@sketchyicons/svelte';
	import Picker from '../stickers/Picker.svelte';
	import { pin, type Pin } from '../stickers/records.ts';
	import type { EditorProps } from '../types.ts';
	import { safeHref } from '#lib/page/safe.ts';
	import { readScene, spread, paper, faces, clamp, turn, type Piece } from './scene.ts';
	import { change, storedPieces } from './changes.ts';
	import Board from './Board.svelte';
	import Strip from './Strip.svelte';
	import InlineCrop from '#lib/page-editor/canvas/InlineCrop.svelte';
	import Inspector from '#lib/page-editor/ui/Sheet.svelte';

	let { ed, section, options, leaves, kind }: EditorProps = $props();
	const zine = $derived(kind === 'zine');
	const stock = $derived(paper(options, zine));
	const items = $derived((section.children ?? []).map((node) => leaves.get(node.id)));
	const scene = $derived(readScene(options, zine));
	let pageKey = $state(''),
		selection = $state<string>();
	const sheet = $derived(scene.sheets.includes(pageKey) ? pageKey : scene.sheets[0]);
	const index = $derived(scene.sheets.indexOf(sheet));
	const pages = $derived(spread(scene.sheets, index));
	let width = $state(0);
	const facing = $derived(zine && scene.sheets.length > 2 && width >= 540);
	const pieces = $derived(scene.pieces.filter((p) => p.sheet === sheet));
	const active = $derived(
		!ed.selected && ed.section?.id === section.id
			? pieces.find((p) => p.key === selection)
			: undefined
	);
	let artboard: HTMLDivElement;
	let smallType = $state<number>();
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
	let details = $state(false),
		cropping = $state<string>();
	let detailsButton = $state<HTMLButtonElement | null>(null);
	$effect(() => {
		if (active?.key !== cropping || active?.locked || details) cropping = undefined;
		if (!active) details = false;
	});
	async function inspect(p: Piece) {
		select(p.sheet, p.key);
		await tick();
		detailsButton = artboard.querySelector('[data-action=details]');
		details = !details;
	}
	function finishCrop() {
		cropping = undefined;
		artboard.querySelector<HTMLButtonElement>('[data-action=crop]')?.focus({ preventScroll: true });
	}
	let fileInput: HTMLInputElement;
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
	function select(id: string, key?: string) {
		activate();
		if (key !== selection) details = false;
		pageKey = id;
		selection = key;
	}
	function reorder(from: number, to: number) {
		const sheets = [...scene.sheets];
		const [id] = sheets.splice(from, 1);
		sheets.splice(to, 0, id);
		if (from !== to) ed.setBlock(section, { sheets });
		select(id);
	}
	let confirming = $state(false);
	const first = $derived(scene.sheets.indexOf(pages[0]));
	const removeLabel = $derived(
		first === 0 || first === scene.sheets.length - 1
			? undefined
			: pages.length === 2
				? `Delete pages ${first + 1} and ${first + 2}`
				: `Delete page ${first + 1}`
	);
	function removePages() {
		confirming = false;
		if (!removeLabel) return;
		const next = scene.sheets[first - 1];
		if (change(ed, section).drop(pages[0], undefined, pages[1])) select(next);
	}
	function layer(p: Piece, by: number) {
		const other = pieces[pieces.indexOf(p) + by];
		if (!other) return;
		const list = [...scene.pieces];
		list[scene.pieces.indexOf(p)] = other;
		list[scene.pieces.indexOf(other)] = p;
		ed.setBlock(section, { pieces: storedPieces(section, list) });
	}
	function patch(p: Piece, delta: Partial<Piece>, typing?: string) {
		const updated = scene.pieces.map((item) => (item.key === p.key ? { ...item, ...delta } : item));
		ed.setBlock(section, { pieces: storedPieces(section, updated) }, typing);
	}
	function remove(p: Piece) {
		if (!p.locked && change(ed, section).drop(p.sheet, p.key)) select(p.sheet);
	}
	function add(
		type: 'photo' | 'type',
		file?: File,
		point?: { x: number; y: number },
		id = sheet,
		sticker?: Pin
	) {
		const key = change(ed, section).add(id, type, file, point, sticker);
		if (!key) return;
		select(id, key);
		void tick().then(() =>
			artboard
				?.querySelector<HTMLElement>(`[data-piece="${CSS.escape(key)}"]`)
				?.focus({ preventScroll: true })
		);
	}
	export function placeSticker(file: File, point?: { x: number; y: number }) {
		add('photo', file, point);
	}
	function placePin(value: Pin) {
		const ref = pin(value);
		if (!ref || !current(picker)) return;
		picker = undefined;
		add('photo', undefined, undefined, sheet, ref);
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
	bind:clientWidth={width}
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
	<div class="tools" data-layer-tools>
		{#if smallType !== undefined}
			<span
				role="status"
				class="absolute right-1 text-xs underline decoration-dotted"
				title="Small on phone. Enlarge the text layer."
			>
				{smallType}px<span class="sr-only">Small on phone. Enlarge the text layer.</span>
			</span>
		{/if}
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
	</div>
	<div
		class="artboard"
		data-sticker-anchor
		bind:this={artboard}
		style:--ratio={stock.ratio}
		class:facing
		class:pair={facing && pages.length === 2}
	>
		{#each facing ? pages : [sheet] as id (id)}
			<Board
				pieces={scene.pieces.filter((p) => p.sheet === id)}
				{items}
				ratio={stock.ratio}
				background={stock.background}
				selected={id === sheet ? active : undefined}
				current={id === sheet}
				select={(key) => select(id, key)}
				{patch}
				{remove}
				{inspect}
				cropping={!!cropping && id === sheet}
				toggleCrop={() => {
					if (cropping) finishCrop();
					else cropping = active?.key;
				}}
				placeFile={(file, point) => add('photo', file, point, id)}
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
		{/each}
	</div>
	{#if active && !active.locked}
		{@const p = active}
		{@const data = items[p.slot]?.item.cardData}
		{#key p.key}
			<Inspector
				title="Layer details"
				bind:open={details}
				anchor={detailsButton}
				toggleAnchor
				side="top"
			>
				<div class="grid gap-2 text-sm">
					{#if pieces.length > 1}
						<div class="flex flex-wrap gap-1">
							<Button
								size="sm"
								variant="ghost"
								disabled={pieces[0] === p}
								onclick={() => layer(p, -1)}
							>
								<Icon img={ArrowDown} size={16} />Send backward
							</Button>
							<Button
								size="sm"
								variant="ghost"
								disabled={pieces.at(-1) === p}
								onclick={() => layer(p, 1)}
							>
								<Icon img={ArrowUp} size={16} />Bring forward
							</Button>
						</div>
					{/if}
					{#if p.kind !== 'photo'}
						<div class="flex items-center gap-2">
							<input
								type="color"
								class="size-8 cursor-pointer"
								value={p.color}
								aria-label="Layer color"
								oninput={(e) => patch(p, { color: e.currentTarget.value }, `color:${p.key}`)}
							/>
							{#if p.kind === 'type'}
								<select
									aria-label="Typeface"
									value={p.face}
									onchange={(e) => patch(p, { face: e.currentTarget.value as Piece['face'] })}
								>
									{#each faces as face (face)}<option>{face}</option>{/each}
								</select>
							{/if}
						</div>
					{/if}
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
		{/key}
	{/if}
	{#if zine}
		<Strip
			{scene}
			{items}
			{stock}
			{sheet}
			navigate={select}
			{reorder}
			{removeLabel}
			add={() => {
				const id = change(ed, section).addSpread(pages.at(-1)!);
				if (id) select(id);
			}}
			remove={() => {
				if (Array.isArray(options.pieces) && options.pieces.some((p) => pages.includes(p?.sheet)))
					confirming = true;
				else removePages();
			}}
		/>
		<Modal bind:open={confirming} title={`${removeLabel}?`}>
			<p>All artwork on {pages.length === 2 ? 'both pages' : 'this page'} will be removed.</p>
			<div class="mt-4 flex justify-end gap-2">
				<Button variant="ghost" onclick={() => (confirming = false)}>Cancel</Button><Button
					onclick={removePages}
				>
					Delete
				</Button>
			</div>
		</Modal>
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
	.artboard {
		--page: max(280px, calc(62svh * var(--ratio)));
		display: flex;
		width: min(100%, var(--page));
		margin-inline: auto;
	}
	.artboard.facing {
		width: min(50%, var(--page));
	}
	.artboard.pair {
		width: min(100%, calc(2 * var(--page)));
	}
	.tools {
		position: relative;
		z-index: 17;
		pointer-events: none;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 2px;
	}
	.tools > :global(*) {
		pointer-events: auto;
	}
	@container (width < 380px) {
		.tools :global(button) {
			flex-direction: column;
			gap: 2px;
			height: 46px;
			padding: 2px 6px;
			font-size: 12px;
		}
	}
</style>
