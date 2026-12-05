<script lang="ts">
	import { AllCardDefinitions } from '#lib/cards/index.ts';
	import type { CardDefinition } from '#lib/cards/types.ts';
	import { Command, Dialog } from 'bits-ui';
	import { isTyping } from '#lib/helpers/utils.ts';
	import { describeRepo, user } from '#lib/atproto/index.ts';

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

	let cardDefGroups = $derived([
		'Core',
		...Array.from(
			new Set(
				filteredCardDefs
					.map((cardDef) => cardDef.groups)
					.flat()
					.filter((g) => g)
			)
		)
			.sort()
			.filter((g) => g !== 'Core')
	]);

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

	function commandFilter(value: string, search: string, keywords?: string[]): number {
		if (value.startsWith('url:')) return 1;
		const s = search.toLowerCase();
		for (const t of [value, ...(keywords ?? [])]) {
			if (t.toLowerCase().includes(s)) return 1;
		}
		return 0;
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

<Dialog.Root bind:open>
	<Dialog.Portal>
		<Dialog.Overlay class="fixed inset-0 z-50 bg-black/55" />
		<Dialog.Content
			class="fixed top-[12vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 outline-hidden"
		>
			<Dialog.Title class="sr-only">Add a card</Dialog.Title>
			<Dialog.Description class="sr-only">
				Search for a card type or paste a link. Arrow keys move, Enter adds.
			</Dialog.Description>
			<Command.Root
				filter={commandFilter}
				class="rounded-panel border-base-300 dark:border-base-800 bg-base-50 dark:bg-base-900 text-base-950 dark:text-base-50 flex w-full flex-col overflow-hidden border"
			>
				<Command.Input
					class="placeholder:text-base-600 dark:placeholder:text-base-400 border-base-300 dark:border-base-800 min-h-12 w-full truncate border-0 border-b bg-transparent px-4 text-sm focus:ring-0 focus:outline-hidden"
					placeholder="Search cards or paste a link"
					oninput={(e) => {
						searchValue = e.currentTarget.value;
					}}
				/>

				<Command.List
					class="max-h-[55vh] overflow-x-hidden overflow-y-auto px-2 pb-2 focus:outline-hidden"
				>
					<Command.Viewport>
						<Command.Empty
							class="text-base-600 dark:text-base-400 flex w-full items-center justify-center pt-8 pb-6 text-sm"
						>
							No card matches.
						</Command.Empty>

						{#if urlMatchingCards.length > 0}
							<Command.Group>
								<Command.GroupHeading
									class="text-base-600 dark:text-base-400 px-3 pt-3 pb-2 text-xs"
								>
									Add from link
								</Command.GroupHeading>
								<Command.GroupItems>
									{#each urlMatchingCards as cardDef (cardDef.type)}
										<Command.Item
											value="url:{cardDef.type}"
											onSelect={() => {
												selectUrl(cardDef);
											}}
											class="rounded-ui data-selected:bg-base-200 dark:data-selected:bg-base-800 flex h-10 cursor-pointer items-center gap-2.5 px-3 text-sm outline-hidden select-none"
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
							<Command.Separator class="bg-base-200 dark:bg-base-800 my-1 h-px w-full" />
						{/if}

						{#each cardDefGroups as group, index (group)}
							{#if group && filteredCardDefs.some((cardDef) => cardDef.groups?.includes(group))}
								<Command.Group>
									<Command.GroupHeading
										class="text-base-600 dark:text-base-400 px-3 pt-4 pb-2 text-xs"
									>
										{group}
									</Command.GroupHeading>
									<Command.GroupItems>
										{#each filteredCardDefs.filter( (cardDef) => cardDef.groups?.includes(group) ) as cardDef (cardDef.type)}
											<Command.Item
												onSelect={() => {
													open = false;
													searchValue = '';
													onselect(cardDef);
												}}
												class="rounded-ui data-selected:bg-base-200 dark:data-selected:bg-base-800 flex h-10 cursor-pointer items-center gap-2.5 px-3 text-sm outline-hidden select-none"
												keywords={[group, cardDef.type, ...(cardDef.keywords || [])]}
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
								{#if index < cardDefGroups.length - 1}
									<Command.Separator class="bg-base-200 dark:bg-base-800 my-1 h-px w-full" />
								{/if}
							{/if}
						{/each}
					</Command.Viewport>
				</Command.List>
			</Command.Root>
		</Dialog.Content>
	</Dialog.Portal>
</Dialog.Root>
