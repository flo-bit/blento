<script lang="ts">
	import { Button, createActorSearch } from '@atmo-dev/kit';
	import { login, signup, user } from '#lib/atproto/auth.svelte.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import { BSKY_API_URL } from '#lib/atproto/settings.ts';
	import { BRAND } from '#lib/brand.ts';
	import Start from './Start.svelte';

	// Concept C: the address of your future page is the whole page. Type your handle into it.
	type Actor = { handle: string; displayName?: string; avatar?: string };

	const search = createActorSearch({ host: BSKY_API_URL, limit: 1 });

	let value = $state('');
	let match = $state<Actor>();
	let signingIn = $state(false);
	let request: AbortController | undefined;

	const query = $derived(value.trim().replace(/^@/, ''));

	$effect(() => {
		const q = query;
		request?.abort();
		if (q.length < 2) {
			match = undefined;
			return;
		}
		const controller = (request = new AbortController());
		const timer = setTimeout(async () => {
			try {
				const [actor] = await search(q, controller.signal);
				if (!controller.signal.aborted) match = actor as Actor | undefined;
			} catch {
				// No suggestion: the person can still sign in with what they typed.
			}
		}, 250);
		return () => clearTimeout(timer);
	});

	async function start(handle = match?.handle ?? query) {
		if (!handle) return;
		signingIn = true;
		try {
			await login(handle);
		} catch {
			signingIn = false;
			atProtoLoginModalState.show();
		}
	}
</script>

<main class="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-6 pt-20 pb-10">
	{#if user.isLoggedIn}
		<h1 class="text-4xl font-semibold tracking-tight sm:text-6xl">Welcome back.</h1>
		<div><Start class="mt-9" /></div>
	{:else}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				start();
			}}
		>
			<h1 class="sr-only">{BRAND.name}: {BRAND.tagline}</h1>
			<label
				class="flex flex-wrap items-baseline text-[clamp(1.75rem,7vw,3.75rem)] leading-tight font-semibold tracking-tight"
			>
				<span class="text-base-400 dark:text-base-500">{BRAND.domain}/</span>
				<span class="sr-only">Your Bluesky handle</span>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					bind:value
					autofocus
					placeholder="your-handle"
					autocomplete="off"
					autocapitalize="off"
					autocorrect="off"
					spellcheck="false"
					enterkeyhint="go"
					class="placeholder:text-base-300 dark:placeholder:text-base-700 caret-accent-500 w-[7ch] min-w-0 flex-1 border-0 bg-transparent p-0 font-semibold tracking-tight text-inherit focus:ring-0 focus:outline-none"
					style="font-size: inherit; line-height: inherit"
				/>
			</label>

			<div class="mt-8 min-h-28">
				{#if match}
					<div class="reveal flex flex-wrap items-center gap-4">
						{#if match.avatar}
							<img
								src={match.avatar}
								alt=""
								class="bg-base-200 dark:bg-base-800 size-12 rounded-full object-cover"
							/>
						{/if}
						<div class="min-w-0">
							<p class="truncate font-semibold">{match.displayName || match.handle}</p>
							<p class="text-base-500 dark:text-base-400 truncate text-sm">
								{BRAND.domain}/{match.handle}
							</p>
						</div>
						<Button type="submit" size="lg" loading={signingIn} class="max-sm:w-full sm:ml-4">
							That's me
						</Button>
					</div>
				{:else}
					<p class="text-base-600 dark:text-base-400 max-w-md text-lg leading-relaxed">
						Your own page, made of cards. Type your Bluesky handle to start. Free, and saved in your
						account, not ours.
					</p>
				{/if}
			</div>
		</form>
	{/if}
</main>

{#if !user.isLoggedIn}
	<p class="text-base-500 dark:text-base-400 px-6 text-center text-sm">
		Not on Bluesky yet?
		<button
			type="button"
			onclick={() => signup()}
			class="text-base-950 dark:text-base-50 focus-visible:outline-accent-600 cursor-pointer rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
		>
			Create an account
		</button>
	</p>
{/if}

<style>
	.reveal {
		animation: reveal 0.3s ease-out;
	}
	@keyframes reveal {
		from {
			opacity: 0;
			transform: translateY(0.25rem);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.reveal {
			animation: none;
		}
	}
</style>
