<script lang="ts">
	import { getHexCSSVar } from '../colors.ts';
	import { safeSrc } from '../safe.ts';
	import { onMount } from 'svelte';

	let {
		url,
		icon,
		iconColor,
		onpng,
		class: className = ''
	}: {
		url: string;
		icon?: string;
		iconColor?: string;
		onpng?: (url: string) => void;
		class?: string;
	} = $props();

	let container: HTMLDivElement | undefined = $state();

	// Convert SVG string to data URI for use as QR center image
	function svgToDataUri(svg: string, color: string): string {
		// Add fill color to SVG - insert fill attribute on the svg tag
		let coloredSvg = svg;
		if (!svg.includes('fill=')) {
			// No fill attribute, add it to the svg tag
			coloredSvg = svg.replace('<svg', `<svg fill="${color}"`);
		} else {
			// Replace existing fill attributes
			coloredSvg = svg.replace(/fill="[^"]*"/g, `fill="${color}"`);
		}
		const encoded = encodeURIComponent(coloredSvg);
		return `data:image/svg+xml,${encoded}`;
	}

	let png = $state('');
	let failed = $state(false);
	onMount(() => {
		let disposed = false;
		void draw()
			.then((blob) => {
				if (disposed || !blob) return;
				png = URL.createObjectURL(blob);
				onpng?.(png);
			})
			.catch(() => (failed = true));
		return () => {
			disposed = true;
			if (png) URL.revokeObjectURL(png);
		};
	});

	async function draw() {
		if (!container) return;

		// Use iconColor or accent color, ensure # prefix
		const rawColor = iconColor || getHexCSSVar('--color-accent-600');
		const dotColor = rawColor.startsWith('#') ? rawColor : `#${rawColor}`;

		const module = await import('qr-code-styling');
		const QRCodeStyling = module.default;

		// Render downloads at print resolution, independent of the dialog size.
		const size = onpng ? 1024 : Math.min(container.clientWidth, container.clientHeight) || 280;

		const options: ConstructorParameters<typeof QRCodeStyling>[0] = {
			width: size,
			height: size,
			data: url,
			dotsOptions: {
				color: dotColor,
				type: 'rounded'
			},
			backgroundOptions: {
				color: '#FFF'
			},
			cornersSquareOptions: {
				type: 'extra-rounded',
				color: dotColor
			},
			cornersDotOptions: {
				type: 'dot',
				color: dotColor
			},
			margin: onpng ? 112 : 10
		};

		// Add icon as center image if provided (as SVG string)
		if (icon) {
			options.image = svgToDataUri(icon, dotColor);
			options.imageOptions = {
				margin: 10,
				imageSize: 0.5
			};
		}

		const qrCode = new QRCodeStyling(options);
		if (onpng) {
			const blob = await qrCode.getRawData('png');
			if (!(blob instanceof Blob)) throw new Error('Missing QR image');
			return blob;
		}
		qrCode.append(container);
	}
</script>

<div bind:this={container} class="flex items-center justify-center {className}">
	{#if png}
		<img src={safeSrc(png)} alt="QR code" class="size-full rounded-2xl" />
	{:else if failed}
		<p role="status">Couldn’t create a QR code.</p>
	{/if}
</div>
