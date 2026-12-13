<svg
	class="garden"
	viewBox="0 0 1440 240"
	fill="#2941cd"
	aria-hidden="true"
	preserveAspectRatio="none"
>
	<path d="M0 50Q150 32 399 170Q514 247 728 189Q857 197 980 158T1440 20V240H0Z" fill="#8185fa" />
	<path d="M0 78Q180 56 356 160T733 204Q811 213 1095 154T1440 52V240H0Z" />
	<g class="runner">
		<g fill="none" stroke="var(--dog)" stroke-width="6" stroke-linecap="round">
			<path d="M554 155Q533 164 512 154T476 155" stroke-width="10" />
			<path d="M657 110Q684 67 721 84T773 62" stroke-dasharray="1 13" stroke-width="3" />
		</g>
		<g fill="var(--dog)">
			<path
				d="M548 141Q580 152 624 133L653 100Q665 76 694 99L722 97Q730 126 685 126L666 147L716 141Q740 145 720 153L660 162L697 179Q711 189 694 191L628 169L565 174L515 198Q497 198 510 186L536 165L486 183Q470 182 481 171Z"
			/>
			<path d="M664 92Q635 71 597 101Q596 126 661 102Z" /><circle cx="721" cy="99" r="6" /><path
				d="M782 57Q738 42 761 26Q775 23 782 51Q785 20 801 30Q813 42 782 57Z"
			/>
		</g>
		<ellipse cx="683" cy="101" rx="3" ry="4" fill="var(--eye)" /><path
			d="M648 108L674 140L645 133Q611 118 565 121L593 109L562 100Q606 99 648 119Z"
			fill="#ff5230"
		/>
	</g>
	{#each [[10, 142, 1.8], [111, 100, 1.15], [207, 199, 1.6], [333, 166, 0.9], [439, 215, 0.6], [806, 204, 0.7], [940, 179, 0.75], [1070, 209, 1.1], [1162, 116, 1.25], [1290, 167, 1.85], [1400, 99, 1.3]] as flower, i (i)}
		<g
			transform="translate({flower[0]} {flower[1]}) scale({flower[2]}) rotate({((i % 3) - 1) * 15})"
		>
			<path
				fill="#151736"
				d="M-2 0L-1 48Q-39 24-32 58Q-25 79-2 72V140H3V53Q36 61 39 29Q20 21 3 39V0Z"
			/>
			{#each [0, 60, 120, 180, 240, 300] as a (a)}<ellipse
					fill={['#ff613d', '#ffcb2b', '#fff7db'][i % 3]}
					cy="-16"
					rx="11"
					ry="18"
					transform="rotate({a})"
				/>{/each}<circle r="10" fill={i % 3 === 2 ? '#ffbf2c' : '#161539'} />
		</g>
	{/each}
</svg>

<style>
	:global(.dark) .garden {
		--dog: #fff4d8;
		--eye: #171739;
	}
	.garden {
		--dog: #181936;
		--eye: white;
		width: 100%;
		height: auto;
		min-width: 860px;
		position: relative;
		left: 50%;
		transform: translateX(-50%);
		margin-top: -1.6rem;
		pointer-events: none;
	}
	@media (prefers-reduced-motion: no-preference) {
		@supports (animation-timeline: view()) {
			.garden {
				view-timeline-name: --garden;
			}
			.runner {
				animation: leap linear both;
				animation-timeline: --garden;
				animation-range: entry 0% entry 100%;
			}
			@keyframes leap {
				from {
					transform: translate(-110px, 21px);
				}
				50% {
					transform: translate(-45px, -8px);
				}
				to {
					transform: translate(0);
				}
			}
		}
	}
	@media (max-width: 680px) {
		.garden {
			margin-top: 0;
			min-width: 680px;
		}
	}
</style>
