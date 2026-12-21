<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import {
		Activity,
		Bike,
		Dumbbell,
		Footprints,
		Mountain,
		Sailboat,
		Waves
	} from '@sketchyicons/svelte';

	let { sport, size = 16 }: { sport: string; size?: number } = $props();
	const ICONS = {
		run: Footprints,
		walk: Footprints,
		hike: Mountain,
		ride: Bike,
		swim: Waves,
		rowing: Sailboat,
		strength: Dumbbell
	} as const;
</script>

<Icon img={ICONS[sport as keyof typeof ICONS] ?? Activity} {size} />
