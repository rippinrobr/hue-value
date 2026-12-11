<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRANDS, type BrandId } from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import PaletteTubes from '#lib/components/PaletteTubes.svelte';

	let cameFromApp = $state(false);
	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});
	const close = () => (cameFromApp ? history.back() : goto(resolve('/')));

	onMount(() => {
		palettes.load();
	});
</script>

<svelte:head>
	<title>My palettes · Hue &amp; Value</title>
</svelte:head>

<Overlay title="My palettes" close="Close" onclose={close}>
	<a class="hand-link left" href={resolve('/palettes/public')}>browse palettes others share →</a>
	{#if !account.signedIn}
		<div class="card note">
			<p>Sign in to save your own palettes and use them on every device.</p>
		</div>
		<a class="button" href={resolve('/account')}>Sign in</a>
	{:else}
		{#if palettes.message}<p class="message" role="alert">{palettes.message}</p>{/if}
		{#if palettes.pending}
			<p class="hand-note" role="status">
				saved on this device: {palettes.pending === 1
					? 'one change goes'
					: `${palettes.pending} changes go`}
				to your account when Hue &amp; Value can be reached
			</p>
		{/if}
		{#if palettes.loaded && !palettes.list.length}
			<p class="hand-note">no palettes yet: make one from the tubes you own</p>
		{/if}
		<div class="list">
			{#each palettes.list as p (p.id)}
				<a class="card palette" href={resolve('/palettes/[id]', { id: p.id })}>
					<span class="title">
						<span class="name">{p.name}</span>
						{#if palettes.isPending(p.id)}
							<span class="unsent">not sent yet</span>
						{:else if p.isPublic}
							<span class="shared">shared</span>
						{/if}
						<span class="count">
							{p.kind === 'monochrome' ? 'one color' : `${p.tubes.length} tubes`}
						</span>
					</span>
					<span class="muted small">{BRANDS[p.line as BrandId]?.brand ?? p.line}</span>
					<PaletteTubes line={p.line} tubes={p.tubes} />
				</a>
			{/each}
		</div>
		<a class="button" href={resolve('/palettes/[id]', { id: 'new' })}>New palette</a>
	{/if}
</Overlay>

<style>
	.note {
		padding: 14px 16px;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.palette {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px 14px 12px;
		color: var(--text);
		text-decoration: none;
	}

	.title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.name {
		font-size: 16px;
		font-weight: 600;
	}

	/* Made or changed offline, and not on the account yet; or shared with everyone. */
	.unsent,
	.shared {
		margin-left: auto;
		font-family: var(--font-hand);
		font-size: 14px;
		color: var(--accent);
	}

	.count {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}

	.left {
		align-self: flex-start;
	}

	.small {
		font-size: 13px;
	}
</style>
