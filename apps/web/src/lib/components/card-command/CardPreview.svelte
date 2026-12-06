<script lang="ts">
	import { siBluesky, siGithub, siInstagram } from 'simple-icons';
	import type { Preview } from './catalog';

	// A small drawing of a card type, in the page's own colours. Decorative: the tile next to it
	// carries the name.
	let { preview, icon }: { preview: Preview; icon?: string } = $props();

	const bar = 'bg-base-300 dark:bg-base-700 rounded-full';
	const strong = 'bg-base-400 dark:bg-base-500 rounded-full';
	const block = 'bg-base-300 dark:bg-base-700';

	const brand = $derived(preview.color ? `background-color: ${preview.color}` : undefined);

	const contributions = [1, 0, 2, 3, 0, 1, 2, 0, 3, 1, 0, 2, 1, 3, 2, 0, 1, 0, 3, 2, 1, 2, 0, 1];
	const contributionShades = [
		'bg-base-300 dark:bg-base-700',
		'bg-accent-500/35',
		'bg-accent-500/65',
		'bg-accent-500'
	];
	// 6 columns by 5 rows; 0 is empty.
	const tetris = [
		[0, 0, 1, 0, 0, 0],
		[0, 0, 1, 1, 0, 0],
		[0, 0, 0, 1, 0, 0],
		[2, 0, 0, 0, 3, 3],
		[2, 2, 2, 3, 3, 0]
	];
	const tetrisShades = ['', 'bg-accent-500', 'bg-base-400 dark:bg-base-500', 'bg-accent-500/50'];
</script>

<div
	aria-hidden="true"
	class="bg-base-200/70 dark:bg-base-950/60 text-base-500 dark:text-base-400 relative flex aspect-4/3 w-full items-center justify-center overflow-hidden rounded-[14px] select-none"
