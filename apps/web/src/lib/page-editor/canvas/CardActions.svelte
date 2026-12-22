<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { untrack } from 'svelte';
	import { PenLine, Tag } from '@sketchyicons/svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { Item } from '#lib/types.ts';
	import { CardDefinitionsByType } from '#lib/cards/index.ts';
	import type { EditorState } from '../editor.svelte.ts';
	import CardFields from '../ui/CardFields.svelte';
	import Sheet from '../ui/Sheet.svelte';
	import EditLine from './EditLine.svelte';
	import InlineCrop from './InlineCrop.svelte';
	import { musicCard } from '../music-link.ts';
	import { controlsFor } from './controls.ts';

	let {
		ed,
		node,
		row,
		contextual = true,
		setup = false,
		mapDraft = $bindable()
	}: {
		ed: EditorState;
		node: PageNode;
		row: boolean;
		contextual?: boolean;
		setup?: boolean;
		mapDraft?: Record<string, unknown>;
	} = $props();
	let controls = $derived(controlsFor(ed.typeOf(node), !row));
	let selected = $derived(ed.selected === node.id);
	let identity = $derived(
		!row &&
			controls.kind === 'bigsocial' &&
			['signature', 'profile'].includes(String((node.style as { look?: string })?.look))
	);
	let anchor = $state<HTMLButtonElement>();
	let open = $state(false);
	let replacement = $state<Item>();
	const music = $derived(musicCard(controls.kind));
	const map = $derived(controls.kind === 'mapLocation');
	const location = $derived(map ? String(mapDraft?.name ?? ed.settingsOf(node).name ?? '') : '');
	const action = $derived.by(() => {
		if (controls.target) return controls.target;
		if (controls.kind === 'draw') return 'Edit drawing';
		if (['video', 'youtubeVideo'].includes(controls.kind)) return 'Change video';
		if (controls.kind === 'friends') return 'Edit friends';
		if (controls.kind === 'pinnedPost') return 'Change account';
		if (controls.kind === 'event' && ed.settingsOf(node).event) return 'Edit event';
		if (controls.kind === 'latestLivestream') return 'Edit look';
		if (controls.kind === 'webtile') return 'Edit WebTile';
		return music && contextual ? 'Change music' : 'Change source';
	});
	const hint = $derived(
		contextual &&
			(controls.kind === 'bigsocial'
				? 'Edit link'
				: action === 'Change source'
					? 'Edit source'
					: action)
	);
	// In List the timer caption sits inside a BaseCard stacking context. Keep
	// the invisible hit area underneath so the label still receives clicks.
	let timer = $derived(row && ['clock', 'countdown'].includes(controls.kind));
	const wholeCard = $derived(controls.target && !map);
	const centered = $derived(contextual && controls.kind !== 'bigsocial' && !setup);
	let editingNode: PageNode | undefined;
	let commitPin: (() => void) | undefined;
	function previewPin(value?: Record<string, unknown>, commit?: () => void) {
		// The sheet can remain mounted during its closing animation.
		if (untrack(() => open)) {
			mapDraft = value;
			commitPin = commit;
		}
	}
	$effect(() => {
		if (!open || !mapDraft) return;
		const accept = () => setOpen(false, true);
		ed.mapSnapshots.acceptPreview = accept;
		return () => {
			if (ed.mapSnapshots.acceptPreview === accept) ed.mapSnapshots.acceptPreview = undefined;
		};
	});
	function setOpen(next: boolean, immediate = false) {
		if (next) editingNode = node;
		else if (open && mapDraft && editingNode === ed.find(node.id)?.node) {
			// Click-away uses the same bounded capture as Done. If selection is
			// leaving, commit the pin synchronously before the picker unmounts.
			if (!immediate && commitPin && selected && !ed.settingsOpen && !ed.preview) {
				commitPin();
				return;
			}
			ed.mapSnapshots.flush();
			if (!open) return;
			const message = ed.editCard(node, { ...ed.settingsOf(node), ...mapDraft });
			if (message) ed.say(message);
		}
		if (!next) {
			mapDraft = undefined;
			commitPin = undefined;
		}
		open = next;
	}
	$effect(() => {
		// Setup actions open the shared settings sheet instead of a local one.
		if (!selected || ed.settingsOpen !== controls.setup) untrack(() => setOpen(false));
	});
	function activate(event: MouseEvent) {
		event.stopPropagation();
		ed.select(node.id);
		if (controls.setup) {
			open = centered;
			ed.settingsOpen = true;
		} else if (controls.replace) {
			const definition = CardDefinitionsByType[controls.kind];
			const item: Item = {
				id: node.id,
				x: 0,
				y: 0,
				w: 2,
				h: 2,
				mobileX: 0,
				mobileY: 0,
				mobileW: 4,
				mobileH: 4,
				cardType: controls.kind,
				cardData:
					controls.kind === 'draw' ? structuredClone(ed.typeOf(node)?.create?.blank?.() ?? {}) : {}
			};
			definition.createNew?.(item);
			if (controls.kind === 'guestbook') item.cardData.href = ed.settingsOf(node).href;
			replacement = item;
		} else setOpen(!open);
	}
