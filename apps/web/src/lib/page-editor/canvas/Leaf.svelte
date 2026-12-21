<script lang="ts">
	// One element as the published site draws it (Blento's card components through the `Item`
	// bridge), with its text edited in place: a text element is the markdown field with the
	// format menu, a heading a single line.
	import type { PageNode } from '@atmo-dev/kit/page';
	import { Icon } from '@atmo-dev/kit';
	import { tick } from 'svelte';
	import { PenLine } from '@sketchyicons/svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import TextView from '#lib/page/cards/text/TextView.svelte';
	import Prose from '#lib/components/site/Prose.svelte';
	import SocialEditor from '../ui/SocialEditor.svelte';
	import LinkEditor from './LinkEditor.svelte';
	import { buttonLook } from '#lib/page/cards/button/looks.ts';
	import EditLine from './EditLine.svelte';
	import CardActions from './CardActions.svelte';
	import SetupExample from './SetupExample.svelte';
	import CardExample from '#lib/page/cards/CardExample.svelte';
	import { ATMOCHI } from '#lib/page/cards/atmochi/pet.ts';
	import './context-action.css';
	import FeedRow from './FeedRow.svelte';
	import { feedMessage } from '../bridge.ts';
	import { caretOffset } from './caret.ts';
	import { controlsFor } from './controls.ts';
	import { readSocial } from '../../page/social.ts';
	import { textSizeClasses as headingSizes } from '../../page/cards/section/styles.ts';
	import Row from '#lib/atmo/view/Row.svelte';
	import { sections, type CardSection } from '../../page/sections.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import {
		textAlignClasses,
		textSizeClasses,
		verticalAlignClasses
	} from '../../page/cards/text/styles.ts';
	import { cn } from '#lib/cn.ts';
	import MarkdownField from '../ui/MarkdownField.svelte';
	import type { EditorState } from '../editor.svelte.ts';

	let {
		ed,
		node,
		leaf: stored,
		section
	}: {
		ed: EditorState;
		node: PageNode;
		leaf: Leaf | null;
		section: CardSection;
	} = $props();

	// Feed the preview through the same renderer as the saved card. A drag
	// changes no document state until pointer-up.
	let size = $state<number>();
	let mapDraft = $state.raw<Record<string, unknown>>();
	export function previewSize(value?: number) {
		size = value;
	}
	const leaf = $derived.by(() => {
		if (!stored || ed.selected !== node.id) return stored;
		const { item } = stored;
		if (mapDraft) {
			const cardData = { ...item.cardData, ...mapDraft, look: mapDraft.look ?? item.cardData.look };
			return { ...stored, item: { ...item, cardData } };
		}
		if (size === undefined) return stored;
		return { ...stored, item: { ...item, cardData: { ...item.cardData, textSize: size } } };
	});
	let row = $derived(sections[section.kind].view === 'flow');
	const contextual = $derived(section.kind !== 'canvas');
	const feed = $derived(ed.cardFeed(node));
	let type = $derived(ed.typeOf(node));
	let kind = $derived(type?.type);
	let controls = $derived(controlsFor(type, !row));
	let data = $derived((leaf?.item.cardData ?? {}) as Record<string, unknown>);
	// Only Kit's blank contact is unconfigured. Don't mask malformed or partial imports.
	const setup = $derived(
		(controls.fluid && !String(data.text ?? '').trim()) ||
			(controls.kind === 'countdown' && !data.targetDate) ||
			(controls.kind === 'vcard' &&
				(!data.displayName || data.displayName === 'Contact') &&
				(!data.vcard ||
					/^BEGIN:VCARD\r?\nVERSION:[\d.]+\r?\nEND:VCARD\s*$/.test(String(data.vcard))))
	);
	let editing = $state(false);
	let headingInput = $state<HTMLInputElement>();
	let linkEditor = $state<LinkEditor>();
	let codeInput = $state<HTMLTextAreaElement>();
	$effect(() => {
		if (editing && codeInput) codeInput.focus({ preventScroll: true });
	});

	let caret: number | undefined;
	let hit = $state<{ left: number; top: number }>();
	function start(event: MouseEvent) {
		event.stopPropagation();
		caret = kind === 'section' ? caretOffset(event) : undefined;
		hit = event.detail ? { left: event.clientX, top: event.clientY } : undefined;
		ed.select(node.id);
		editing = true;
	}
	function leave(reason: 'escape' | 'blur' | 'enter') {
		editing = false;
		if (reason === 'blur') return;
		document.querySelector<HTMLElement>(`[data-node="${node.id}"]`)?.focus({ preventScroll: true });
	}
	$effect(() => {
		if (!editing || kind !== 'section' || !headingInput) return;
		headingInput.focus({ preventScroll: true });
		if (caret !== undefined) headingInput.setSelectionRange(caret, caret);
	});
	/** Edit a newly added card, or reopen its wording from the focused card body. */
	export function edit(event?: KeyboardEvent) {
		if (event) {
			if (
				(event.key !== 'Enter' && event.key !== 'F2') ||
				event.altKey ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				(kind !== 'text' && kind !== 'section')
			)
				return false;
			event.preventDefault();
			ed.select(node.id);
		}
		if (editing) return true;
		caret = undefined;
		hit = undefined;
		editing = true;
		return true;
	}
	const text = (value: string) => {
		const error = ed.editCard(node, { ...ed.settingsOf(node), text: value });
		if (error) ed.say(error);
	};
