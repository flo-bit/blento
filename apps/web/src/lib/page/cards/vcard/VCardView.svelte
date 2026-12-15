<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { Icon, Modal } from '@atmo-dev/kit';
	import { Download, Mail, Phone, Globe, QrCode } from '@sketchyicons/svelte';
	import QRCodeDisplay from '../../components/QRCodeDisplay.svelte';
	import type { CardData } from '../../context.ts';
	import { lookOf } from '../../look.ts';
	import { safeHref } from '../../safe.ts';
	import { contactOf, qrBytes } from './contact.ts';

	let { data }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const source = $derived(typeof settings.vcard === 'string' ? settings.vcard : '');
	const contact = $derived(contactOf(source));
	const name = $derived(
		(typeof settings.displayName === 'string' && settings.displayName.trim()) ||
			contact.name ||
			contact.org ||
			'Contact'
	);
	const subtitle = $derived(
		[contact.title, contact.org !== name && contact.org].filter(Boolean).join(' · ')
	);
	const initials = $derived(
		name
			.split(/\s+/)
			.slice(0, 2)
			.map((part: string) => Array.from(part)[0])
			.join('')
			.toUpperCase()
	);
	const look = $derived(lookOf(settings, 'vcard'));
	let showQR = $state(false);
</script>

{#snippet save()}
	<!-- eslint-disable page/safe-attributes -- fixed vCard MIME type and encoded payload, not a navigation URL -->
	<a
		class="save"
		download="contact.vcf"
		href={`data:text/vcard;charset=utf-8,${encodeURIComponent(source)}`}
	>
		<Icon img={Download} size={16} /> <span>Save contact</span>
	</a>
	<!-- eslint-enable page/safe-attributes -->
{/snippet}

<div class="contact" data-look={look}>
	<div class="layout">
		<div class="identity">
			<div class="initials" aria-hidden="true">{initials}</div>
			<div class="min-w-0">
				<div class="name truncate" title={name}>{name}</div>
				{#if subtitle}<div class="truncate text-xs opacity-75" title={subtitle}>
						{subtitle}
					</div>{/if}
			</div>
		</div>
		{#if contact.actions.length}
			<div class="details">
				{#each contact.actions as action (action.kind)}
					<a
						href={safeHref(action.href)}
						title={action.label}
						target={action.kind === 'URL' ? '_blank' : undefined}
						rel="noopener noreferrer"
					>
						<Icon img={{ EMAIL: Mail, TEL: Phone, URL: Globe }[action.kind]} size={16} />
						<span class="truncate">{action.label}</span>
					</a>
				{/each}
			</div>
		{/if}
		{#if contact.available}
			<div class="actions">
				{@render save()}
				<button
					type="button"
					title="Show QR code"
					aria-label="Show QR code"
					onclick={() => (showQR = true)}
				>
					<Icon img={QrCode} size={20} />
				</button>
			</div>
		{:else}
			<p class="text-xs opacity-75">No contact details</p>
		{/if}
	</div>
</div>

{#if showQR}
	{@const bytes = qrBytes(source)}
	<Modal bind:open={showQR} title="Save contact" class="max-w-sm">
		<div class="flex flex-col items-center gap-3 text-center">
			<p class="max-w-full font-semibold wrap-anywhere">{name}</p>
			{#if bytes}
				<div class="rounded-xl bg-white p-2">
					<QRCodeDisplay url={bytes} iconColor="#111111" class="size-[min(68vw,280px)]" />
				</div>
				<p class="text-sm">Scan to add this contact.</p>
			{:else}
				<p class="text-sm">This contact is too large for a QR code.</p>
			{/if}
			{@render save()}
		</div>
	</Modal>
{/if}

<style>
	.contact {
		container-type: size;
		height: 100%;
		overflow: auto;
	}
	.layout {
		display: flex;
		flex-direction: column;
		justify-content: space-evenly;
		gap: 8px;
		padding: clamp(10px, 6cqmin, 24px);
		min-height: 100%;
	}
	.identity,
	.actions,
	.details a,
	.save,
	button {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}
	.initials {
		display: none;
		align-items: center;
		justify-content: center;
		flex: none;
		width: clamp(36px, 19cqmin, 68px);
		aspect-ratio: 1;
		border-radius: 50%;
		font-weight: 600;
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	.name {
		font-size: clamp(16px, 9cqmin, 26px);
		font-weight: 650;
		line-height: 1.3;
		letter-spacing: -0.025em;
	}
	.details {
		min-width: 0;
	}
	.details a {
		font-size: 13px;
		min-height: 34px;
	}
	.details a:hover {
		text-decoration: underline;
	}
	.actions {
		gap: 6px;
	}
	.save,
	button {
		cursor: pointer;
		justify-content: center;
		font-size: 13px;
		font-weight: 600;
		min-height: 38px;
		border-radius: 12px;
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	.save {
		padding: 0 12px;
		flex: auto;
		white-space: nowrap;
	}
	button {
		width: 38px;
		flex: none;
	}
	.save:hover,
	button:hover {
		background: color-mix(in srgb, currentColor 17%, transparent);
	}
	[data-look='portrait'] .identity {
		justify-content: center;
		text-align: center;
	}
	@container (height >= 225px) or (width >= 430px) {
		.initials {
			display: flex;
		}
	}
	@container (height >= 280px) {
		.contact:not([data-look='split']) .identity {
			flex-direction: column;
			text-align: center;
		}
		.initials {
			width: clamp(48px, 24cqmin, 80px);
			font-size: 20px;
		}
		.identity > div {
			max-width: 100%;
		}
	}
	@container (width >= 310px) and (height < 280px) {
		.contact:not([data-look='portrait']) .layout:has(.details) {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-content: center;
			column-gap: 12px;
		}
		.contact:not([data-look='portrait']) .details {
			grid-column: 2;
			grid-row: 1 / 3;
			align-self: center;
		}
	}
	@container (height < 225px) {
		.details {
			display: flex;
			gap: 6px;
		}
		.details a {
			justify-content: center;
			flex: 1;
			min-height: 32px;
			border-radius: 8px;
		}
		.details span {
			position: absolute;
			width: 1px;
			height: 1px;
			clip-path: inset(50%);
		}
		@container (width >= 310px) {
			.contact:not([data-look='portrait']) .details {
				display: block;
			}
			.contact:not([data-look='portrait']) .details a {
				justify-content: start;
			}
			.contact:not([data-look='portrait']) .details span {
				position: static;
				width: auto;
				height: auto;
				clip-path: none;
			}
		}
	}
	@container (width < 205px) or ((width >= 310px) and (width < 425px)) {
		.save {
			font-size: 12px;
			padding: 0 5px;
		}
		.save :global(svg) {
			display: none;
		}
	}
	@container (width < 154px) or ((width >= 310px) and (width < 342px)) {
		.save span {
			position: absolute;
			width: 1px;
			height: 1px;
			clip-path: inset(50%);
		}
		.save :global(svg) {
			display: block;
		}
	}
</style>
