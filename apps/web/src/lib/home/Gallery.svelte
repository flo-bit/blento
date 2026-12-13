<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	let { mina = $bindable() }: { mina: { background: string; font: string } } = $props();
	const examples = [
		{
			name: 'Mina Mori',
			work: 'Illustration',
			colors: ['#fff5d8', '#ffcbdd', '#cad8ff'],
			ink: '#191933'
		},
		{
			name: 'Signal Club',
			work: 'Music',
			colors: ['#ff502f', '#c4a4ff', '#edf358'],
			ink: '#151313'
		},
		{ name: 'Low Tide', work: 'Journal', colors: ['#f5f2ec', '#d4e4f6', '#ffe0c4'], ink: '#232b3a' }
	];
	let current = $state(0);
	let designs = $state(examples.map(() => ({ color: 0, font: 0, sticker: false })));
	const active = $derived(designs[current]);
	const fonts = ['Shantell Sans Variable', 'Geist Variable', 'Georgia, serif'];
	function typeface(index: number) {
		return fonts[(index + designs[index].font) % fonts.length];
	}
	function styleSite(color: number, font: number) {
		active.color = color;
		active.font = font;
		if (current === 0) mina = { background: examples[0].colors[color], font: typeface(0) };
	}
	let start: Touch | undefined;
	function swipe(e: TouchEvent) {
		if (!start) return;
		const dx = e.changedTouches[0].clientX - start.clientX;
		const dy = e.changedTouches[0].clientY - start.clientY;
		if (Math.abs(dx) > Math.max(42, Math.abs(dy) * 1.5))
			current = (current + (dx > 0 ? 2 : 1)) % examples.length;
		start = undefined;
	}
	const arrow = 'size-11 rounded-full border-zinc-300 dark:border-zinc-700';
</script>