</script>

{#snippet field()}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class="w-full"
		onclick={(event) => event.stopPropagation()}
		onpointerdown={(event) => event.stopPropagation()}
	>
		{#if !row && data.look === 'code'}
			<textarea
				bind:this={codeInput}
				aria-label="Code"
				spellcheck="false"
				class="field-sizing-content w-full resize-none bg-transparent outline-none"
				value={String(data.text ?? '')}
				oninput={(event) => text(event.currentTarget.value)}
				onblur={() => leave('blur')}
				onkeydown={(event) => {
					if (event.key !== 'Escape' || event.isComposing) return;
					event.stopPropagation();
					leave('escape');
				}}></textarea>
		{:else}
			<MarkdownField
				value={String(data.text ?? '')}
				label="Text"
				placeholder="Write something"
				focus
				{hit}
				onchange={text}
				onexit={leave}
			/>
		{/if}
	</div>
{/snippet}

{#if !row && feed && feedMessage(leaf)}
	<FeedRow
		{feed}
		grid
		guest={!ed.publications}
		message={feedMessage(leaf)}
		edit={() => {
			ed.select(node.id);
			if (feed) ed.openFeed(feed, node);
		}}
	/>
{:else if kind === 'text' && editing}
	{#if row}
		<div class="min-h-14 w-full cursor-text rounded-xl px-2 py-3 break-words">
			<Prose
				size="md"
				class={[
					'prose-p:first:mt-0 prose-p:last:mb-0',
					textAlignClasses[data.textAlign as string],
					data.textSize ? textSizeClasses[data.textSize as number] : undefined
				]}
			>
				{@render field()}
			</Prose>
		</div>
	{:else}
		<TextView {node} data={{ settings: data }} live={undefined} editing {field} />
	{/if}
{:else if kind === 'text'}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		data-inline
		class={[
			'w-full cursor-text',
			contextual && 'inline-copy',
			row ? 'hover:bg-base-500/5 min-h-14 rounded-xl px-2 py-3 break-words' : 'h-full'
		]}
		onclick={start}
	>
		{#if !String(data.text ?? '').trim()}
			<div
				class={['flex h-full flex-col justify-center gap-2 overflow-hidden', !row && 'px-5 py-3']}
			>
				<span class="font-medium">{data.look === 'code' ? 'Write code' : 'Write something'}</span>
				<div class="h-7 shrink-0">
					<CardExample>
						<div class="grid gap-1.5 opacity-50">
							<div class="h-1 w-4/5 rounded bg-current"></div>
							<div class="h-1 w-full rounded bg-current"></div>
							<div class="h-1 w-1/2 rounded bg-current"></div>
						</div>
					</CardExample>
				</div>
			</div>
		{:else if row && leaf}
			<div class="pointer-events-none"><Row {leaf} {section} /></div>
		{:else if leaf}
			<TextView {node} data={{ settings: data }} live={undefined} editing />
		{/if}
	</div>
{:else if kind === 'section'}
	<div
		class={cn(
			'section-card inline-flex h-full w-full rounded-md px-4 font-semibold',
			row ? 'py-2' : '[container-type:size] py-1',
			textAlignClasses[data.textAlign as string],
			verticalAlignClasses[(data.verticalAlign as string) ?? 'center'],
			headingSizes[(data.textSize ?? 1) as number]
		)}
	>
		{#if editing}
			<input
				bind:this={headingInput}
				class="w-full min-w-0 border-0 bg-transparent p-0 outline-none focus:ring-0"
				style="font: inherit; letter-spacing: inherit; text-align: inherit;"
				aria-label="Heading"
				placeholder="Heading"
				value={String(data.text ?? '')}
				oninput={(event) => text(event.currentTarget.value)}
				onblur={() => (editing = false)}
				onclick={(event) => event.stopPropagation()}
				onpointerdown={(event) => event.stopPropagation()}
				onkeydown={(event) => {
					event.stopPropagation();
					if (!event.isComposing && (event.key === 'Enter' || event.key === 'Escape')) {
						event.preventDefault();
						leave(event.key === 'Enter' ? 'enter' : 'escape');
					}
				}}
			/>
		{:else}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
			<span
				data-inline
				class={[
					'cursor-text',
					contextual && 'inline-copy',
					row
						? 'line-clamp-1 w-full'
						: 'line-clamp-1 min-w-0 wrap-anywhere [@container(height>=2lh)]:line-clamp-2 [@container(height>=3lh)]:line-clamp-3',
					!data.text && 'opacity-80'
				]}
				onclick={start}
			>
				{data.text || 'Add heading'}
			</span>
		{/if}
	</div>
{:else if controls.link && (!data.look || row || (controls.kind === 'button' && buttonLook(data.look)) || (ed.selected === node.id && !ed.settingsOpen))}
	<LinkEditor
		bind:this={linkEditor}
		{ed}
		{node}
		{row}
		{contextual}
		look={data.look}
		button={controls.kind === 'button'}
	/>
{:else if leaf?.body.kind === 'social' || controls.social}
	<SocialEditor
		{contextual}
		{ed}
		{node}
		{row}
		group={leaf?.body.kind === 'social' ? leaf.body.group : readSocial(node)}
	/>
{:else if setup}
	<SetupExample kind={controls.kind} {row} />
{:else if leaf}
	{@const ownerApp = controls.kind === 'atmochiPet' || controls.kind === 'rpgActor'}
	<div
		class:ownerCard={ownerApp}
		inert={ownerApp || controls.kind === 'vcard' || leaf.body.kind === 'list'}
		class="pointer-events-none contents [&_iframe]:pointer-events-none"
	>
		{#if row}
			<Row {leaf} {section} editing>
				{#snippet caption(label)}
					<EditLine
						value={label}
						label="Label"
						class="pointer-events-auto relative z-10 max-w-full truncate text-left"
						onstart={() => ed.select(node.id)}
						onchange={(value) => ed.setLabel(node, value)}
					/>
				{/snippet}
			</Row>
		{:else}
			<Body {leaf} {section} editing />
		{/if}
	</div>
	{#if ownerApp}
		<!-- Only the view knows whether the account has a character. Keep the link
		     outside its inert content and out of the tab order until setup applies. -->
		<a
			class="ownerSetup card-action context-action setup-action absolute bottom-3 left-1/2 -translate-x-1/2"
			href={controls.kind === 'atmochiPet' ? ATMOCHI : 'https://rpg.actor'}
			target="_blank"
			rel="noopener noreferrer"
			onpointerdown={(event) => event.stopPropagation()}
			onclick={(event) => event.stopPropagation()}
		>
			{controls.kind === 'atmochiPet' ? 'Open Atmochi' : 'Open rpg.actor'}
		</a>
	{:else if contextual && controls.link && !ed.settingsOpen}
		<!-- A styled link switches to the inline editor on selection. Open its URL in the same gesture. -->
		<button
			type="button"
			aria-label="Edit link"
			class="card-action context-action compact on-hover absolute right-3 bottom-3"
			onclick={async (event) => {
				event.stopPropagation();
				ed.select(node.id);
				await tick();
				if (ed.selected === node.id) linkEditor?.editAddress();
			}}
		>
			<Icon img={PenLine} size={14} /><span class="action-label">Edit link</span>
		</button>
	{:else if feed && leaf.body.kind === 'list'}
		<button
			type="button"
			class={[
				'card-action absolute bottom-3 left-3',
				contextual && 'context-action',
				ed.selected !== node.id && 'on-hover'
			]}
			aria-label="Edit {ed.nameOf(node)}"
			title="Edit {ed.nameOf(node)}"
			onclick={(event) => {
				event.stopPropagation();
				ed.select(node.id);
				if (feed) ed.openFeed(feed, node);
			}}
		>
			<Icon img={PenLine} size={16} />{#if contextual}<span class="action-label">
					Edit {ed.nameOf(node)}
				</span>{/if}
		</button>
	{/if}
{:else}
	<div class="text-base-500 grid h-full place-items-center p-4 text-sm">
		{type?.meta.name ?? 'Made in another app'}
	</div>
{/if}
{#if !controls.text && !controls.link}<CardActions
		{ed}
		{node}
		{row}
		{contextual}
		{setup}
		bind:mapDraft
	/>{/if}

<style>
	.ownerCard :global([data-owner-setup]) {
		padding-bottom: 2.75rem;
	}
	.ownerCard:not(:has(:global([data-owner-setup]))) + .ownerSetup.card-action {
		display: none;
	}
</style>
