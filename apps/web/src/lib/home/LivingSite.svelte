<script lang="ts">
	import { Button, Textarea } from '@atmo-dev/kit';
	import { tick } from 'svelte';
	let { mina }: { mina: { background: string; font: string } } = $props();
	let latest = $state<HTMLDivElement>();
	let films = $state<HTMLDivElement>();
	async function reveal(section: 'post' | 'rating') {
		await tick();
		const target = section === 'post' ? latest : films;
		target?.scrollIntoView({
			block: 'nearest',
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
		});
	}
	const notes = [
		'My first print run is here! See you at the zine fair on Sunday.',
		'Looking for dogs to draw. Floppy ears especially welcome.',
		'A tiny victory: I finally got the reds to print right.'
	];
	let note = $state(0);
	let draft = $state(notes[0]);
	let post = $state('Out sketching in the park. Every dog here has a job.');
	let rating = $state(0);
	function send() {
		if (!draft.trim()) return;
		post = draft.trim();
		note += 1;
		draft = notes[note % notes.length];
		void reveal('post');
	}
</script>

<section class="wrap living">
	<div class="words">
		<h2 class="living-title">It grows <br /><em>with you.</em></h2>
		<p>
			Choose which cards to add to your site. Your latest posts and film ratings can update
			automatically as you use apps across the Atmosphere.
		</p>
		<p>Sign in to each app with the same account. Already on Bluesky? You already have one.</p>
	</div>
	<div class="demo">
		<div class="actions">
			<h3>
				Post on <a href="https://atmo.social">atmo.social</a> or
				<a href="https://bsky.app">Bluesky</a>
			</h3>
			<div class="composer">
				<Textarea
					aria-label="Example post"
					bind:value={draft}
					rows={2}
					maxlength={90}
					class="min-h-16 w-full resize-none border-0 bg-transparent p-1 text-base shadow-none dark:bg-transparent"
				/>
				<Button
					disabled={!draft.trim()}
					class="rounded-full bg-blue-700 px-5 text-sm text-white hover:bg-blue-800 active:bg-blue-900"
					onclick={send}
				>
					Try posting
				</Button>
			</div>
			<h3>
				Review a film on <a href="https://atmo.watch">atmo.watch</a> or
				<a href="https://popfeed.social">Popfeed</a>
			</h3>
			<div class="rate">
				<span>Night Bus <small>2026</small></span>
				<div class="flex">
					{#each [1, 2, 3, 4, 5] as n (n)}<button
							type="button"
							class:lit={n <= rating}
							aria-label="Rate Night Bus {n} out of 5"
							aria-pressed={rating === n}
							onclick={() => {
								rating = n;
								void reveal('rating');
							}}
						>
							★
						</button>{/each}
				</div>
			</div>
			<p class="notice">Just a demo. Nothing gets published.</p>
		</div>
		<div
			class="preview"
			style:background={mina.background}
			aria-label="Mina’s example website"
			role="region"
		>
			<div class="profile">
				<img src="/home/walk.webp" alt="" width="70" height="70" /><strong
					style:font-family={mina.font || undefined}
				>
					Mina Mori
				</strong>
			</div>
			<div aria-live="polite">
				{#key note}<div bind:this={latest} class="update" class:fresh={note > 0}>
						<b>Latest post</b>
						<p>{post}</p>
					</div>{/key}
				<b>Film diary</b>
				<div class="films" bind:this={films}>
					{#each rating ? ['Night Bus', 'Figs', 'Orbit'] : ['Figs', 'Orbit', 'High Noon'] as movie (movie)}
						<div
							class="poster"
							class:night={movie === 'Night Bus'}
							class:figs={movie === 'Figs'}
							class:orbit={movie === 'Orbit'}
						>
							<span>{movie}</span>
							{#key movie === 'Night Bus' && rating}<div class="stars">
									{'★'.repeat(movie === 'Night Bus' ? rating : movie === 'Orbit' ? 5 : 4)}
								</div>{/key}
						</div>
					{/each}
				</div>
			</div>
		</div>
	</div>
</section>

<style>
	.living {
		margin-block: clamp(5rem, 10vw, 10rem);
	}
	.words,
	.demo {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0 10%;
		align-items: center;
	}
	.living .living-title {
		grid-row: span 2;
		font-size: clamp(3rem, 5.25vw, 4.7rem);
		text-wrap: balance;
	}
	em {
		font:
			italic 1.1em/1 Georgia,
			serif;
		color: var(--ink);
		letter-spacing: -0.07em;
		white-space: nowrap;
	}
	.words p {
		color: var(--dim);
		font-size: clamp(1rem, 1.35vw, 1.2rem);
		line-height: 1.45;
		letter-spacing: -0.015em;
	}
	.words p + p {
		margin-top: 0.7rem;
	}
	.demo {
		margin-top: clamp(2rem, 4vw, 4rem);
	}
	h3 {
		font-size: clamp(1rem, 1.5vw, 1.25rem);
		letter-spacing: -0.03em;
		font-weight: 500;
		line-height: 1.6;
	}
	a {
		color: var(--ink);
		text-decoration: underline;
		text-underline-offset: 0.2em;
		text-decoration-thickness: 1px;
		white-space: nowrap;
	}
	a:hover {
		text-decoration-style: wavy;
	}
	.composer,
	.rate {
		display: flex;
		padding: 0.85rem 1rem;
		margin-top: 1rem;
		border-radius: 1rem;
		background: var(--paper);
		border: 1px solid var(--rule);
		align-items: center;
	}
	.composer {
		flex-direction: column;
		align-items: end;
		gap: 0.45rem;
		margin-bottom: 2rem;
	}
	.rate {
		justify-content: space-between;
		font-weight: 550;
		flex-wrap: wrap;
		gap: 0.2rem;
	}
	small,
	.notice {
		font-weight: 400;
		font-size: 0.875rem;
		color: var(--dim);
	}
	.notice {
		margin-top: 1rem;
	}
	.rate button {
		font-size: 1.75rem;
		color: var(--dim);
		cursor: pointer;
		width: clamp(1.9rem, 3vw, 2.4rem);
		line-height: 1.5;
	}
	.rate .lit,
	.rate div:has(button:hover) button {
		color: var(--ink);
	}
	.rate button:hover ~ button {
		color: var(--dim) !important;
	}
	.preview {
		background: #fff5d8;
		color: #191933;
		border-radius: 1.3rem;
		box-shadow:
			0 10px 24px #19193312,
			inset 0 0 0 1px #0001;
		padding: 7%;
		font-size: 1rem;
		container-type: inline-size;
		min-width: 0;
	}
	.profile {
		display: flex;
		align-items: center;
		gap: 4cqw;
		font: 800 9cqw/1 'Shantell Sans Variable';
		letter-spacing: -0.07em;
	}
	img {
		width: 16cqw;
		height: 16cqw;
		object-fit: cover;
		object-position: 70%;
		border-radius: 50%;
	}
	b {
		font: 600 max(0.9rem, 4cqw)/1.4 'Shantell Sans Variable';
	}
	.update,
	.films {
		scroll-margin-block: 2rem;
	}
	.update {
		margin-block: 5cqw;
		padding: 4cqw;
		background: #fffdf6;
		border-radius: 3cqw;
		font-size: max(0.92rem, 4.2cqw);
		line-height: 1.3;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}
	.update p {
		margin-top: 0.35em;
		min-height: 2.6em;
	}
	.films {
		display: flex;
		gap: 3cqw;
		margin-top: 2cqw;
	}
	.poster {
		width: 31.33%;
		aspect-ratio: 2/3;
		border-radius: 2cqw;
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-direction: column;
		overflow: hidden;
		padding: 3cqw 0 1.2cqw;
		color: white;
		background:
			radial-gradient(circle at 50% 62%, #ffb717 20%, transparent 21%),
			linear-gradient(155deg, #d73416 65%, #431830 65%);
		font: 800 5.2cqw/1 'Geist Variable';
		letter-spacing: -0.07em;
	}
	.figs {
		background:
			radial-gradient(ellipse at 38% 54%, #721b38 21%, transparent 22%),
			radial-gradient(ellipse at 69% 59%, #af3743 22%, transparent 23%), #ff9288;
		font: italic 8cqw/1 Georgia;
		color: #48132f;
	}
	.orbit {
		background: repeating-radial-gradient(ellipse at 25% 80%, #091447 0 5%, #314cc4 6% 8%);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
	.night {
		background:
			linear-gradient(160deg, transparent 58%, #e84b16 58% 64%, #21153a 65%),
			radial-gradient(circle at 67% 46%, #ffbf35 13%, #513395 14%, #140f30 48%);
		color: #ffc535;
		font-style: italic;
	}
	.stars {
		font: 500 4.6cqw/1.1 Arial;
		letter-spacing: 0;
		color: #ffdc54;
		text-shadow: 0 1px 3px #0008;
	}
	@media (prefers-reduced-motion: no-preference) {
		.fresh,
		.night,
		.night .stars {
			animation: appear 0.43s ease-out;
		}
		@keyframes appear {
			from {
				transform: translateY(-0.6rem) rotate(-4deg);
				opacity: 0.2;
			}
			65% {
				transform: rotate(2deg);
			}
		}
	}
	@media (max-width: 850px) {
		.words,
		.demo {
			grid-template-columns: 100%;
			max-width: 31rem;
			margin-inline: auto;
		}
		.living .living-title {
			font-size: clamp(2.42rem, 10vw, 3.8rem);
			margin-bottom: 1.2rem;
		}
		.preview {
			margin-top: 1.4rem;
		}
		.composer {
			margin-bottom: 1.25rem;
		}
		.rate {
			padding: 0.5rem 0.75rem;
		}
		.notice {
			margin-top: 0.6rem;
		}
		.words p {
			font-size: 1.03rem;
		}
	}
	@media (max-width: 380px) {
		small {
			display: none;
		}
		.rate button {
			width: 1.8rem;
		}
	}
</style>
