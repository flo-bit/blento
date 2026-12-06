<script lang="ts">
	import { AllCardDefinitions } from '#lib/cards/index.ts';
	import type { CardDefinition } from '#lib/cards/types.ts';
	import { Command, Dialog } from 'bits-ui';
	import { isTyping } from '#lib/helpers/utils.ts';
	import { describeRepo, user } from '#lib/atproto/index.ts';
	import { Icon } from '@atmo-dev/kit';
	import X from '@sketchyicons/svelte/icons/x';
	import { innerWidth } from 'svelte/reactivity/window';
	import CardPreview from './CardPreview.svelte';
	import { groupCards, previewFor } from './catalog';

	let {
		open = $bindable(false),
		onselect,
		onlink,
		filter
	}: {
		open: boolean;
		onselect: (cardDef: CardDefinition) => void;
		onlink?: (url: string, cardDef: CardDefinition) => void;
		filter?: (cardDef: CardDefinition) => boolean;
	} = $props();

	let collections = $state<string[]>([]);
	let fetchedForDid = $state<string | undefined>(undefined);

	$effect(() => {
		if (open && user.did && fetchedForDid !== user.did) {
			const did = user.did;
			describeRepo({ did }).then((result) => {
				if (result?.collections) {
					collections = result.collections;
				}
				fetchedForDid = did;
			});
		}
	});

	let filteredCardDefs = $derived(
		AllCardDefinitions.filter(
			(d) => (!d.canAdd || d.canAdd({ collections })) && (!filter || filter(d))
		)
	);

	let groups = $derived(groupCards(filteredCardDefs));

	let searchValue = $state('');

	let normalizedUrl = $derived.by(() => {
		if (!searchValue || searchValue.length < 8) return '';
		try {
			const val = searchValue.trim();
			const urlStr = val.startsWith('http') ? val : `https://${val}`;
			const url = new URL(urlStr);
			if (!url.hostname.includes('.')) return '';
			return urlStr;
		} catch {
			return '';
		}
	});

	let urlMatchingCards = $derived.by(() => {
		if (!normalizedUrl) return [];
		return filteredCardDefs
			.filter((d) => d.onUrlHandler)
			.filter((d) => {
				try {
					const testItem = { cardData: {} };
					return d.onUrlHandler!(normalizedUrl, testItem as any);
				} catch {
					return false;
				}
			})
			.toSorted((a, b) => (b.urlHandlerPriority ?? 0) - (a.urlHandlerPriority ?? 0));
	});

	function selectUrl(cardDef: CardDefinition) {
		const url = normalizedUrl;
		open = false;
		searchValue = '';
		onlink?.(url, cardDef);
	}

	// The list is sorted by this score: a match in the name comes before one in the keywords.
	function commandFilter(value: string, search: string, keywords?: string[]): number {
		if (value.startsWith('url:')) return 1;
		const s = search.trim().toLowerCase();
		const name = value.toLowerCase();
		if (name.startsWith(s)) return 1;
		if (name.includes(s)) return 0.8;
		return keywords?.some((keyword) => keyword.toLowerCase().includes(s)) ? 0.4 : 0;
	}

	// Arrow keys move through the tiles as a grid, so the column count has to match the layout.
	let columns = $derived((innerWidth.current ?? 1024) >= 768 ? 4 : 3);

	const headingClass = 'text-base-600 dark:text-base-400 px-1.5 pt-4 pb-1.5 text-xs font-medium';

	function select(cardDef: CardDefinition) {
		open = false;
		searchValue = '';
		onselect(cardDef);
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			open = !open;
		}
		if (e.key === '+' && !isTyping()) {
			e.preventDefault();
			open = true;
		}
	}
</script>

<svelte:document onkeydown={handleKeydown} />