>
	{#if preview.kind === 'link'}
		<div class="flex w-full flex-col gap-2 px-[14%]">
			<div class="bg-accent-500 size-5 rounded-md"></div>
			<div class="{strong} h-1.5 w-4/5"></div>
			<div class="{bar} h-1.5 w-1/2"></div>
		</div>
	{:else if preview.kind === 'image'}
		<svg
			viewBox="0 0 80 60"
			class="absolute inset-0 size-full"
			preserveAspectRatio="xMidYMid slice"
		>
			<rect width="80" height="60" class="fill-accent-500/25" />
			<circle cx="58" cy="18" r="7" class="fill-accent-500/60" />
			<path d="M0 60 22 30l16 18 12-12 30 24Z" class="fill-accent-500/60" />
			<path d="M0 60 16 44l14 16Z" class="fill-accent-500" />
		</svg>
	{:else if preview.kind === 'text'}
		<div class="flex w-full flex-col gap-1.5 px-[14%]">
			<div class="{strong} h-1.5 w-3/5"></div>
			<div class="{bar} h-1.5 w-full"></div>
			<div class="{bar} h-1.5 w-11/12"></div>
			<div class="{bar} h-1.5 w-2/3"></div>
		</div>
	{:else if preview.kind === 'heading'}
		<div class="flex w-full flex-col gap-2.5 px-[14%]">
			<div class="text-base-900 dark:text-base-100 text-lg leading-none font-bold">Heading</div>
			<div class="bg-base-300 dark:bg-base-700 h-px w-full"></div>
		</div>
	{:else if preview.kind === 'social'}
		<div class="flex items-center gap-1.5">
			<div
				class="grid size-7 place-items-center rounded-[10px] bg-[#0a7aff] sm:size-9 sm:rounded-xl"
			>
				<svg viewBox="0 0 24 24" class="size-4 fill-white sm:size-5">
					<path d={siBluesky.path} />
				</svg>
			</div>
			<div
				class="bg-base-900 dark:bg-base-100 grid size-7 place-items-center rounded-[10px] sm:size-9 sm:rounded-xl"
			>
				<svg viewBox="0 0 24 24" class="fill-base-50 dark:fill-base-900 size-4 sm:size-5">
					<path d={siGithub.path} />
				</svg>
			</div>
			<div
				class="bg-accent-500 grid size-7 place-items-center rounded-[10px] sm:size-9 sm:rounded-xl"
			>
				<svg viewBox="0 0 24 24" class="size-4 fill-white sm:size-5">
					<path d={siInstagram.path} />
				</svg>
			</div>
		</div>
	{:else if preview.kind === 'button'}
		<div class="bg-accent-500 rounded-full px-4 py-1.5 text-xs font-semibold text-white">
			Button
		</div>
	{:else if preview.kind === 'map'}
		<svg
			viewBox="0 0 80 60"
			class="absolute inset-0 size-full"
			preserveAspectRatio="xMidYMid slice"
		>
			<g fill="none" class="stroke-base-300 dark:stroke-base-700" stroke-width="3">
				<path d="M-5 20 30 12 52 30 85 22M20-5 30 12 24 40 34 65M52 30 60 65M-5 46 24 40 52 30" />
			</g>
			<path
				d="M40 14a9 9 0 0 0-9 9c0 6.500 9 15 9 15s9-8.500 9-15a9 9 0 0 0-9-9Z"
				class="fill-accent-500"
			/>
			<circle cx="40" cy="23" r="3" class="fill-base-50 dark:fill-base-950" />
		</svg>
	{:else if preview.kind === 'post'}
		<div class="flex w-full flex-col gap-1.5 px-[14%]">
			<div class="flex items-center gap-1.5">
				<div class="bg-accent-500 size-5 shrink-0 rounded-full"></div>
				<div class="{strong} h-1.5 w-2/5"></div>
			</div>
			<div class="{bar} h-1.5 w-full"></div>
			<div class="{bar} h-1.5 w-3/4"></div>
		</div>
	{:else if preview.kind === 'feed'}
		<div class="flex w-full flex-col gap-2 px-[14%]">
			{#each [0, 1, 2] as i (i)}
				<div class="flex items-start gap-1.5">
					<div
						class={[
							'size-4 shrink-0 rounded-full',
							i === 0 ? 'bg-accent-500' : 'bg-base-400 dark:bg-base-500'
						]}
					></div>
					<div class="flex flex-1 flex-col gap-1 pt-0.5">
						<div class="{bar} h-1 w-full"></div>
						<div class="{bar} h-1 w-2/3"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if preview.kind === 'rows'}
		<div class="flex w-full flex-col gap-1.5 px-[14%]">
			{#each [0, 1, 2] as i (i)}
				<div class="flex items-center gap-1.5">
					<div
						class={[
							'size-4 shrink-0',
							preview.round ? 'rounded-full' : 'rounded-[4px]',
							i === 0 && !preview.color ? 'bg-accent-500' : block
						]}
						style={i === 0 ? brand : undefined}
					></div>
					<div class="flex flex-1 flex-col gap-1">
						<div class="{strong} h-1 w-4/5"></div>
						<div class="{bar} h-1 w-1/2"></div>
					</div>
				</div>
			{/each}
		</div>
	{:else if preview.kind === 'tiles'}
		<div class="grid w-full grid-cols-3 gap-1.5 px-[14%]">
			{#each [0, 1, 2, 3, 4, 5] as i (i)}
				<div
					class={[
						'aspect-square rounded-[5px]',
						i === 0 && !preview.color ? 'bg-accent-500' : i % 2 ? block : 'bg-accent-500/40'
					]}
					style={i === 0 ? brand : undefined}
				></div>
			{/each}
		</div>
	{:else if preview.kind === 'player'}
		<div class="flex w-full flex-col gap-2 px-[14%]">
			<div class="flex items-center gap-2">
				<div class="bg-accent-500 size-7 shrink-0 rounded-md" style={brand}></div>
				<div class="flex flex-1 flex-col gap-1">
					<div class="{strong} h-1.5 w-4/5"></div>
					<div class="{bar} h-1 w-1/2"></div>
				</div>
			</div>
			<div class="{bar} h-1 w-full overflow-hidden">
				<div class="bg-accent-500 h-full w-2/5 rounded-full" style={brand}></div>
			</div>
		</div>
	{:else if preview.kind === 'video'}
		<div class="bg-base-900 dark:bg-base-800 absolute inset-0"></div>
		<div class="bg-accent-500 relative grid h-7 w-10 place-items-center rounded-lg" style={brand}>
			<svg viewBox="0 0 24 24" class="size-3.5 fill-white"><path d="M8 5v14l11-7z" /></svg>
		</div>
		{#if preview.text}
			<div
				class="absolute top-2 left-2 rounded bg-red-600 px-1 text-[9px] leading-4 font-bold text-white"
			>
				{preview.text}
			</div>
		{/if}
	{:else if preview.kind === 'digits'}
		<div class="text-base-900 dark:text-base-100 font-mono text-lg font-semibold tabular-nums">
			{preview.text}
		</div>
	{:else if preview.kind === 'emoji'}
		<div class="text-4xl leading-none">{preview.text}</div>
	{:else if preview.kind === 'dino'}
		<svg viewBox="0 0 80 60" class="size-full" shape-rendering="crispEdges">
			<path d="M8 46h64" class="stroke-base-400 dark:stroke-base-500" stroke-width="1.5" />
			<path
				d="M22 24h10v8h-6v2h4v2h-6v4h2v6h-2v-4h-2v4h-2v-6h-2v-4h-2v-6h2v2h2v-4h4Z"
				class="fill-base-700 dark:fill-base-300"
			/>
			<path d="M54 34h3v12h-3ZM50 38h3v2h-3ZM58 36h3v2h-3Z" class="fill-accent-500" />
		</svg>
	{:else if preview.kind === 'tetris'}
		<div class="grid grid-cols-6 gap-0.5">
			{#each tetris as row, y (y)}
				{#each row as cell, x (x)}
					<div class={['size-2.5 rounded-[2px]', tetrisShades[cell]]}></div>
				{/each}
			{/each}
		</div>
	{:else if preview.kind === 'contributions'}
		<div class="flex w-full flex-col gap-2 px-[14%]">
			<div class="flex items-center gap-1.5">
				<div class="{strong} size-4 shrink-0"></div>
				<div class="{bar} h-1.5 w-2/5"></div>
			</div>
			<div class="grid grid-cols-8 gap-0.5">
				{#each contributions as level, i (i)}
					<div class={['aspect-square rounded-[2px]', contributionShades[level]]}></div>
				{/each}
			</div>
		</div>
	{:else if preview.kind === 'avatars'}
		<div class="flex -space-x-2">
			{#each ['bg-accent-500', 'bg-base-400 dark:bg-base-500', 'bg-accent-500/50', 'bg-base-300 dark:bg-base-700'] as shade (shade)}
				<div
					class={['border-base-100 dark:border-base-900 size-8 rounded-full border-2', shade]}
				></div>
			{/each}
		</div>
	{:else if preview.kind === 'fluid'}
		<div
			class="from-accent-500 bg-linear-to-r via-fuchsia-500 to-amber-400 bg-clip-text text-2xl font-black tracking-tight text-transparent"
		>
			Fluid
		</div>
	{:else if preview.kind === 'drawing'}
		<svg viewBox="0 0 80 60" class="size-full" fill="none" stroke-linecap="round">
			<path
				d="M12 40c6-18 12-22 16-10s8 14 14-2 10-16 14-4 6 12 12 4"
				class="stroke-accent-500"
				stroke-width="3"
			/>
		</svg>
	{:else if preview.kind === 'bubbles'}
		<div class="flex w-full flex-col gap-1.5 px-[14%]">
			<div class="{block} h-4 w-3/5 rounded-lg rounded-bl-xs"></div>
			<div class="bg-accent-500 h-4 w-1/2 self-end rounded-lg rounded-br-xs" style={brand}></div>
			<div class="{block} h-4 w-2/5 rounded-lg rounded-bl-xs"></div>
		</div>
	{:else if preview.kind === 'event'}
		<div class="flex w-full items-center gap-2 px-[14%]">
			<div
				class="border-base-300 dark:border-base-700 w-9 shrink-0 overflow-hidden rounded-lg border text-center"
			>
				<div class="bg-accent-500 h-2"></div>
				<div class="text-base-900 dark:text-base-100 py-0.5 text-sm leading-tight font-bold">
					24
				</div>
			</div>
			<div class="flex flex-1 flex-col gap-1.5">
				<div class="{strong} h-1.5 w-4/5"></div>
				<div class="{bar} h-1.5 w-1/2"></div>
			</div>
		</div>
	{:else if preview.kind === 'gif'}
		<div class="bg-accent-500/25 absolute inset-0"></div>
		<div
			class="bg-base-900/80 relative rounded-md px-2 py-0.5 text-xs font-bold tracking-wide text-white"
		>
			GIF
		</div>
	{:else if preview.kind === 'secret'}
		<div class="bg-accent-500/30 absolute inset-0"></div>
		<div class="bg-accent-500/40 absolute -top-2 -left-2 size-14 rounded-full blur-md"></div>
		<svg
			viewBox="0 0 24 24"
			class="text-base-900 dark:text-base-100 relative size-6"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
		>
			<rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" />
		</svg>
	{:else if preview.kind === 'form'}
		<div class="flex w-full flex-col gap-1.5 px-[14%]">
			<div class="border-base-300 dark:border-base-700 h-5 w-full rounded-md border"></div>
			<div class="bg-accent-500 h-5 w-1/2 rounded-md"></div>
		</div>
	{:else if preview.kind === 'contact'}
		<div class="flex w-full items-center gap-2 px-[14%]">
			<div class="bg-accent-500 size-9 shrink-0 rounded-full"></div>
			<div class="flex flex-1 flex-col gap-1.5">
				<div class="{strong} h-1.5 w-4/5"></div>
				<div class="{bar} h-1 w-3/5"></div>
				<div class="{bar} h-1 w-2/3"></div>
			</div>
		</div>
	{:else if preview.kind === 'pills'}
		<div class="flex w-full flex-wrap gap-1 px-[14%]">
			{#each ['w-10', 'w-7', 'w-8', 'w-12', 'w-6'] as width, i (i)}
				<div class={['h-3.5 rounded-full', width, i === 0 ? 'bg-accent-500' : block]}></div>
			{/each}
		</div>
	{:else if preview.kind === 'profile'}
		<div class="flex flex-col items-center gap-1.5">
			<div class="bg-accent-500 size-9 rounded-full" style={brand}></div>
			<div class="{strong} h-1.5 w-12"></div>
			<div class="{bar} h-1 w-8"></div>
		</div>
	{:else if icon}
		<div class="[&_svg]:size-7">
			{@html icon}
		</div>
	{/if}
</div>
