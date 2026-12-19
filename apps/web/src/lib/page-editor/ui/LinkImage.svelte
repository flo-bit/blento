<script lang="ts">
	import { compressImage } from '#lib/atproto/image-helper.ts';
	import type { PageNode } from '@atmo-dev/kit/page';
	import type { EditorState } from '../editor.svelte.ts';
	let { ed, node, icon = false }: { ed: EditorState; node: PageNode; icon?: boolean } = $props();
	let file: HTMLInputElement;
	export function pick() {
		file.value = '';
		file.click();
	}
	export async function upload(image?: File) {
		if (!image) return;
		if (!/^image\/(png|jpeg|webp|gif)$/.test(image.type) || image.size > 10 * 1024 * 1024)
			return ed.say('Choose a PNG, JPEG, WebP or GIF under 10 MB.');
		const page = ed.open,
			id = node.id,
			field = icon ? 'favicon' : 'image';
		const previous = ed.settingsOf(node)[field];
		try {
			const { blob } = await compressImage(image, icon ? 500_000 : 900_000, icon ? 256 : 1600);
			// Kit's link serializer accepts data images (not object URLs) and
			// converts these to uploadImage tasks, including on later title edits.
			const url = await new Promise<string>((resolve, reject) => {
				const reader = new FileReader();
				reader.onload = () => resolve(String(reader.result));
				reader.onerror = () => reject(reader.error);
				reader.readAsDataURL(blob);
			});
			const current = ed.find(id)?.node;
			if (ed.open !== page || !current || ed.typeOf(current)?.type !== 'link') return;
			const data = ed.settingsOf(current);
			if (data[field] !== previous) return;
			const message = ed.editCard(current, { ...data, [field]: url });
			if (message) ed.say(message);
		} catch {
			ed.say('Could not read that image.');
		}
	}
</script>

<input
	hidden
	type="file"
	bind:this={file}
	accept="image/png,image/jpeg,image/gif,image/webp"
	aria-label={icon ? 'Link icon file' : 'Link preview file'}
	onchange={(event) => upload(event.currentTarget.files?.[0])}
/>