{#snippet arrowIcon(direction: number)}
	<svg
		aria-hidden="true"
		width="22"
		height="22"
		viewBox="0 0 24 24"
		stroke="currentColor"
		fill="none"
		stroke-width="1.7"
		stroke-linecap="round"
		stroke-linejoin="round"
		style:transform="scaleX({direction})"
	>
		<path d="M4 12h16m-7-7 7 7-7 7" />
	</svg>
{/snippet}
{#snippet smile()}
	<svg
		aria-hidden="true"
		viewBox="-54 -54 108 108"
		fill="none"
		stroke="currentColor"
		stroke-width="5"
		stroke-linecap="round"
	>
		<circle r="47" /><path d="M-25 9Q0 49 25 9" /><path
			stroke-width="9"
			d="M-13 -21v13m26 -13v13"
		/>
	</svg>
{/snippet}
<section aria-label="Example websites" class="gallery">
	<div
		class="stage"
		role="group"
		aria-label="Website previews"
		ontouchstart={(e) => (start = e.touches.length === 1 ? e.touches[0] : undefined)}
		ontouchend={swipe}
	>
		{#each examples as site, i (site.name)}
			{@const design = designs[i]}
			<div
				class="page"
				class:previous={i === (current + 2) % 3}
				class:next={i === (current + 1) % 3}
				style:background={site.colors[design.color]}
				style:color={site.ink}
				style:--face={typeface(i)}
			>
				<div aria-hidden="true">
					{#if i === 0}
						<div class="mina">
							<div class="mast">
								<svg viewBox="-25 -25 50 50" fill="#ff5839">
									{#each [0, 60, 120, 180, 240, 300] as a (a)}<ellipse
											cy="-13"
											rx="8"
											ry="11"
											transform="rotate({a})"
										/>{/each}<circle r="7" fill="currentColor" />
								</svg>
								<b>Mina Mori</b>
								<span>Illustrator in Osaka, Japan<br />Dogs, flowers & other friends</span>
							</div>
							<img src="/home/walk.webp" alt="" width="1360" height="612" fetchpriority="high" />
							<div class="caption"><span>A very good day, 2026</span><span>01 / 06</span></div>
						</div>
					{:else if i === 1}
						<div class="signal">
							<div class="flex justify-between">
								<span>INDEPENDENT RADIO</span><span>BERLIN, DE &nbsp; ● ON AIR</span>
							</div>
							<b>Signal Club</b>
							<div class="record">
								<div class="groove"></div>
								<div class="groove"></div>
							</div>
							<div class="flex justify-between">
								<span>SC 014 &nbsp; / &nbsp; KAI + RO</span><span>
									FREQUENCY SHIFT &nbsp; ▶ 48:32
								</span>
							</div>
						</div>
					{:else}
						<div class="tide">
							<div class="mast"><b>Low Tide</b><span>NOTES FROM<br />THE COAST</span></div>
							<img src="/home/coast.webp" alt="" width="1360" height="612" />
							<div class="caption">
								The long way home <span>Vol. 04 &nbsp; / &nbsp; Autumn</span>
							</div>
						</div>
					{/if}
					{#if design.sticker}<div class="sticker">{@render smile()}</div>{/if}
				</div>
				{#if i !== current}<button
						type="button"
						class="absolute inset-0 cursor-pointer"
						tabindex="-1"
						aria-label="Show {site.name}"
						onclick={() => (current = i)}
					></button>{/if}
			</div>
		{/each}
	</div>
	<div class="tools">
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Previous website"
			onclick={() => (current = (current + 2) % 3)}
		>
			{@render arrowIcon(-1)}
		</Button>
		<div class="palette">
			{#each examples[current].colors as color, i (i)}
				<button
					type="button"
					aria-label="Background color {i + 1}"
					aria-pressed={i === active.color}
					onclick={() => styleSite(i, active.font)}
				>
					<span style:background={color}></span>
				</button>
			{/each}
			<div class="divider"></div>
			<button
				type="button"
				aria-label="Change typeface"
				title="Change typeface"
				onclick={() => styleSite(active.color, (active.font + 1) % fonts.length)}
			>
				Aa
			</button>
			<button
				type="button"
				aria-label="Add sticker"
				title="Toggle sticker"
				aria-pressed={active.sticker}
				onclick={() => (active.sticker = !active.sticker)}
			>
				{@render smile()}
			</button>
		</div>
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Next website"
			onclick={() => (current = (current + 1) % 3)}
		>
			{@render arrowIcon(1)}
		</Button>
	</div>
	<p aria-live="polite" class="sr-only">
		{examples[current].name}, {examples[current].work} website. Background {active.color + 1},
		typeface {typeface(current)}.
	</p>
	<p class="hint">Try a new color, change the type or add a sticker.</p>
</section>

<style>
	.stage {
		position: relative;
		width: min(58vw, 48rem);
		aspect-ratio: 1.6;
		margin: auto;
		isolation: isolate;
	}
	.page {
		position: absolute;
		inset: 0;
		container-type: inline-size;
		box-shadow:
			0 2px 6px #0001,
			0 20px 44px -12px #11112a33,
			inset 0 0 0 1px #0001;
		border-radius: clamp(10px, 1.35vw, 22px);
		transition:
			transform 0.48s cubic-bezier(0.22, 0.75, 0.19, 1),
			background 0.25s;
		overflow: hidden;
	}
	.previous,
	.next {
		z-index: -1;
	}
	.previous {
		transform: translate(-91%, 6%) rotate(-6deg) scale(0.86);
	}
	.next {
		transform: translate(91%, 6%) rotate(6deg) scale(0.86);
	}
	.previous:hover {
		transform: translate(-93%, 4%) rotate(-4deg) scale(0.87);
	}
	.next:hover {
		transform: translate(93%, 4%) rotate(4deg) scale(0.87);
	}
	.mast,
	.caption {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.mina {
		padding: 0 4cqw;
		font-family: 'Shantell Sans Variable', sans-serif;
	}
	.mast {
		height: 13.6cqw;
	}
	.mina .mast svg {
		width: 7cqw;
		transform: rotate(-15deg);
	}
	.mina b {
		margin-right: auto;
		margin-left: 1.4cqw;
		letter-spacing: -0.07em;
		font: 850 6.7cqw/1 var(--face, 'Shantell Sans Variable');
		transform: rotate(-3deg);
	}
	.mina .mast span {
		text-align: right;
		font-size: 1.95cqw;
		font-weight: 550;
		line-height: 1.28;
	}
	.mina img {
		border-radius: 1.6cqw;
	}
	.caption {
		height: 7.3cqw;
		font-size: 1.95cqw;
		font-weight: 550;
	}
	.signal {
		padding: 3cqw 3.4cqw;
		font:
			600 1.85cqw/1.1 'Geist Mono Variable',
			monospace;
	}
	.signal b {
		display: block;
		font: 800 16cqw/1.15 var(--face, 'Geist Variable');
		text-align: center;
		letter-spacing: -0.07em;
		white-space: nowrap;
		transform: scaleX(1.02);
	}
	.record {
		margin: 1cqw 0 2.8cqw;
		height: 30cqw;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.groove {
		background: repeating-radial-gradient(
			closest-side,
			currentColor 0 1cqw,
			transparent 1.1cqw 1.6cqw
		);
		min-width: 60cqw;
		aspect-ratio: 1;
		border-radius: 50%;
		transform: skew(-22deg);
	}
	.groove + .groove {
		margin-left: -17cqw;
	}
	.tide {
		padding: 0 4cqw;
		font-family: Georgia, serif;
	}
	.tide b {
		font: 400 8cqw/1 var(--face, Georgia);
		letter-spacing: -0.07em;
	}
	.tide .mast span {
		font: 500 1.65cqw/1.15 'Geist Mono Variable';
		letter-spacing: 0.07em;
		text-align: right;
	}
	.tide .caption {
		font-size: 3cqw;
		font-style: italic;
		font-weight: 400;
	}
	.tide .caption span {
		font: 400 1.8cqw Georgia;
	}
	.sticker {
		position: absolute;
		width: 18cqw;
		bottom: 8%;
		right: 5%;
		background: #ffdf29;
		border: 0.85cqw solid white;
		box-shadow: 0 0.6cqw 1cqw #15153844;
		border-radius: 50%;
		transform: rotate(17deg);
		animation: stick 0.32s ease-out;
	}
	@keyframes stick {
		from {
			transform: scale(1.6) rotate(-8deg);
			opacity: 0;
		}
	}
	.tools,
	.palette,
	.palette button {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.tools {
		margin: clamp(1.3rem, 2.7vw, 2.5rem) auto 0.9rem;
		gap: clamp(0.4rem, 1.6vw, 1.5rem);
	}
	.palette {
		padding: 5px 9px;
		border-radius: 99px;
		background: var(--paper);
		border: 1px solid var(--rule);
		box-shadow: 0 3px 9px #0000000a;
	}
	.palette button {
		cursor: pointer;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		font:
			500 23px/1 Georgia,
			serif;
		letter-spacing: -0.05em;
	}
	.palette button:hover,
	.palette button:last-child[aria-pressed='true'] {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	.palette span {
		display: block;
		border-radius: 50%;
		width: 26px;
		height: 26px;
		box-shadow: inset 0 0 0 1px #0001;
	}
	.palette [aria-pressed='true'] span {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.palette :global(svg) {
		width: 25px;
	}
	.divider {
		height: 23px;
		width: 1px;
		background: var(--rule);
		margin: 0 6px;
	}
	.hint {
		text-align: center;
		color: var(--dim);
		font-size: 0.925rem;
		padding-inline: 1rem;
		text-wrap: balance;
	}
	@media (max-width: 850px) {
		.stage {
			width: 82vw;
		}
	}
	@media (max-width: 540px) {
		.stage {
			width: 90vw;
		}
		.palette {
			padding: 4px;
		}
		.palette button {
			width: clamp(32px, 9.5vw, 41px);
			height: 38px;
		}
		.palette span {
			width: 22px;
			height: 22px;
		}
		.divider {
			margin: 0 3px;
		}
		.hint {
			font-size: 0.85rem;
		}
		.tools {
			margin-top: 1.75rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.page {
			transition: none;
		}
		.sticker {
			animation: none;
		}
	}
</style>
