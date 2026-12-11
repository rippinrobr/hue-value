<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { MEDIUM_OPTIONS } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import Toggle from '#lib/components/Toggle.svelte';

	let cameFromApp = $state(false);

	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});

	// Opened directly from a link there is nothing to go back to.
	function close() {
		if (cameFromApp) history.back();
		else goto(resolve('/'));
	}
</script>

<svelte:head>
	<title>Settings · Hue &amp; Value</title>
</svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && close()} />

<Overlay title="Settings" close="Done" onclose={close}>
	<div class="settings">
		<Choice
			label="New studies start in"
			options={MEDIUM_OPTIONS}
			value={studio.defaultMedium}
			onchange={(medium) => studio.setMedium(medium)}
		/>
		<Choice
			label="Brand"
			options={[
				{ id: 'artisan', label: 'W&N Artisan' },
				{ id: 'cobra', label: 'Cobra' }
			]}
			value={studio.defaultBrand}
			onchange={(brand) => studio.setBrand(brand)}
		/>
		<Choice
			label="Appearance"
			options={[
				{ id: 'system', label: 'Match device' },
				{ id: 'light', label: 'Light' },
				{ id: 'dark', label: 'Dark' }
			]}
			value={studio.appearance}
			onchange={(appearance) => studio.setAppearance(appearance)}
		/>
		<Toggle
			label="Remember my palette"
			note="Go straight to your values."
			checked={studio.remember}
			onchange={(on) => studio.setRemember(on)}
		/>
	</div>
	<p class="saved">Saved on this device. Signed in, your settings follow you.</p>
</Overlay>

<style>
	.settings {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.saved {
		margin: auto 0 0;
		font-size: 14px;
		color: var(--text-secondary);
	}
</style>
