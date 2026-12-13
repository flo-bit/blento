<script lang="ts">
	let { mina = false }: { mina?: boolean } = $props();
</script>

<svg viewBox="0 0 100 100" fill="#181833" aria-hidden="true">
	<circle cx="50" cy="50" r="50" fill={mina ? '#ff8b63' : '#ffce3c'} />
	{#if mina}
		<path d="M13 68C6 45 14 9 44 8S93 27 89 57Q87 83 77 94L30 95Q15 83 13 68" />
		<path d="M17 87Q42 69 83 87A50 50 0 0 1 17 87" fill="#2547ce" />
		<path
			d="M25 51Q29 36 42 23Q44 35 61 39L57 29Q63 38 76 41Q89 76 58 79L57 86Q48 90 43 84L42 77Q32 75 29 65C13 66 12 46 25 51"
			fill="#ffdfb6"
		/>
		<path d="M28 34L22 24M35 30L30 19" stroke="#ffcf22" stroke-width="4" stroke-linecap="round" />
		<g fill="#fa9178">
			<ellipse cx="39" cy="61" rx="6" ry="4" /><ellipse cx="71" cy="59" rx="5" ry="4" />
		</g>
	{:else}
		<path d="M15 83Q49 62 85 85Q50 115 15 83" fill="#284af6" />
		<path
			d="M37 70L36 85Q47 92 59 82L58 74C75 70 80 61 76 33L33 23L26 48C12 45 16 66 29 63Z"
			fill="#d88452"
		/>
		<path
			d="M25 47Q11 46 16 35Q6 24 24 21Q20 9 36 14Q46 1 56 13Q71 4 76 19Q91 18 86 31Q92 46 72 38Q60 45 55 35Q50 43 37 37L33 53L28 53Z"
		/>
		<path d="M25 33Q17 5 54 9Q72 10 76 25L91 31Q88 37 60 33Z" fill="#e7472f" />
		<path d="M27 29Q57 26 76 27" fill="none" stroke="#181833" stroke-width="2" />
		<g stroke="#181833" stroke-width="2.4" fill="none">
			<circle cx="44" cy="49" r="10" /><circle cx="70" cy="48" r="10" /><path
				d="M54 48L60 47M34 48L26 47"
			/>
		</g>
	{/if}
	<ellipse cx="46" cy="50" rx="2.4" ry="4" /><ellipse cx="69" cy="49" rx="2.4" ry="4" />
	<path
		d="M58 50L60 57L56 58M51 64Q58 72 65 62"
		stroke="#181833"
		stroke-width="2.25"
		stroke-linecap="round"
		fill="none"
	/>
</svg>
