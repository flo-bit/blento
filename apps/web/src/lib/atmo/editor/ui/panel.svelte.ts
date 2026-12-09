/**
 * The panels beside the page (pages, look, card settings) take turns: one is open at a time.
 * These helpers give each the same focus and Escape behaviour.
 */
import { tick } from 'svelte';
import { settingsOverlayState } from '#lib/website/settings/SettingsOverlay.svelte';

/**
 * Focus follows the panel: into its heading when it opens, back to what opened it when it closes,
 * unless focus has already moved on (to the next panel). No trap: the page behind stays usable.
 * Call during component setup.
 */
export function panelFocus(
	open: () => boolean,
	panel: () => HTMLElement | undefined,
	heading: () => HTMLElement | undefined
) {
	let wasOpen = false;
	let opener: HTMLElement | null = null;
	$effect(() => {
		const isOpen = open();
		if (isOpen === wasOpen) return;
		wasOpen = isOpen;
		if (isOpen) {
			const active = document.activeElement;
			opener =
				active instanceof HTMLElement && active !== document.body && !panel()?.contains(active)
					? active
					: null;
			tick().then(() => heading()?.focus({ preventScroll: true }));
			return;
		}
		const target = opener;
		opener = null;
		tick().then(() => {
			const active = document.activeElement;
			if (active && active !== document.body && !panel()?.contains(active)) return;
			if (target?.isConnected) target.focus({ preventScroll: true });
		});
	});
}

/**
 * Escape closes the panel, but not while something above it is open (the settings, a dialog,
 * a menu) and has a use for that Escape itself.
 */
export function closesPanel(event: KeyboardEvent): boolean {
	if (event.key !== 'Escape' || event.defaultPrevented) return false;
	if (settingsOverlayState.visible) return false;
	return !document.querySelector(
		'[role="dialog"][aria-modal="true"], [role="alertdialog"], [role="menu"][data-state="open"], [role="listbox"]'
	);
}

/**
 * `panelFocus` for a panel that is only in the page while open: focus into its heading when it
 * mounts (none: leave it, an `autofocus` field has it), back to what opened it when it unmounts,
 * unless focus has already moved on (to the next panel). Call during component setup.
 */
export function focusOnMount(
	panel: () => HTMLElement | undefined,
	heading: () => HTMLElement | undefined
) {
	const active = typeof document === 'undefined' ? null : document.activeElement;
	const opener = active instanceof HTMLElement && active !== document.body ? active : null;
	$effect(() => {
		tick().then(() => heading()?.focus({ preventScroll: true }));
		return () => {
			const inside = panel()?.contains(document.activeElement);
			// After the next panel had its turn to take focus.
			setTimeout(() => {
				const now = document.activeElement;
				if (!inside && now && now !== document.body) return;
				if (opener?.isConnected) opener.focus({ preventScroll: true });
			});
		};
	});
}
