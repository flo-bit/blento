<script lang="ts">
	import { siBluesky, siInstagram } from 'simple-icons';
	import Portrait from './Portrait.svelte';
	let { index }: { index: number } = $props();
</script>

{#if index === 2}
	<div class="mina">
		<div class="mast">
			<div class="avatar"><Portrait mina /></div>
			<div>
				<b>Mina Mori</b>
				<div>Illustrator in Osaka. Very fond of dogs.</div>
			</div>
			<div class="socials">
				{#each [siBluesky, siInstagram] as logo (logo.title)}<svg
						viewBox="0 0 24 24"
						fill="currentColor"
					>
						<path d={logo.path} />
					</svg>{/each}
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
					<rect x="2" y="4" width="20" height="16" rx="3" /><path d="M3 6l9 7 9-7" />
				</svg>
			</div>
		</div>
		<div class="folio">
			<img
				src="/home/walk.webp"
				draggable="false"
				alt=""
				width="1360"
				height="612"
				fetchpriority="high"
			/>
			<div class="shop">
				<svg viewBox="-25 -25 50 50" fill="#ff5839">
					{#each [0, 60, 120, 180, 240, 300] as a (a)}<ellipse
							cy="-13"
							rx="8"
							ry="11"
							transform="rotate({a})"
						/>{/each}<circle r="8" fill="currentColor" />
				</svg>Print shop ↗
			</div>
			<div class="dog">
				<img src="/home/corgi.webp" alt="" draggable="false" width="180" height="180" /><span>
					my muse ♡
				</span>
			</div>
		</div>
	</div>
{:else if index === 3}
	<div class="signal">
		<div class="flex justify-between">
			<span>INDEPENDENT RADIO</span><span>BERLIN, DE &nbsp; ● ON AIR</span>
		</div>
		<b>Signal Club</b>
		<div class="record">
			<div class="groove"></div>
			<div class="groove"></div>
		</div>
		{#each ['Frequency Shift', 'Sunday Service', 'The Last Train'] as title, i (title)}
			<div class="episode">
				<span>0{14 - i}</span><strong>{title}</strong><span>
					{['Kai + Ro', 'Coco Lima', 'Moss'][i]}
				</span><span>▶ &nbsp; {['48:32', '57:00', '36:14'][i]}</span>
			</div>
		{/each}
	</div>
{:else if index === 1}
	<div class="tide">
		<div class="mast"><b>Low Tide</b><span>A FIELD JOURNAL &nbsp; / &nbsp; Nº 04</span></div>
		<img src="/home/coast.webp" alt="" draggable="false" width="1360" height="612" />
		<div class="story">
			<div><small>OCTOBER 16</small><br />The long way home</div>
			<p>
				We took the last ferry of the season. By the time we reached the headland, the cliffs were
				ink on the horizon.
			</p>
		</div>
	</div>
{:else if index === 0}
	<div class="orbit">
		<div class="sky">
			{#each Array(64) as _, i (i)}<i
					style:left="{(i * 53) % 100}%"
					style:top="{(i * i * 47) % 97}%"
				>
					{i % 7 === 0 ? '✦' : '·'}
				</i>{/each}
			<svg viewBox="0 0 120 84" fill="#b2a1ff" shape-rendering="crispEdges">
				<path d="M16 66H8V42H16V10H32V18H40V26H80V18H88V10H104V42H112V66H104V74H88V80H32V74H16Z" />
				<path
					fill="#151136"
					d="M32 40H40V56H32ZM80 40H88V56H80ZM48 56H56V60H64V56H72V62H64V66H56V62H48Z"
				/>
				<path fill="#fc83cb" d="M20 53H32V61H20ZM88 53H100V61H88Z" />
			</svg>
			<b>cosmic cat club</b><span>★ a tiny corner of cyberspace ★</span>
		</div>
		<div class="pages">
			<span>✿ &nbsp; my pixel art</span><span>♫ &nbsp; midi archive</span><span>
				✉ &nbsp; guestbook
			</span>
		</div>
	</div>
{:else}
	<div class="flora">
		<div>
			<b>Flora</b>
			<p>A journal of flowers<br />in the city.</p>
			<span>ISSUE 02 ↗</span>
		</div>
		<svg viewBox="0 0 200 240">
			<path d="M96 105Q157 165 103 250" fill="none" stroke="#261438" stroke-width="8" /><path
				d="M128 209Q140 140 199 145Q190 188 128 209M124 221Q43 199 42 150Q120 142 124 221"
				fill="#261438"
			/>
			<g transform="translate(100 90)">
				{#each [0, 45, 90, 135, 180, 225, 270, 315] as a (a)}<ellipse
						fill="#f5491a"
						rx="26"
						ry="49"
						cy="-40"
						transform="rotate({a})"
					/>{/each}<circle r="34" fill="#261438" />{#each Array(70) as _, i (i)}<circle
						r="1.7"
						fill="#ffd33c"
						cx={Math.cos(i * 2.39) * Math.sqrt(i) * 3.65}
						cy={Math.sin(i * 2.39) * Math.sqrt(i) * 3.65}
					/>{/each}
			</g>
		</svg>
		<div class="contents">
			<span>01 &nbsp; Pavement poppies</span><span>02 &nbsp; On borrowed land</span><span>
				03 &nbsp; Seed swaps
			</span>
		</div>
	</div>
{/if}

<style>
	.mast,
	.socials,
	.episode,
	.story,
	.pages,
	.contents {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.mina {
		padding: 0 3.8cqw;
		font:
			500 2cqw/1.4 'Shantell Sans Variable',
			sans-serif;
	}
	.mina .mast {
		height: 17cqw;
		justify-content: start;
		gap: 2.5cqw;
	}
	.avatar {
		width: 11.2cqw;
		transform: rotate(-7deg);
	}
	.mina b {
		display: block;
		letter-spacing: -0.06em;
		font: 850 5.3cqw/1.2 var(--face);
	}
	.socials {
		margin-left: auto;
		gap: 2.6cqw;
	}
	.socials svg {
		width: 3.6cqw;
	}
	.folio {
		display: grid;
		grid-template-columns: 1fr 22cqw;
		grid-template-rows: 22cqw 22cqw;
		gap: 1.9cqw;
	}
	.folio > * {
		border-radius: 2.7cqw;
		overflow: hidden;
	}
	.folio img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.folio > img {
		grid-row: span 2;
		object-position: 45%;
	}
	.shop {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1.5cqw;
		font-weight: 720;
		font-size: 2.4cqw;
		background: #ffb6c8;
	}
	.shop svg {
		width: 10cqw;
		rotate: 12deg;
	}
	.dog {
		position: relative;
	}
	.dog span {
		position: absolute;
		inset: auto 0 0;
		padding: 4cqw 1cqw 1cqw;
		text-align: center;
		background: linear-gradient(transparent, #21132bb3);
		color: white;
		font-size: 2cqw;
	}
	.signal {
		padding: 3cqw 3.4cqw;
		font:
			600 1.85cqw/1.1 'Geist Mono Variable',
			monospace;
	}
	.signal b {
		display: block;
		font: 800 16cqw/1.15 var(--face);
		text-align: center;
		letter-spacing: -0.07em;
		white-space: nowrap;
	}
	.record {
		margin: 1cqw 0 1.8cqw;
		height: 19cqw;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.groove {
		background: repeating-radial-gradient(
			closest-side,
			currentColor 0 1cqw,
			transparent 1.1cqw 1.6cqw
		);
		min-width: 60cqw;
		aspect-ratio: 1;
		border-radius: 50%;
		transform: skew(-22deg);
	}
	.groove + .groove {
		margin-left: -17cqw;
	}
	.episode {
		border-top: 0.23cqw solid;
		height: 6.25cqw;
	}
	.episode strong {
		width: 40cqw;
		font: 620 2.8cqw 'Geist Variable';
		letter-spacing: -0.04em;
	}
	.episode span:nth-child(3) {
		width: 20cqw;
	}
	.tide {
		padding: 0 4cqw;
		font-family: Georgia, serif;
	}
	.tide b {
		font: 400 8cqw/1 var(--face);
		letter-spacing: -0.07em;
	}
	.tide .mast {
		height: 13cqw;
	}
	.tide .mast span,
	.tide small {
		font: 500 1.65cqw/1.15 'Geist Mono Variable';
		letter-spacing: 0.07em;
		text-align: right;
	}
	.tide img {
		width: 100%;
		height: 34cqw;
		object-fit: cover;
	}
	.story {
		font: italic 4.5cqw/1.1 Georgia;
		letter-spacing: -0.045em;
		height: 17cqw;
	}
	.story p {
		font: 400 2.1cqw/1.32 Georgia;
		letter-spacing: 0;
		width: 44cqw;
	}
	.orbit {
		text-align: center;
		font:
			500 2.3cqw/1.2 'Geist Mono Variable',
			monospace;
		padding: 4cqw;
	}
	.sky {
		position: relative;
		display: grid;
		justify-items: center;
		gap: 2cqw;
		height: 46cqw;
		padding: 4cqw;
		background: #16113c;
		color: #ffabe7;
		border: 0.22cqw solid;
		box-shadow: 0.8cqw 0.8cqw #958aff;
	}
	.sky i {
		position: absolute;
		opacity: 0.5;
	}
	.sky b {
		font: 700 7cqw/1 var(--face);
		letter-spacing: -0.04em;
		color: #eeeaff;
		text-shadow: 0.6cqw 0.6cqw #9334c2;
		z-index: 1;
	}
	.sky svg {
		width: 26cqw;
		z-index: 1;
	}
	.pages {
		margin-top: 5cqw;
	}
	.pages span {
		padding: 1.6cqw 2cqw;
		border: 0.2cqw solid;
		box-shadow: 0.5cqw 0.5cqw #958aff;
	}
	.flora {
		padding: 3cqw 4cqw;
		font: 500 1.8cqw/1.4 'Geist Mono Variable';
		display: grid;
		grid-template-columns: 1fr 46cqw;
		align-items: center;
	}
	.flora b {
		font: 500 17cqw/1 var(--face);
		letter-spacing: -0.095em;
	}
	.flora p {
		font: italic 4.4cqw/1.1 Georgia;
		letter-spacing: -0.04em;
		margin: 2.5cqw 0 5cqw;
	}
	.contents {
		grid-column: span 2;
		padding-top: 2cqw;
		border-top: 0.2cqw solid;
	}
</style>
