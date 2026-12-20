<script lang="ts">
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	import type { ImageChange } from '../image-changes.ts';
	let { ed, node, icon = false }: { ed: EditorState; node: PageNode; icon?: boolean } = $props();
	let file: HTMLInputElement;
	let picking: ImageChange | undefined;
	function begin() {
		return ed.imageChanges.begin(node, icon ? 'favicon' : 'image');
	}
	export function pick() {
		picking = begin();
		file.value = '';
		file.click();
	}
	export function upload(image: File) {
		return apply(begin(), image);
	}
	async function apply(change: ImageChange, image?: File) {
		try {
			if (!image || !change.current()) return;
			if (!/^image\/(png|jpeg|webp|gif)$/.test(image.type) || image.size > 10 * 1024 * 1024)
				return ed.say('Choose a PNG, JPEG, WebP or GIF under 10 MB.');
			const { blob } = await compressImage(image, icon ? 500_000 : 900_000, icon ? 256 : 1600);
			if (!change.current()) return;
			// Use a data image so subsequent link edits retain the upload task.
			const url = await new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result));
				reader.onerror = () => reject(reader.error);
				reader.readAsDataURL(blob);
			});
			change.commitLink(url);
		} catch {
			if (change.current()) ed.say('Could not read that image.');
		} finally {
			change.cancel();
		}
	}
</script>

<input
	hidden
	type="file"
	bind:this={file}
	accept="image/png,image/jpeg,image/gif,image/webp"
	aria-label={icon ? 'Link icon file' : 'Link preview file'}
	oncancel={() => {
		picking?.cancel();
		picking = undefined;
	}}
	onchange={(event) => {
		if (picking) void apply(picking, event.currentTarget.files?.[0]);
		picking = undefined;
	}}
/>