<Dialog.Root bind:open onOpenChange={(next) => !next && (searchValue = '')}>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/55" />
		<Dialog.Content
			class="fixed inset-x-0 top-10 bottom-0 z-50 flex outline-hidden sm:inset-x-auto sm:top-[8vh] sm:bottom-auto sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:-translate-x-1/2"
			onOpenAutoFocus={(event) => {
				// On a phone, focusing the search field would cover half of the cards with the keyboard.
				if (window.matchMedia('(pointer: coarse)').matches) event.preventDefault();
			}}
		>
			<Dialog.Title class="sr-only">Add a card</Dialog.Title>
			<Dialog.Description class="sr-only">
				Search for a card type or paste a link. Arrow keys move, Enter adds.
			</Dialog.Description>
			<Command.Root
				filter={commandFilter}
				{columns}
				class="rounded-t-panel sm:rounded-panel border-base-300 dark:border-base-800 bg-base-50 dark:bg-base-900 text-base-950 dark:text-base-50 flex w-full flex-col overflow-hidden border max-sm:border-b-0"
			>
				<div class="border-base-300 dark:border-base-800 flex items-center border-b pr-2">
					<Command.Input
						class="placeholder:text-base-600 dark:placeholder:text-base-400 min-h-12 w-full min-w-0 flex-1 truncate border-0 bg-transparent px-4 text-base focus:ring-0 focus:outline-hidden sm:text-sm"
						placeholder="Search cards or paste a link"
						oninput={(e) => {
							searchValue = e.currentTarget.value;
						}}
					/>
					<Dialog.Close
						aria-label="Close"
						class="rounded-ui text-base-600 dark:text-base-400 hover:bg-base-200 dark:hover:bg-base-800 hover:text-base-950 dark:hover:text-base-50 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 inline-grid size-9 shrink-0 cursor-pointer place-items-center focus-visible:outline-2"
					>
						<Icon img={X} size={18} />
					</Dialog.Close>
				</div>

				<Command.List
					class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-3 focus:outline-hidden sm:max-h-[70vh] sm:flex-none"
				>
					<Command.Viewport>
						<Command.Empty
							class="text-base-600 dark:text-base-400 flex w-full items-center justify-center pt-10 pb-8 text-sm"
						>
							No card matches.
						</Command.Empty>

						{#if urlMatchingCards.length > 0}
							<Command.Group>
								<Command.GroupHeading class={headingClass}>Add from link</Command.GroupHeading>
								<Command.GroupItems>
									{#each urlMatchingCards as cardDef (cardDef.type)}
										<Command.Item
											value="url:{cardDef.type}"
											onSelect={() => {
												selectUrl(cardDef);
											}}
											class="rounded-ui data-selected:bg-base-200 dark:data-selected:bg-base-800 flex h-10 cursor-pointer items-center gap-2.5 px-2 text-sm outline-hidden select-none"
										>
											{#if cardDef.icon}
												<div class="text-base-600 dark:text-base-400">
													{@html cardDef.icon}
												</div>
											{/if}
											{cardDef.name}
										</Command.Item>
									{/each}
								</Command.GroupItems>
							</Command.Group>
						{/if}

						{#each groups as group (group.name)}
							<Command.Group value={group.name}>
								<Command.GroupHeading class={headingClass}>{group.name}</Command.GroupHeading>
								<Command.GroupItems class="grid grid-cols-3 gap-1 md:grid-cols-4">
									{#each group.cards as cardDef (cardDef.type)}
										<Command.Item
											value={cardDef.name ?? cardDef.type}
											onSelect={() => select(cardDef)}
											class="data-selected:bg-base-200 dark:data-selected:bg-base-800 flex min-w-0 cursor-pointer flex-col gap-1.5 rounded-[18px] p-1.5 outline-hidden select-none"
											keywords={[
												...(cardDef.groups ?? []),
												group.name,
												cardDef.type,
												...(cardDef.keywords ?? [])
											]}
										>
											<CardPreview preview={previewFor(cardDef.type)} icon={cardDef.icon} />
											<span
												class="line-clamp-2 px-1 pb-0.5 text-xs leading-snug font-medium sm:text-[.8125rem]"
												title={cardDef.name}
											>
												{cardDef.name}
											</span>
										</Command.Item>
									{/each}
								</Command.GroupItems>
							</Command.Group>
						{/each}
					</Command.Viewport>
				</Command.List>
			</Command.Root>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
