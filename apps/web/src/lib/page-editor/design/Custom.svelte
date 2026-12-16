<script lang="ts">
	// Inline presentation adapted from Canvas ColorPicker.svelte. No editor or popover.
	import { untrack } from 'svelte';
	import { Button, Icon } from '@atmo-dev/kit';
	import { Check, ChevronLeft } from '@sketchyicons/svelte';
	import { clampUnit, fromHex, parseHex, toHex, type HSV } from './color.ts';
	let {
		initial,
		label,
		change,
		back,
		commit
	}: {
		initial: string;
		label: string;
		change: (hex: string) => void;
		back?: () => void;
		/** Apply the color, with a button or Enter. Until then `change` only shows it. */
		commit?: () => void;
	} = $props();
	let hsv = $state(untrack(() => fromHex(initial)));
	let hex = $state(untrack(() => initial.slice(1).toUpperCase()));
	let drag: { id: number; part: 'field' | 'hue'; before: HSV } | undefined;
	let beforeEdit: HSV | undefined;
	function choose(next: HSV) {
		hsv = next;
		const color = toHex(hsv);
		hex = color.slice(1).toUpperCase();
		change(color);
	}
	function coordinates(e: PointerEvent) {
		if (drag?.id !== e.pointerId) return;
		const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const x = clampUnit((e.clientX - rect.x) / rect.width);
		const y = clampUnit((e.clientY - rect.y) / rect.height);
		choose(drag.part === 'hue' ? { ...hsv, h: x * 360 } : { ...hsv, s: x, v: 1 - y });
	}
	function down(e: PointerEvent, part: 'field' | 'hue') {
		if (drag || e.button !== 0) return;
		e.preventDefault();
		const node = e.currentTarget as HTMLElement;
		node.focus({ preventScroll: true });
		node.setPointerCapture(e.pointerId);
		drag = { id: e.pointerId, part, before: hsv };
		coordinates(e);
	}
	function up(e: PointerEvent) {
		if (drag?.id !== e.pointerId) return;
		coordinates(e);
		drag = undefined;
	}
	function lost(e: PointerEvent) {
		if (drag?.id === e.pointerId) {
			choose(drag.before);
			drag = undefined;
		}
	}
	function key(e: KeyboardEvent, hue = false) {
		if (commit && !drag && e.key === 'Enter') {
			e.preventDefault();
			commit();
			return;
		}
		if (drag || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key))
			return;
		e.preventDefault();
		e.stopPropagation();
		const step = (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 10 : 1);
		const adjust = (value: number, max: number) =>
			e.key === 'Home' ? 0 : e.key === 'End' ? max : Math.max(0, Math.min(max, value + step));
		if (hue) choose({ ...hsv, h: adjust(hsv.h, 360) });
		else if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
			choose({ ...hsv, v: adjust(hsv.v * 100, 100) / 100 });
		else choose({ ...hsv, s: adjust(hsv.s * 100, 100) / 100 });
	}
	function editHex(text: string) {
		beforeEdit ??= hsv;
		hex = text;
		const value = parseHex(hex);
		if (value) {
			hsv = fromHex(value, hsv.h);
			change(value);
		}
	}
	function applyHex() {
		if (!beforeEdit) return;
		choose(parseHex(hex) ? hsv : beforeEdit);
		beforeEdit = undefined;
	}
</script>

