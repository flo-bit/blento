<script lang="ts">
	import { Button, Checkbox, Icon, Input, Label, Select } from '@atmo-dev/kit';
	import { Copy, ChevronDown } from '@sketchyicons/svelte';
	import { tick } from 'svelte';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { sectionLook, type SectionLook } from '#lib/page/section-look.ts';
	import type { EditorState } from '../editor.svelte.ts';
	let {
		ed,
		node,
		fixed,
		expanded = false
	}: { ed: EditorState; node: PageNode; fixed: boolean; expanded?: boolean } = $props();
	const look = $derived(sectionLook(node));
	const other = $derived(ed.pages.filter((page) => page.rkey !== ed.open));
	function change(patch: SectionLook) {
		ed.setSectionLook(node, patch);
	}
	async function duplicate() {
		const id = ed.transferSection(node);
		await tick();
		if (id)
			document
				.querySelector(`[data-section="${CSS.escape(id)}"]`)
				?.scrollIntoView({ block: 'nearest' });
	}
</script>

{#if !fixed}
	<label class="grid gap-1.5 text-[.8125rem] font-medium">
		Section name
		<Input
			maxlength={80}
			placeholder={ed.sectionName(node)}
			value={look.name ?? ''}
			oninput={(e) => change({ name: e.currentTarget.value || undefined })}
		/>
	</label>
{/if}
<details
	open={expanded}
	class="group/details border-base-200 dark:border-base-700 border-y py-1 text-[.8125rem]"
>
	<summary class="flex min-h-9 cursor-pointer list-none items-center justify-between font-medium">
		Section style <Icon
			img={ChevronDown}
			size={15}
			class="opacity-60 group-open/details:rotate-180"
		/>
	</summary>
	<div class="grid gap-3 py-2">
		<label class="grid gap-1.5">
			Width
			<Select
				aria-label="Width"
				value={look.width ?? 'auto'}
				onchange={(e) =>
					change({
						width:
							e.currentTarget.value === 'auto'
								? undefined
								: (e.currentTarget.value as SectionLook['width'])
					})}
			>
				<option value="auto">Automatic</option><option value="narrow">Narrow</option><option
					value="normal"
				>
					Normal
				</option><option value="wide">Wide</option><option value="full">Full width</option>
			</Select>
		</label>
		<label class="grid gap-1.5">
			Spacing
			<Select
				aria-label="Spacing"
				value={look.space ?? ''}
				onchange={(e) =>
					change({ space: (e.currentTarget.value as SectionLook['space']) || undefined })}
			>
				<option value="flush">None</option><option value="compact">Compact</option><option value="">
					Regular
				</option><option value="airy">Generous</option>
			</Select>
		</label>
		<label class="grid gap-1.5">
			Background
			<Select
				aria-label="Background"
				value={look.surface ?? ''}
				onchange={(e) =>
					change({ surface: (e.currentTarget.value as SectionLook['surface']) || undefined })}
			>
				<option value="">None</option><option value="plain">Plain</option><option value="accent">
					Accent
				</option><option value="wash">Tint</option><option value="gradient">Gradient</option><option
					value="solid"
				>
					Custom color
				</option>
			</Select>
		</label>
		{#if look.surface === 'solid'}
			<label class="flex items-center justify-between">
				Color<input
					type="color"
					class="h-9 w-20 cursor-pointer"
					value={look.color ?? '#f6dfbc'}
					oninput={(e) => change({ color: e.currentTarget.value })}
				/>
			</label>
		{/if}
		{#if look.surface}
			<Label>
				<Checkbox
					checked={look.corners ? look.corners === 'round' : look.width !== 'full'}
					onchange={(e) => change({ corners: e.currentTarget.checked ? 'round' : 'square' })}
				/>Rounded corners
			</Label>
		{/if}
	</div>
</details>
{#if !fixed || look.hidden}
	<div class="grid gap-1.5">
		<Label>
			<Checkbox
				checked={!!look.hidden}
				onchange={(e) => change({ hidden: e.currentTarget.checked || undefined })}
			/>Hide on site
		</Label>
		{#if look.hidden}<p class="text-base-600 dark:text-base-400 text-xs">
				Hidden in Preview and on the site. The data is still public.
			</p>{/if}
	</div>
{/if}
{#if !fixed}
	<div class="grid gap-2">
		<Button size="sm" variant="secondary" onclick={duplicate}>
			<Icon img={Copy} size={15} />Duplicate section
		</Button>
		{#if other.length}
			<Select
				aria-label="Move section to page"
				value=""
				onchange={(e) => {
					const target = other.find((page) => page.rkey === e.currentTarget.value);
					if (target) ed.transferSection(node, target);
				}}
			>
				<option value="" disabled>Move to page…</option>
				{#each other as page (page.rkey)}<option value={page.rkey}>
						{ed.pageTitle(page)}
					</option>{/each}
			</Select>
		{/if}
	</div>
{/if}
