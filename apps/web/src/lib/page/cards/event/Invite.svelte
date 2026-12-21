<script lang="ts">
	import { getPageHost, noAction } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { stamp as stampOf, standing, type Invite } from './invite.ts';

	// One event as an invitation, linked to its page. Split sets the picture (or a date leaf)
	// beside the words; Poster fills the card with it; Ticket is a date stub and the details.
	// `auto` is Split in a wide card and Ticket in every other shape.
	let {
		invite,
		look = 'auto',
		now
	}: {
		invite: Invite;
		look?: string;
		/** The browser's clock; undefined in the served HTML. */
		now: number | undefined;
	} = $props();
	const qr = getPageHost().qr ?? noAction;
	// A record without a zone is shown in the viewer's, so its time waits for the browser.
	const zone = $derived(invite.timezone ?? (now === undefined ? 'UTC' : undefined));
	const known = $derived(!!invite.timezone || now !== undefined);
	const stamp = $derived(stampOf(invite, zone));
	const state = $derived(
		invite.cancelled ? 'Cancelled' : now === undefined ? '' : standing(invite, now)
	);
	const place = $derived(invite.venue ?? (invite.online ? 'Online' : ''));
	const wide = $derived(look === 'split' || look === 'poster' ? look : 'split');
</script>

