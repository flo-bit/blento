<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { Button, Icon, IconButton, Input, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { ArrowUp, ChevronDown, Link, Plus, Trash2 } from '@sketchyicons/svelte';
	import { toUri } from '@atmo-dev/kit/page';
	import { platformsData, platformSvg } from '../../page/platforms.ts';
	import { cellStyle } from '../../page/safe.ts';
	import { type SocialGroup, type SocialLink } from '../../page/social.ts';
	import { platformFor } from '../social.ts';
	let {
		initial,
		grid,
		onsave,
		oncancel
	}: {
		initial?: SocialGroup;
		grid: boolean;
		onsave: (group: SocialGroup) => string | undefined;
		oncancel: () => void;
	} = $props();
	// Aliases (e.g. twitter and x) share a glyph. Offer each icon once.
	const platforms = [
		'link',
		...new Map(Object.entries(platformsData).map(([key, icon]) => [icon.svg, key])).values()
	];
	const positions = [
		{ id: 'start', name: 'Left' },
		{ id: 'center', name: 'Center' },
		{ id: 'end', name: 'Right' }
	] as const;
	const levels = ['top', 'center', 'bottom'] as const;
	const fresh = (): SocialLink => ({ href: '', platform: '' });
	// Only infer the icon as the URL changes when there is no explicit override.
	let links = $state<SocialLink[]>(
		untrack(
			() =>
				initial?.links.map((link) =>
					link.platform === platformFor(link.href) ? { ...link, platform: '' } : link
				) ?? [fresh()]
		)
	);
	let align = $state<SocialGroup['align']>(untrack(() => initial?.align ?? 'center'));
	let vertical = $state<SocialGroup['verticalAlign']>(
		untrack(() => initial?.verticalAlign ?? 'center')
	);
	let picking = $state<number | null>(null);
	let error = $state('');
	let form = $state<HTMLFormElement>();
	function title(platform: string) {
		return platformsData[platform]?.title || 'Link';
	}
	function focus(index: number) {
		void tick().then(() => form?.querySelectorAll('input')[index]?.focus());
	}
	function move(index: number) {
		const [link] = links.splice(index, 1);
		links.splice(index - 1, 0, link);
		picking = null;
		focus(index - 1);
	}
	function submit(event: SubmitEvent) {
		event.preventDefault();
		const invalid = links.findIndex((link) => !toUri(link.href));
		if (invalid >= 0) {
			error = 'Enter a valid address for each icon.';
			focus(invalid);
			return;
		}
		error = onsave({ links: $state.snapshot(links), align, verticalAlign: vertical }) ?? '';
	}
</script>

{#snippet symbol(platform: string)}
	{#if platformSvg(platform)}<span
			class="grid size-5 place-items-center [&_svg]:size-full [&_svg]:fill-current"
		>
			{@html platformSvg(platform)}
		</span>{:else}<Icon img={Link} size={18} />{/if}
{/snippet}
<form bind:this={form} onsubmit={submit} class="grid min-w-0 gap-4">
	{#if initial}<h3 class="font-semibold max-md:hidden">Social icons</h3>{/if}
	<div
		class={[
			'bg-base-100 dark:bg-base-950 flex flex-wrap gap-2 rounded-xl p-3',
			grid ? 'min-h-24' : 'min-h-16 items-center',
			align === 'start' ? 'justify-start' : align === 'end' ? 'justify-end' : 'justify-center',
			vertical === 'top'
				? 'content-start'
				: vertical === 'bottom'
					? 'content-end'
					: 'content-center'
		]}
		aria-hidden="true"
	>
		{#each links as link, i (i)}
			{@const platform = link.platform || platformFor(link.href)}
			<span
				class="bg-base-700 grid size-10 place-items-center rounded-full text-white"
				style={cellStyle({
					'background-color': platformsData[platform]
						? `#${platformsData[platform].hex}`
						: undefined
				})}
			>
				{@render symbol(platform)}
			</span>
		{/each}
	</div>
	<div class="grid min-w-0 gap-2">
		{#each links as link, i (i)}
			{@const platform = link.platform || platformFor(link.href)}
			<div class="flex min-w-0 items-center gap-1">
				<button
					type="button"
					title="Change icon"
					aria-label="Change icon {i + 1}: {title(platform)}"
					aria-expanded={picking === i}
					class="hover:bg-base-100 dark:hover:bg-base-700 flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-xl px-1.5"
					onclick={() => (picking = picking === i ? null : i)}
				>
					{@render symbol(platform)}<Icon img={ChevronDown} size={12} />
				</button>
				<div class="min-w-0 flex-1">
					<Input
						aria-label="Link {i + 1}"
						data-autofocus={i === 0 ? true : undefined}
						inputmode="url"
						autocomplete="off"
						autocapitalize="off"
						placeholder={i === 0 ? 'github.com/you' : 'Paste a link'}
						value={link.href}
						oninput={(event) => {
							link.href = event.currentTarget.value;
							error = '';
						}}
					/>
				</div>
				{#if i > 0}<IconButton
						type="button"
						size="sm"
						label="Move icon {i + 1} up"
						onclick={() => move(i)}
					>
						<Icon img={ArrowUp} size={15} />
					</IconButton>{/if}
				{#if links.length > 1}<IconButton
						type="button"
						size="sm"
						label="Remove icon {i + 1}"
						onclick={() => {
							links.splice(i, 1);
							picking = null;
							error = '';
						}}
					>
						<Icon img={Trash2} size={15} />
					</IconButton>{/if}
			</div>
			{#if picking === i}
				<div
					class="bg-base-100 dark:bg-base-950 grid max-h-44 grid-cols-6 gap-1 overflow-y-auto overscroll-contain rounded-xl p-1"
					role="group"
					aria-label="Choose an icon"
				>
					{#each platforms as key (key)}
						<button
							type="button"
							title={title(key)}
							aria-label={title(key)}
							aria-pressed={key === platform ||
								(!!platformSvg(key) && platformSvg(key) === platformSvg(platform))}
							class="hover:bg-base-200 aria-pressed:bg-accent-500/20 dark:hover:bg-base-700 grid h-10 cursor-pointer place-items-center rounded-lg"
							onclick={() => {
								link.platform = key;
								picking = null;
								focus(i);
							}}
						>
							{@render symbol(key)}
						</button>
					{/each}
				</div>
			{/if}
		{/each}
		{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
		<Button
			type="button"
			size="sm"
			variant="ghost"
			class="w-fit"
			onclick={() => {
				links.push(fresh());
				picking = null;
				focus(links.length - 1);
			}}
		>
			<Icon img={Plus} size={15} />Add another link
		</Button>
	</div>
	<div class="flex items-center justify-between gap-2">
		<span class="text-sm font-medium">{grid ? 'Position' : 'Alignment'}</span>
		{#if grid}
			<ToggleGroup
				aria-label="Position"
				class="grid grid-cols-3 gap-1"
				bind:value={
					() => `${vertical}-${align}`,
					(value) => {
						for (const y of levels)
							for (const x of positions)
								if (`${y}-${x.id}` === value) {
									vertical = y;
									align = x.id;
								}
					}
				}
			>
				{#each levels as y (y)}{#each positions as x (x.id)}<ToggleGroupItem
							value="{y}-{x.id}"
							aria-label="{y} {x.name.toLowerCase()}"
							class="text-base-400 data-[state=on]:text-accent-500 grid h-6 w-9 place-items-center p-0"
						>
							<span class="size-1.5 rounded-full bg-current"></span>
						</ToggleGroupItem>{/each}{/each}
			</ToggleGroup>
		{:else}
			<ToggleGroup
				aria-label="Alignment"
				bind:value={
					() => align,
					(value) => {
						const x = positions.find((p) => p.id === value);
						if (x) align = x.id;
					}
				}
			>
				{#each positions as x (x.id)}<ToggleGroupItem value={x.id}>{x.name}</ToggleGroupItem>{/each}
			</ToggleGroup>
		{/if}
	</div>
	<div class="flex justify-end gap-2">
		<Button type="button" variant="ghost" onclick={oncancel}>Cancel</Button>
		<Button type="submit">{initial ? 'Save changes' : 'Add icons'}</Button>
	</div>
</form>
