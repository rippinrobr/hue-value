<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRANDS, type BrandId } from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import { pigments, tube, tubeColor } from '#lib/tubes.ts';
	import Overlay from '#lib/components/Overlay.svelte';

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

<Overlay title="My palettes" close="close" onclose={close}>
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
						{#if palettes.isPending(p.id)}<span class="unsent">not sent yet</span>{/if}
						<span class="count">
							{p.kind === 'monochrome' ? 'one color' : `${p.tubes.length} tubes`}
						</span>
					</span>
					<span class="muted small">{BRANDS[p.line as BrandId]?.brand ?? p.line}</span>
					<span class="tubes">
						{#each p.tubes as t (t.item)}
							{@const paint = tube(p.line, t.item)}
							<span class="tube" title={t.name}>
								{#if paint}<span class="dab" style:background={tubeColor(paint)}></span>{/if}
								<span class="codes">{pigments(t.code)}</span>
								{#if t.role !== 'main'}<span class="role">{t.role}</span>{/if}
							</span>
						{/each}
					</span>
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

	/* Made or changed offline, and not on the account yet. */
	.unsent {
		margin-left: auto;
		font-family: var(--font-hand);
		font-size: 14px;
		color: var(--accent);
	}

	.count,
	.codes,
	.role {
		font-family: var(--font-hand);
		font-size: 15px;
	}

	.count,
	.role {
		color: var(--text-secondary);
	}

	.small {
		font-size: 13px;
	}

	.tubes {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
	}

	.tube {
		display: flex;
		align-items: center;
		gap: 6px;
	}
</style>
