<script lang="ts">
	import {
		PalettePicker,
		accentColors,
		baseColors,
		isAccentColor,
		isBaseColor
	} from '@atmo-dev/kit';

	let {
		accentColor = $bindable('pink'),
		baseColor = $bindable('stone'),
		onchanged
	}: {
		accentColor?: string;
		baseColor?: string;
		onchanged?: (accentColor: string, baseColor: string) => void;
	} = $props();
</script>

<PalettePicker
	accent={isAccentColor(accentColor) ? accentColor : 'pink'}
	base={isBaseColor(baseColor) ? baseColor : 'stone'}
	onchange={({ accent, base }) => {
		// Show the choice at once: the palette is a pair of classes on <html>.
		const root = document.documentElement;
		root.classList.remove(...accentColors, ...baseColors);
		root.classList.add(accent, base);

		accentColor = accent;
		baseColor = base;
		window.dispatchEvent(new CustomEvent('theme-changed', { detail: { accentColor, baseColor } }));
		onchanged?.(accent, base);
	}}
/>