</script>

{#if controls.fluid}
	<EditLine
		value={setup ? '' : String(ed.settingsOf(node).text ?? '')}
		label="Text"
		onstart={() => ed.select(node.id)}
		class="absolute inset-0 size-full text-center text-transparent focus:bg-black focus:text-3xl focus:font-bold focus:text-white"
		emptyClass="card-action context-action setup-action absolute bottom-3 left-1/2 -translate-x-1/2"
		onchange={(text) => {
			const message = ed.editCard(node, { ...ed.settingsOf(node), text });
			if (message) ed.say(message);
		}}
	>
		{#snippet empty()}<Icon img={PenLine} size={16} />Add text{/snippet}
	</EditLine>
{:else if controls.image}
	<InlineCrop {ed} {node} />
{:else if controls.target || controls.source || controls.replace || controls.setup}
	<button
		type="button"
		bind:this={anchor}
		data-draggable={wholeCard || centered ? '' : undefined}
		data-settings-button={controls.setup && open ? 'center' : undefined}
		aria-label={action}
		title={action}
		aria-expanded={controls.replace
			? undefined
			: controls.setup
				? selected && ed.settingsOpen
				: open}
		class={wholeCard
			? ['absolute inset-0 cursor-pointer rounded-[inherit]', timer && !setup && '-z-1']
			: centered
				? 'edit-pill center-action on-hover'
				: [
						'card-action absolute bottom-3',
						hint && 'context-action',
						row && 'compact',
						identity ? 'right-3' : 'left-3',
						!selected && 'on-hover'
					]}
		onclick={activate}
	>
		{#if wholeCard}
			{#if centered}
				<span class="edit-pill center-action on-hover">
					<Icon img={PenLine} size={18} /><span>{action}</span>
				</span>
			{:else if setup}
				<span
					class={[
						'card-action context-action setup-action absolute',
						row ? 'top-1/2 right-3 -translate-y-1/2' : 'bottom-3 left-1/2 -translate-x-1/2'
					]}
				>
					<Icon img={PenLine} size={16} /><span class="action-label">{action}</span>
				</span>
			{/if}
		{:else if centered}
			<Icon img={PenLine} size={18} /><span>{hint}</span>
		{:else}
			<Icon img={PenLine} size={16} />
			{#if hint}<span class="action-label">{hint}</span>{/if}
		{/if}
	</button>
	{#if replacement && controls.replace}
		{@const Modal = controls.replace}
		<Modal
			bind:item={replacement}
			oncancel={() => (replacement = undefined)}
			oncreate={() => {
				const message = ed.editCard(node, $state.snapshot(replacement!.cardData));
				if (message) ed.say(message);
				replacement = undefined;
			}}
		/>
	{:else if selected && !controls.replace && !controls.setup}
		<Sheet
			title={action}
			{anchor}
			toggleAnchor
			bind:open={() => open, setOpen}
			side={centered || wholeCard ? 'center' : controls.target && !row ? 'right' : 'bottom'}
		>
			<div class="grid gap-3">
				{#key ed.historyRevision}<CardFields
						{ed}
						{node}
						primary
						onpreview={controls.kind === 'mapLocation' ? previewPin : undefined}
						onclose={() => setOpen(false)}
					/>{/key}
			</div>
		</Sheet>
	{/if}
{/if}

{#if controls.label && !(timer && node.label && !setup)}
	{@const title = ed.typeOf(node)?.caption === 'title'}
	<EditLine
		label="Label"
		value={title ? String(ed.settingsOf(node).label ?? '') : (node.label ?? '')}
		class={timer
			? 'card-label absolute -top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-xl px-2! py-1! text-left text-sm font-semibold backdrop-blur-md'
			: 'card-label absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-xl px-2! py-1! text-left text-base font-semibold backdrop-blur-md'}
		emptyClass={location
			? 'absolute top-3 left-3 z-10 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-black shadow-sm'
			: 'card-action absolute z-10 ' +
				(timer
					? 'left-1/2 -top-3 -translate-x-1/2'
					: identity
						? 'right-3 top-1/2 -translate-y-1/2'
						: 'left-3 top-3') +
				(selected ? '' : ' on-hover')}
		onstart={() => ed.select(node.id)}
		onchange={(label) => {
			if (!title) return ed.setLabel(node, label);
			const error = ed.editCard(node, { ...ed.settingsOf(node), label });
			if (error) ed.say(error);
		}}
	>
		{#snippet empty()}{#if location}{location}{:else}<Icon img={Tag} size={15} />{/if}{/snippet}
	</EditLine>
{:else if !controls.label && !row && node.label}
	<div
		class="card-label absolute top-2 left-2 max-w-[calc(100%-1rem)] rounded-xl px-2 py-1 font-semibold"
	>
		{node.label}
	</div>
{/if}
