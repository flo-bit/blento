<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { signup, user } from '#lib/atproto/auth.svelte.ts';
	import { atProtoLoginModalState } from '#lib/atproto/LoginModal.svelte';
	import { BRAND } from '#lib/brand.ts';
	import { PROBLEM_TEXT, nameProblem } from '#lib/subdomains/rules.ts';
	import { PENDING_CLAIM_KEY, checkAvailability, cleanName, type Availability } from './claim.ts';
	import Start from './Start.svelte';

	// The free address: type a name, see whether it is free, sign in to claim it.
	const placeholder = 'your-name';

	let value = $state('');
	let availability = $state<Availability | 'checking'>();

	// What is typed is shown as the address it would be: lowercase, hyphens for spaces.
	const name = $derived(cleanName(value, BRAND.pages));
	// The whole address stays on one line: long names get smaller type.
	const length = $derived(Math.max(value.length, placeholder.length) + BRAND.pages.length + 1);
	const problem = $derived(name ? nameProblem(name) : undefined);
	const valid = $derived(!!name && !problem);

	$effect(() => {
		availability = undefined;
		if (!valid) return;
		const candidate = name;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			availability = 'checking';
			try {
				availability = await checkAvailability(candidate, controller.signal);
			} catch {
				// Replaced by a newer check.
			}
		}, 300);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});

	function claim(event: SubmitEvent) {
		event.preventDefault();
		if (name && (!valid || availability === 'taken')) return;
		// The name waits here during sign-in; Settings → Domain can offer it afterwards.
		try {
			if (name) localStorage.setItem(PENDING_CLAIM_KEY, name);
		} catch {
			// Private mode: the person types it again.
		}
		atProtoLoginModalState.show();
	}

	const link =
		'text-base-950 dark:text-base-50 focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400 cursor-pointer rounded underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2';
</script>

{#if user.isLoggedIn}
	<h2 class="text-3xl font-semibold tracking-tight sm:text-5xl">Welcome back.</h2>
	<Start class="mt-8" />
{:else}
	<form onsubmit={claim}>
		<h2 class="text-base-600 dark:text-base-400 text-lg">Claim your free address</h2>
		<label
			class="mt-3 flex items-baseline leading-tight font-semibold tracking-tight"
			style="font-size: min(3.75rem, min(100vw - 2.5rem, 66rem) / {length * 0.6})"
		>
			<span class="sr-only">Name</span>
			<span class="inline-grid min-w-0">
				<span class="invisible col-start-1 row-start-1 whitespace-pre" aria-hidden="true">
					{value || placeholder}
				</span>
				<input
					bind:value
					oninput={() => (value = cleanName(value, BRAND.pages))}
					{placeholder}
					maxlength="80"
					autocomplete="off"
					autocapitalize="off"
					autocorrect="off"
					spellcheck="false"
					enterkeyhint="go"
					aria-describedby="claim-status"
					aria-invalid={!!problem || availability === 'taken'}
					class="placeholder:text-base-300 dark:placeholder:text-base-700 caret-accent-500 col-start-1 row-start-1 w-0 min-w-full border-0 bg-transparent p-0 font-semibold tracking-tight text-inherit focus:ring-0 focus:outline-none"
					style="font-size: inherit; line-height: inherit"
				/>
			</span>
			<span class="text-base-400 dark:text-base-500 shrink-0">.{BRAND.pages}</span>
		</label>

		<div class="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
			<Button type="submit" size="lg" disabled={!!name && (!valid || availability === 'taken')}>
				{name ? 'Sign in to claim it' : 'Make your page'}
			</Button>
			<p id="claim-status" aria-live="polite" class="text-base-600 dark:text-base-400">
				{#if problem}
					{PROBLEM_TEXT[problem]}
				{:else if availability === 'checking'}
					Checking…
				{:else if availability === 'free'}
					<span class="text-base-950 dark:text-base-50 font-medium">{name}.{BRAND.pages}</span> is free.
				{:else if availability === 'taken'}
					<span class="text-base-950 dark:text-base-50 font-medium">{name}.{BRAND.pages}</span> is taken.
				{/if}
			</p>
		</div>

		<p class="text-base-500 dark:text-base-400 mt-6 text-sm">
			You sign in with your Bluesky account.
			<button type="button" onclick={() => signup()} class={link}>Create one</button>
		</p>
	</form>
{/if}
