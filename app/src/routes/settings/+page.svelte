<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		BRANDS,
		LINE_IDS,
		MEDIA,
		MEDIUM_OPTIONS,
		lineOptions,
		type BrandId,
		type Medium
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import Toggle from '#lib/components/Toggle.svelte';

	let cameFromApp = $state(false);

	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});

	// Every line, grouped by its medium in catalog order, to tick the ones to see.
	const groups = LINE_IDS.reduce<{ medium: Medium; lines: BrandId[] }[]>((out, id) => {
		const medium = BRANDS[id].medium;
		const group = out.find((g) => g.medium === medium);
		if (group) group.lines.push(id);
		else out.push({ medium, lines: [id] });
		return out;
	}, []);
	const shown = (id: BrandId) => !studio.hiddenLines.includes(id);
	/** A medium's last shown line can't be hidden. */
	const last = (id: BrandId, lines: BrandId[]) => shown(id) && lines.filter(shown).length === 1;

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
			options={lineOptions(studio.defaultMedium, studio.hiddenLines)}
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
		<section class="lines" aria-labelledby="lines-heading">
			<h2 id="lines-heading">Lines you see</h2>
			<p class="note">
				Turn off the lines you don’t paint with. They leave the brand lists and searches.
			</p>
			{#each groups as group (group.medium)}
				<fieldset>
					<legend>{MEDIA[group.medium].label}</legend>
					{#each group.lines as id (id)}
						<Toggle
							compact
							label={BRANDS[id].brand}
							checked={shown(id)}
							disabled={last(id, group.lines)}
							onchange={(on) => studio.setLineShown(id, on)}
						/>
					{/each}
				</fieldset>
			{/each}
		</section>
	</div>
	<p class="saved">Saved on this device. Signed in, your settings follow you.</p>
</Overlay>

<style>
	.settings {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.lines h2 {
		margin: 8px 0 0;
		font-size: 1.0625rem;
		font-weight: 600;
	}

	.note {
		margin: 4px 0 8px;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	fieldset {
		margin: 0;
		padding: 16px 0 0;
		border: 0;
	}

	legend {
		padding: 0;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.saved {
		margin: auto 0 0;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}
</style>
