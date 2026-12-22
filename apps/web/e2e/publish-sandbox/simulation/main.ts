import '../style.css';
import { mount } from 'svelte';
declare const __PLAYGROUND_ORIGIN__: string;
if (!import.meta.env.PROD || location.origin !== __PLAYGROUND_ORIGIN__)
	throw Error('Use the isolated simulator.');
const appearance = matchMedia('(prefers-color-scheme: light)');
function mode() {
	document.documentElement.classList.toggle('dark', !appearance.matches);
	document.documentElement.style.colorScheme = appearance.matches ? 'light' : 'dark';
}
mode();
appearance.addEventListener('change', mode);
const target = document.getElementById('app')!;
try {
	if (location.pathname === '/') {
		const { default: Simulation } = await import('./Simulation.svelte');
		mount(Simulation, { target });
	} else {
		const { setup } = await import('./offline.ts');
		await setup();
		const { default: Frame } = await import('./Frame.svelte');
		mount(Frame, { target });
	}
} catch (error) {
	target.textContent = 'Cannot open this snapshot. Return to Simulation and check browser storage.';
	console.error(error);
}
