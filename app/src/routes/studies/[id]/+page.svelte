<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { paintsUsed } from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import { savedStudies } from '#lib/saved-studies.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import MixList from '#lib/components/MixList.svelte';

	// A study saved on another device. Its photo stays there, so this shows what the account
	// holds: the palette and the mixes, as they were saved.
	let openedInApp = $state(false);
	afterNavigate(({ type }) => {
		openedInApp = type !== 'enter';
	});
	const close = () => (openedInApp ? history.back() : goto(resolve('/')));

	const id = $derived(page.params.id ?? '');
	const study = $derived(savedStudies.record(id));
	let looked = $state(false);
	let selected = $state(-1);

	onMount(async () => {
		if (!savedStudies.record(id)) await savedStudies.sync();
		looked = true;
	});

	const when = (iso: string) =>
		new Date(iso).toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			year: 'numeric'
		});

	async function remove() {
		if (!study) return;
		if (!confirm(`Delete “${study.name}” from your account? Its mixes go from every device.`)) {
			return;
		}
		await savedStudies.remove(study.id);
		close();
	}
</script>

<svelte:head>
	<title>{study?.name ?? 'Saved study'} · Hue &amp; Value</title>
</svelte:head>

<Overlay title={study?.name ?? 'Saved study'} close="Close" onclose={close}>
	{#if study}
		<p class="muted small">{study.title} · saved {when(study.savedAt)}</p>
		<h2>Your mixes</h2>
		{#if paintsUsed(study.studied)}<p class="muted">{paintsUsed(study.studied)}</p>{/if}
		<MixList
			zones={study.zones}
			settings={study.studied}
			{selected}
			onselect={(i) => (selected = selected === i ? -1 : i)}
		/>
		<p class="hand-note">
			The photo for this study is on the device that saved it. Open the study there to see where
			each mix goes, or to change it.
		</p>
		<div class="end">
			<button type="button" class="hand-link" onclick={remove}>Delete study</button>
		</div>
	{:else if !account.signedIn}
		<p class="muted">Sign in to see the studies saved with your account.</p>
		<div class="end"><a class="button" href={resolve('/account')}>Sign in</a></div>
	{:else if looked}
		<p class="muted">
			This study isn’t in your account. It may have been deleted on another device.
		</p>
	{:else}
		<p class="muted">Loading…</p>
	{/if}
</Overlay>

<style>
	h2 {
		margin: 8px 0 0;
		font-size: 20px;
	}

	.end {
		display: flex;
		justify-content: center;
	}
</style>
