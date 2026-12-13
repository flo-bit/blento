<script lang="ts">
	import { Button, Select } from '@atmo-dev/kit';
	import Badge from './Badge.svelte';
	import {
		borders,
		fonts,
		patterns,
		presets,
		design,
		stamps,
		embed,
		type Design
	} from './model.ts';
	let { d = $bindable(), label, href }: { d: Design; label: string; href?: string } = $props();
	let stage: HTMLDivElement;
	let message = $state('');
	let markup = $state('');
	let drawing = $state('');
	let cursor = $state(0);
	const colors = ['ink', 'paper', 'second'] as const;
	function paint(i: number, bit: string) {
		d.art = d.art.slice(0, i) + bit + d.art.slice(i + 1);
	}
	function key(event: KeyboardEvent, i: number) {
		const delta = (
			{ ArrowUp: -9, ArrowDown: 9, ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>
		)[event.key];
		if (!delta) return;
		event.preventDefault();
		cursor = Math.min(80, Math.max(0, i + delta));
		(event.currentTarget as HTMLElement).parentElement?.querySelectorAll('button')[cursor]?.focus();
	}
	async function exportBadge(copy: boolean) {
		message = '';
		markup = '';
		const svg = stage.querySelector('svg');
		if (!svg || !label.trim()) return;
		const url = URL.createObjectURL(
			new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
		);
		try {
			const image = new Image();
			image.src = url;
			await image.decode();
			const canvas = document.createElement('canvas');
			canvas.width = 88;
			canvas.height = 31;
			const ctx = canvas.getContext('2d');
			if (!ctx) throw new Error();
			ctx.drawImage(image, 0, 0);
			const png = canvas.toDataURL('image/png');
			if (copy && href) {
				const html = embed(href, label, png);
				if (!html) throw new Error();
				try {
					await navigator.clipboard.writeText(html);
					message = 'HTML copied. The image is included.';
				} catch {
					markup = html;
				}
			} else {
				const link = document.createElement('a');
				link.href = png;
				link.download = 'button-88x31.png';
				link.click();
			}
		} catch {
			message = 'Could not export this button.';
		} finally {
			URL.revokeObjectURL(url);
		}
	}
</script>

<div class="grid gap-3">
	<div class="proof flex flex-wrap items-center justify-center gap-5 rounded-xl py-5">
		<div bind:this={stage} class="zoom"><Badge {d} label={label || '88 × 31'} /></div>
		<Badge {d} label={label || '88 × 31'} />
	</div>
	<div class="swatches">
		{#each presets as p (p.name)}<button
				type="button"
				title={p.name}
				aria-label="Use {p.name} style"
				class="cursor-pointer rounded-sm outline-offset-2 hover:outline"
				onclick={() => (d = design(p))}
			>
				<Badge d={design(p)} label={p.name} />
			</button>{/each}
	</div>
	<div class="tools">
		<div class="grid content-start gap-2">
			<div class="flex flex-wrap gap-3">
				{#each colors as c (c)}
					{#if c !== 'second' || d.pattern !== 'Solid'}<label
							class="flex cursor-pointer items-center gap-1 text-xs"
						>
							<input type="color" bind:value={d[c]} class="size-7 cursor-pointer" />{c === 'ink'
								? 'Ink'
								: c === 'paper'
									? 'Paper'
									: 'Pattern'}
						</label>{/if}
				{/each}
			</div>
			<div class="grid grid-cols-2 gap-2">
				<Select aria-label="Background" bind:value={d.pattern}>
					{#each patterns as p (p)}<option>{p}</option>{/each}
				</Select>
				<Select aria-label="Border" bind:value={d.border}>
					{#each borders as b (b)}<option>{b}</option>{/each}
				</Select>
				<Select aria-label="Typeface" bind:value={d.font}>
					{#each fonts as f (f)}<option>{f}</option>{/each}
				</Select>
				<label class="flex min-w-0 items-center gap-2 text-xs">
					Aa<input
						class="min-w-0 flex-1"
						type="range"
						min="7"
						max="19"
						aria-label="Type size"
						bind:value={d.size}
					/>
				</label>
			</div>
		</div>
		<div class="flex flex-wrap items-center justify-center gap-2">
			<div
				class="pixels"
				role="group"
				aria-label="Draw your stamp"
				style:background={d.paper}
				style:color={d.ink}
				onpointerdown={(e) => {
					const i = Number((e.target as HTMLElement).dataset.i);
					if (!Number.isInteger(i)) return;
					drawing = d.art[i] === '0' ? '1' : '0';
					paint(i, drawing);
					e.currentTarget.setPointerCapture(e.pointerId);
				}}
				onpointermove={(e) => {
					if (!drawing || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
					const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
					if (el?.dataset.i && e.currentTarget.contains(el)) paint(Number(el.dataset.i), drawing);
				}}
				onlostpointercapture={() => (drawing = '')}
			>
				{#each d.art.split('') as bit, i (i)}<button
						type="button"
						data-i={i}
						tabindex={i === cursor ? 0 : -1}
						aria-label="Pixel {(i % 9) + 1}, {Math.floor(i / 9) + 1}"
						aria-pressed={bit === '1'}
						onfocus={() => (cursor = i)}
						onkeydown={(e) => key(e, i)}
						onclick={(e) => {
							if (!e.detail) paint(i, bit === '0' ? '1' : '0');
						}}
					></button>{/each}
			</div>
			<div class="grid">
				{#each Object.entries(stamps) as [name, art] (name)}<button
						type="button"
						class="min-h-[27px] cursor-pointer text-left text-xs hover:underline"
						onclick={() => (d.art = art)}
					>
						{name === 'None' ? 'Clear' : name}
					</button>{/each}
			</div>
		</div>
	</div>
	<div class="flex flex-wrap items-center gap-1">
		<Button
			type="button"
			size="sm"
			variant="secondary"
			disabled={!label.trim()}
			onclick={() => exportBadge(false)}
		>
			Save PNG
		</Button>
		<Button
			type="button"
			size="sm"
			variant="secondary"
			disabled={!label.trim() || !href}
			onclick={() => exportBadge(true)}
		>
			Copy HTML
		</Button>
		<span class="text-xs" role="status">{message}</span>
	</div>
	{#if markup}<textarea
			readonly
			aria-label="Button HTML"
			value={markup}
			onfocus={(e) => e.currentTarget.select()}></textarea>{/if}
</div>

<style>
	.zoom :global(svg) {
		width: 176px;
		height: 62px;
	}
	.proof {
		background: repeating-conic-gradient(#8881 0% 25%, #8882 0% 50%) 50% / 16px 16px;
	}
	.swatches {
		display: grid;
		grid-template-columns: repeat(2, 88px);
		gap: 8px;
		justify-content: center;
	}
	@container (width >= 280px) {
		.swatches {
			grid-template-columns: repeat(3, 88px);
		}
	}
	@container (width >= 548px) {
		.swatches {
			grid-template-columns: repeat(6, 88px);
			gap: 4px;
		}
	}
	.tools {
		display: grid;
		grid-template-columns: 1fr;
		gap: 14px;
	}
	@container (width >= 450px) {
		.tools {
			grid-template-columns: minmax(0, 1fr) 188px;
		}
	}
	.pixels {
		display: grid;
		grid-template-columns: repeat(9, 15px);
		touch-action: none;
		user-select: none;
		outline: 1px solid #8886;
	}
	.pixels button {
		height: 15px;
		box-shadow: inset 0 0 0 0.5px #8887;
		cursor: crosshair;
	}
	.pixels button[aria-pressed='true'] {
		background: currentColor;
	}
	.pixels button:hover,
	.pixels button:focus-visible {
		outline: 2px solid #888;
		z-index: 1;
	}
</style>
