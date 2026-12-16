<script lang="ts" module>
	import type { Cut } from '#lib/page-editor/design/paint-turn.ts';
	import type { LayoutId } from './SwitcherLayouts.ts';

	export const edges: Record<LayoutId, [Cut, Cut]> = {
		grid: ['stairs', 'stairs'],
		music: ['arc', 'swell'],
		links: ['swell', 'swell'],
		magazine: ['notch', 'notch'],
		gallery: ['slope', 'stairs'],
		webspace: ['arc', 'arc'],
		carousel: ['peak', 'slope'],
		essay: ['swell', 'peak'],
		canvas: ['slope', 'swell'],
		mosaic: ['swell', 'arc'],
		strip: ['stairs', 'slope'],
		blog: ['peak', 'stairs'],
		feed: ['arc', 'slope']
	};
</script>

<script lang="ts">
	let { id }: { id: LayoutId } = $props();
</script>

<svg viewBox="0 0 52 36" aria-hidden="true" fill="currentColor">
	{#if id === 'grid'}
		<path d="M2 2h22v20H2zM2 25h22v9H2zM27 14h23v20H27z" />
		<path fill="var(--detail)" d="M27 2h23v9H27zM2 25h22v9H2z" />
		<circle cx="13" cy="12" r="6" fill="var(--detail)" />
		<path d="M27 20q8 0 12 4t11 4" fill="none" stroke="var(--spot)" stroke-width="3" />
	{:else if id === 'music'}
		<circle cx="35" cy="18" r="16" />
		<circle cx="35" cy="18" r="6" fill="var(--detail)" />
		<circle cx="35" cy="18" r="2.5" fill="var(--spot)" />
		<g transform="rotate(-8 15 18)">
			<path fill="var(--detail)" d="M0 3h30v30H0z" />
			<ellipse
				cx="15"
				cy="18"
				rx="13"
				ry="6"
				transform="rotate(-25 15 18)"
				stroke="currentColor"
				stroke-width="3"
				fill="none"
			/>
			<circle cx="15" cy="18" r="3" />
		</g>
	{:else if id === 'links'}
		<g transform="rotate(-25 26 18)" fill="none" stroke-width="6.5" stroke="currentColor">
			<rect x="3" y="9" width="27" height="18" rx="9" />
			<rect x="22" y="9" width="27" height="18" rx="9" stroke="var(--detail)" />
			<path d="M16 9h5a9 9 0 0 1 9 9" />
		</g>
	{:else if id === 'magazine'}
		<path fill="var(--detail)" d="M2 8q12-1 24 6 12-7 24-6v23q-12-2-24 4-12-6-24-4z" />
		<path d="M6 2q10 0 19 6v23q-9-6-19-6zM46 2Q36 2 27 8v23q9-6 19-6z" />
		<path d="M11 8l10 4v10l-10-4z" fill="var(--detail)" />
	{:else if id === 'gallery'}
		<path d="M-5 2h62v32H-5z" />
		<circle cx="13" cy="13" r="8" fill="var(--detail)" />
		<path d="M-5 27 3 21 21 28 40 9 57 21v13H-5z" fill="var(--detail)" />
		<path d="M-5 18h62M35 2v16M17 18v16" stroke="var(--spot)" stroke-width="3" />
	{:else if id === 'webspace'}
		<g transform="rotate(20 26 18)">
			<circle cx="26" cy="18" r="17" />
			<ellipse cx="26" cy="18" rx="8" ry="17" fill="none" stroke="var(--spot)" stroke-width="2.5" />
			<path d="M9 13h34M9 23h34" stroke="var(--spot)" stroke-width="2.5" />
		</g>
		<path fill="var(--detail)" d="M9 20Q-2 33 28 20 53 9 42 8 64 6 31 24-9 41 9 20" />
	{:else if id === 'carousel'}
		<path d="M5 34 10 15Q13 2 25 2h7v19h-6l4 13z" />
		<path d="M26 2h9Q52 2 48 24l-8-6H29z" fill="var(--detail)" />
		<path d="M6 34Q8 19 22 34z" fill="var(--detail)" />
		<circle cx="19" cy="12" r="4" fill="var(--spot)" />
	{:else if id === 'essay'}
		<circle cx="33" cy="13" r="12" fill="var(--detail)" />
		<path d="M1 8 13 12 23 23 35 29H1zm0 24h39v2H1zm25-12h25v3H29zm12 6h9v2h-9z" />
	{:else if id === 'canvas'}
		<rect
			x="-1"
			y="7"
			width="23"
			height="25"
			rx="3"
			transform="rotate(-19 10 20)"
			fill="var(--detail)"
		/>
		<rect
			x="31"
			y="4"
			width="22"
			height="21"
			rx="3"
			transform="rotate(16 42 14)"
			fill="var(--detail)"
		/>
		<g transform="rotate(-5 26 19)">
			<rect x="12" y="5" width="28" height="28" rx="4" />
			<circle cx="26" cy="19" r="10" fill="var(--spot)" />
			<path d="M26 12v7l5 3" fill="none" stroke="currentColor" stroke-width="3" />
		</g>
	{:else if id === 'mosaic'}
		<path d="M26 35Q8 35 6 20q15-1 20 15Q28 21 46 20 43 35 26 35" fill="var(--detail)" />
		<path d="M13 3l8 5 5-8 5 8 8-5q1 17-11 19v13h-4V22Q12 20 13 3" />
	{:else if id === 'strip'}
		<g transform="rotate(-9 26 18)">
			<path d="M13 5q0-3 4-3h22v32H17q-4 0-4-3z" />
			<path d="M18 2v32" stroke="var(--spot)" stroke-width="2" />
			<path d="M26 2h9v21l-4.5-4-4.5 4z" fill="var(--detail)" />
		</g>
	{:else if id === 'blog'}
		<path
			fill="none"
			stroke="var(--detail)"
			stroke-width="3.5"
			d="M3 32q15-1 16-9T7 21t6 11l35-2"
		/>
		<g transform="rotate(42 35 14)">
			<path d="M29-1h12v24l-6 9-6-9z" />
			<path d="M29-1h12v7H29zm1 25 5 8 5-8z" fill="var(--detail)" />
		</g>
	{:else if id === 'feed'}
		<path
			fill="var(--detail)"
			d="M26 18 34 22C42 23 44 28 39 32 31 39 28 30 26 26 24 30 21 39 13 32 8 28 10 23 18 22Z"
		/>
		<path d="M26 17C21 8 6-5 6 5L7 16Q8 23 18 22L26 21 34 22Q44 23 45 16L46 5C46-5 31 8 26 17Z" />
	{/if}
</svg>

<style>
	svg {
		height: 100%;
		overflow: visible;
	}
</style>
