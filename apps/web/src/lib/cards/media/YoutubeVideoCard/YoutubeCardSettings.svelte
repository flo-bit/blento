<script lang="ts">
	import type { SettingsComponentProps } from '../../types';
	import Input from '#lib/components/ui/Input.svelte';
	import { toast } from '#lib/components/ui/toast.ts';
	import { matcher } from '.';
	import { SettingsField, SettingsToggle } from '../../_settings';

	let { item = $bindable() }: SettingsComponentProps = $props();

	let urlInput = $state(item.cardData.href ?? '');

	function applyUrl() {
		const trimmed = urlInput.trim();
		if (!trimmed) return;
		const id = matcher(trimmed);
		if (!id) {
			toast.error('Invalid YouTube URL');
			return;
		}
		item.cardData.youtubeId = id;
		item.cardData.href = trimmed;
		item.cardData.poster = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
	}
</script>

<div class="flex flex-col gap-4">
	<SettingsField label="YouTube link">
		<Input
			type="url"
			spellcheck={false}
			bind:value={urlInput}
			placeholder="youtube.com/watch?v=…"
			onblur={applyUrl}
			onkeydown={(event) => {
				if (event.code === 'Enter') {
					event.preventDefault();
					applyUrl();
				}
			}}
		/>
	</SettingsField>

	<SettingsToggle
		checked={!item.cardData.showInline}
		onCheckedChange={(value) => (item.cardData.showInline = !value)}
		label="Play fullscreen"
		description="Instead of inside the card."
	/>
</div>