{#snippet wideCard(poster: boolean)}
	<span class={['wide', poster && 'poster', invite.art && 'photo']}>
		{#if invite.art}
			<img alt="" src={safeSrc(invite.art)} loading="lazy" />
		{:else if !poster}
			<span class="leaf bg-accent-200 dark:bg-accent-300 text-accent-950">
				<span>{stamp.weekday}</span>
				<strong>{stamp.day}</strong>
				<span>{stamp.month}</span>
			</span>
		{/if}
		<span class="copy">
			<time datetime={invite.startsAt} class={[!known && 'invisible']}>
				{#if poster || invite.art}<span>{stamp.weekday}, {stamp.day} {stamp.month}</span>{/if}
				<span>
					{stamp.time}{#if state}<span class="state">&nbsp;· {state}</span>{/if}
				</span>
			</time>
			<b>{invite.name}</b>
			{#if place}<span class="venue">{place}</span>{/if}
		</span>
	</span>
{/snippet}

{#snippet ticket()}
	<span class="ticket">
		<span class={['stub', !known && 'invisible']}>
			<span>{stamp.month}</span>
			<strong>{stamp.day}</strong>
		</span>
		<span class="info">
			{#if state}<span class="count">{state}</span>{/if}
			<b>{invite.name}</b>
			{#if place}<span class="place">{place}</span>{/if}
			<span class={['time', !known && 'invisible']}>
				{stamp.weekday}
				{stamp.time}
				{stamp.zone}
			</span>
		</span>
	</span>
{/snippet}

<a
	class={[
		'invite focus-visible:outline-accent-500 focus-visible:outline-2 focus-visible:-outline-offset-4',
		look === 'ticket' || look === 'split' || look === 'poster' ? `is-${look}` : 'is-auto'
	]}
	href={safeHref(invite.href)}
	target="_blank"
	rel="noopener noreferrer"
	aria-label={invite.href
		? `${invite.name}${invite.cancelled ? ', cancelled' : ''}. View event`
		: undefined}
	use:qr={{ disabled: !invite.href, context: { title: invite.name } }}
>
	{#if look === 'ticket'}
		{@render ticket()}
	{:else if look === 'split' || look === 'poster'}
		{@render wideCard(wide === 'poster')}
	{:else}
		<!-- Both are in the page; the card's shape shows one (no measuring, no layout jump). -->
		<span class="when-wide">{@render wideCard(false)}</span>
		<span class="when-other">{@render ticket()}</span>
	{/if}
</a>

<style>
	.invite {
		container: invite / size;
		display: block;
		width: 100%;
		height: 100%;
		border-radius: inherit;
		color: inherit;
		text-decoration: none;
	}
	.invisible {
		visibility: hidden;
	}
	.when-wide,
	.when-other {
		display: block;
		height: 100%;
	}
	.when-wide {
		display: none;
	}
	@container invite (aspect-ratio >= 1.7) and (width >= 17rem) and (height >= 8rem) {
		.when-wide {
			display: block;
		}
		.when-other {
			display: none;
		}
	}

	/* Split and Poster. */
	.wide {
		position: relative;
		isolation: isolate;
		display: flex;
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: inherit;
		font-size: clamp(0.8125rem, 3.8cqw, 0.9375rem);
		line-height: 1.2;
		text-align: left;
	}
	.invite[href]:hover b {
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.12em;
	}
	.wide img {
		flex: none;
		width: 41%;
		height: 100%;
		object-fit: cover;
	}
	.leaf {
		display: flex;
		flex: none;
		flex-direction: column;
		gap: 0.25rem;
		align-items: center;
		justify-content: center;
		width: 26%;
		font-weight: 650;
		letter-spacing: 0.1em;
		text-transform: uppercase;
	}
	.leaf strong {
		margin-right: 0.08em;
		font-size: clamp(2.625rem, 16cqw, 4.3125rem);
		line-height: 1;
		letter-spacing: -0.08em;
	}
	.copy {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: 0.375rem;
		justify-content: space-between;
		min-width: 0;
		padding: clamp(0.75rem, 10cqh, 1.5rem) clamp(0.75rem, 5cqw, 1.5rem);
	}
	.wide time {
		display: flex;
		flex-wrap: wrap;
		gap: 0.125rem 0.5rem;
		font-weight: 550;
		font-variant-numeric: tabular-nums;
	}
	.photo:not(.poster) time {
		flex-direction: column;
	}
	.state {
		opacity: 0.75;
	}
	.wide b {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		font-size: clamp(1rem, 5.25cqw, 1.3125rem);
		font-weight: 640;
		line-height: 1.06;
		letter-spacing: -0.035em;
		text-wrap: pretty;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 4;
		line-clamp: 4;
	}
	.photo b {
		font-size: clamp(1rem, min(7.5cqw, 16cqh), 2.25rem);
		letter-spacing: -0.05em;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.venue {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0.82;
	}
	.poster time {
		align-items: baseline;
		justify-content: space-between;
	}
	.poster:not(.photo) time {
		padding-bottom: 4cqh;
		border-bottom: 1px solid currentColor;
	}
	.poster time > span:first-child {
		font-weight: 680;
		letter-spacing: 0.035em;
		text-transform: uppercase;
	}
	.poster b {
		font:
			normal clamp(1.125rem, min(6.65cqw, 14.4cqh), 3rem) / 1.01 Georgia,
			serif;
		letter-spacing: -0.04em;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}
	.poster.photo {
		background: #171717;
		color: white;
		text-shadow: 0 1px 5px rgb(0 0 0 / 0.53);
	}
	.poster.photo img,
	.poster.photo::before {
		position: absolute;
		inset: 0;
		z-index: -2;
		width: 100%;
	}
	.poster.photo::before {
		z-index: -1;
		background:
			linear-gradient(180deg, rgb(0 0 0 / 0.66), transparent 46%, rgb(0 0 0 / 0.72)),
			linear-gradient(90deg, rgb(0 0 0 / 0.53), transparent 72%);
		content: '';
	}
	.poster.photo b {
		margin-top: auto;
		font-size: clamp(1.25rem, min(11.5cqw, 24cqh), 3.5rem);
		font-style: italic;
		line-height: 1.05;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.poster.photo .venue {
		opacity: 1;
	}
	@container invite (height < 11rem) {
		.wide b {
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.copy {
			gap: 0.25rem;
			padding-block: 0.625rem;
		}
	}
	/* Not wide: the picture or the date leaf moves above the words. */
	@container invite (aspect-ratio < 1.4) {
		.wide:not(.poster) {
			flex-direction: column;
		}
		.wide:not(.poster) img {
			width: 100%;
			height: 42%;
		}
		.leaf {
			flex-direction: row;
			gap: 0.5rem;
			width: 100%;
			height: 30%;
		}
		.leaf strong {
			font-size: clamp(1.75rem, 14cqh, 3rem);
		}
		.copy {
			padding: clamp(0.625rem, 6cqw, 1.25rem);
		}
		.photo:not(.poster) time {
			flex-direction: row;
		}
	}

	/* Ticket. */
	.ticket {
		position: relative;
		display: flex;
		gap: 5cqmin;
		align-items: center;
		height: 100%;
		padding: clamp(0.75rem, 6cqmin, 1.75rem);
		font-size: 0.8125rem;
		line-height: 1.28;
	}
	.stub {
		display: flex;
		flex: none;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		height: 88%;
		padding-right: 7cqmin;
		border-right: 1px dashed currentColor;
		font-size: clamp(0.6875rem, 8cqmin, 1.25rem);
		font-weight: 650;
		line-height: 1;
		letter-spacing: 0.11em;
		text-transform: uppercase;
	}
	.stub strong {
		margin-right: 0.08em;
		font-size: clamp(1.625rem, 36cqmin, 5.75rem);
		font-weight: 680;
		line-height: 1.06;
		letter-spacing: -0.08em;
	}
	.info {
		display: flex;
		flex-direction: column;
		gap: 0.1875rem;
		min-width: 0;
	}
	.ticket b {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		font-size: clamp(1rem, 15cqmin, 1.6875rem);
		line-height: 1.04;
		letter-spacing: -0.045em;
		text-wrap: balance;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.count {
		align-self: start;
		margin-bottom: 0.375rem;
		padding: 0.25rem 0.5625rem;
		border-radius: 99px;
		background: color-mix(in srgb, currentColor 10%, transparent);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.place,
	.time {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.place {
		margin-top: 0.3125rem;
	}
	.time {
		opacity: 0.8;
	}
	@container invite (height < 150px) {
		.ticket {
			gap: 1rem;
			padding: 0.5rem 1.125rem;
		}
		.stub {
			padding-right: 1.125rem;
			font-size: 0.6875rem;
		}
		.stub strong {
			font-size: clamp(1.5rem, 34cqh, 2.5rem);
		}
		.info {
			display: grid;
			flex: 1;
			grid-template-columns: minmax(0, 1fr) auto;
			column-gap: 0.75rem;
			align-items: center;
		}
		.ticket b {
			-webkit-line-clamp: 1;
			line-clamp: 1;
		}
		.count {
			grid-row: 1 / 3;
			grid-column: 2;
			align-self: center;
			margin: 0;
		}
		.place {
			display: none;
		}
	}
	@container invite (width < 300px) or (height >= 290px) {
		.ticket {
			flex-direction: column;
			gap: 0.375rem;
			align-items: start;
			justify-content: space-between;
			padding: clamp(0.8125rem, 7cqmin, 1.75rem) clamp(0.8125rem, 7cqmin, 1.75rem)
				max(1.25rem, 7cqmin);
		}
		.stub {
			flex-direction: row-reverse;
			gap: 0.4375rem;
			align-items: end;
			height: auto;
			padding: 0;
			border: 0;
			line-height: 1.55;
		}
		.stub strong {
			font-size: clamp(2rem, 20cqmin, 5rem);
			line-height: 1;
		}
		.info {
			width: 100%;
		}
		.count {
			position: absolute;
			top: 0.8125rem;
			right: 0.75rem;
			padding: 0.25rem 0.4375rem;
			font-size: 0.6875rem;
		}
		.ticket b {
			font-size: clamp(1.1875rem, 11cqmin, 2.625rem);
		}
		.place,
		.time {
			font-size: 0.75rem;
		}
	}
	@container invite (width < 300px) and (height < 150px) {
		.ticket {
			flex-direction: row;
			gap: 0.625rem;
			align-items: center;
			justify-content: start;
			padding: 0.375rem 0.75rem;
		}
		.stub {
			flex-direction: column;
			align-items: center;
			padding-right: 0.625rem;
			border-right: 1px dashed currentColor;
		}
		.stub strong {
			font-size: 1.5rem;
		}
		.info {
			display: flex;
			flex: 1;
			flex-direction: column;
			gap: 0.125rem;
			width: auto;
		}
		.ticket b {
			font-size: 0.9375rem;
			line-height: 1.15;
			-webkit-line-clamp: 2;
			line-clamp: 2;
		}
		.count,
		.place {
			display: none;
		}
	}
	@container invite (height >= 290px) {
		.stub {
			flex-direction: column;
			gap: 1px;
			align-items: start;
			line-height: 1;
		}
		.count {
			position: static;
			padding: 0.3125rem 0.625rem;
			font-size: 0.75rem;
		}
		.ticket b {
			-webkit-line-clamp: 3;
			line-clamp: 3;
		}
		.place,
		.time {
			font-size: 0.875rem;
		}
	}
</style>