<div class="picker" data-color-picker>
	<div
		class="field"
		role="slider"
		tabindex="0"
		aria-label="Saturation and brightness"
		aria-valuemin="0"
		aria-valuemax="100"
		aria-valuenow={Math.round(100 * hsv.s)}
		aria-valuetext={`${Math.round(100 * hsv.s)}% saturation, ${Math.round(100 * hsv.v)}% brightness. Use left and right for saturation, up and down for brightness.`}
		style:background-color={`hsl(${hsv.h} 100% 50%)`}
		onpointerdown={(e) => down(e, 'field')}
		onpointermove={coordinates}
		onpointerup={up}
		onpointercancel={lost}
		onlostpointercapture={lost}
		onkeydown={(e) => key(e)}
	>
		<span
			class="thumb"
			style:left={`${100 * hsv.s}%`}
			style:top={`${100 * (1 - hsv.v)}%`}
			style:background-color={toHex(hsv)}
		></span>
	</div>
	<div
		class="hue"
		role="slider"
		tabindex="0"
		aria-label="Hue"
		aria-valuemin="0"
		aria-valuemax="360"
		aria-valuenow={Math.round(hsv.h)}
		onpointerdown={(e) => down(e, 'hue')}
		onpointermove={coordinates}
		onpointerup={up}
		onpointercancel={lost}
		onlostpointercapture={lost}
		onkeydown={(e) => key(e, true)}
	>
		<span
			class="thumb"
			style:left={`${(100 * hsv.h) / 360}%`}
			style:background-color={`hsl(${hsv.h} 100% 50%)`}
		></span>
	</div>
	<div class="footer">
		{#if back}
			<Button variant="ghost" size="sm" onclick={back}>
				<Icon img={ChevronLeft} size={14} />Back
			</Button>
		{/if}
		<label class:invalid={!parseHex(hex)}>
			<span class="sample" style:background-color={toHex(hsv)}></span>#<input
				aria-label="{label} hex color"
				spellcheck="false"
				autocapitalize="characters"
				autocomplete="off"
				maxlength="7"
				aria-invalid={!parseHex(hex)}
				value={hex}
				onfocus={(e) => e.currentTarget.select()}
				oninput={(e) => editHex(e.currentTarget.value)}
				onblur={applyHex}
				onkeydown={(e) => {
					if (e.key === 'Enter') {
						e.preventDefault();
						const valid = parseHex(hex);
						applyHex();
						if (commit && valid) commit();
						else e.currentTarget.select();
					}
				}}
			/>
		</label>
		{#if commit}
			<Button
				size="icon"
				class="size-11 shrink-0 rounded-full bg-zinc-900 text-white hover:bg-zinc-700"
				disabled={!parseHex(hex)}
				aria-label="Apply color"
				title="Apply color"
				onclick={commit}
			>
				<Icon img={Check} size={22} />
			</Button>
		{/if}
	</div>
</div>

<style>
	.picker {
		width: min(272px, calc(100vw - 42px));
		padding: 14px;
		display: grid;
		gap: 9px;
		font-size: 13px;
		font-weight: 500;
		user-select: none;
		background: white;
		border-radius: 18px;
		box-shadow:
			0 6px 24px #0002,
			0 1px 3px #0002;
		pointer-events: auto;
	}
	.field,
	.hue {
		position: relative;
		touch-action: none;
		cursor: crosshair;
		outline-offset: 4px;
	}
	.field {
		height: clamp(90px, 20dvh, 140px);
		border-radius: 8px;
		background-image:
			linear-gradient(transparent, #000), linear-gradient(to right, #fff, transparent);
		box-shadow: 0 0 0 1px #8883;
	}
	.hue {
		height: 28px;
		cursor: ew-resize;
	}
	.hue::before {
		content: '';
		position: absolute;
		inset: 8px 0;
		border-radius: 8px;
		background: linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
	}
	.thumb {
		position: absolute;
		top: 50%;
		width: 17px;
		height: 17px;
		transform: translate(-50%, -50%);
		border-radius: 50%;
		border: 2px solid white;
		box-shadow:
			0 1px 5px #0007,
			0 0 0 1px #0004;
		pointer-events: none;
	}
	.footer,
	label {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	label {
		border: 1px solid #18181b38;
		border-radius: 8px;
		flex: 1;
		min-width: 0;
		padding: 0 9px;
		gap: 4px;
	}
	.sample {
		width: 16px;
		height: 16px;
		margin-right: 3px;
		box-shadow: inset 0 0 0 1px #80808066;
		border-radius: 50%;
		flex: none;
	}
	input {
		font-family: ui-monospace, monospace;
		font-size: 13px;
		width: 100%;
		min-width: 0;
		height: 34px;
		background: none;
		border: 0;
		color: inherit;
		padding: 0;
		outline: none;
	}
	.field:focus-visible,
	.hue:focus-visible,
	label:focus-within {
		outline: 2px solid #2563eb;
		outline-offset: 2px;
	}
	label.invalid {
		border-color: #dc2626;
	}
	@media (pointer: coarse) {
		input {
			font-size: 16px;
			height: 40px;
		}
		.hue {
			height: 36px;
		}
		.hue::before {
			inset: 10px 0;
		}
	}
</style>
