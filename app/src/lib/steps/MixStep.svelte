<script lang="ts">
	import { darkenerNote, darksChoice, paintsUsed } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { openPanel, startOver } from '#lib/nav.ts';
	import { saveSheet, saving } from '#lib/sheet-view.svelte.ts';
	import Choice from '#lib/components/Choice.svelte';
	import SaveStudy from '#lib/components/SaveStudy.svelte';
	import MixList from '#lib/components/MixList.svelte';

	// Results and their settings always stay a matching pair.
	const settings = $derived(studio.studied);
	const zones = $derived(studio.study?.zones ?? []);
	const usedPaints = $derived(paintsUsed(settings));
	const needsDarks = $derived(
		studio.studiedMono && zones.some((z) => (z.v?.near.deep ?? 0) > 0 || (z.v?.comp.deep ?? 0) > 0)
	);
	const darks = $derived(darksChoice(settings));
	const darkener = $derived(darkenerNote(zones, settings));
</script>

<div class="step-head">
	<h1>Your mixes</h1>
	<p class="muted">{usedPaints}</p>
	{#if darkener}<p class="muted">{darkener}</p>{/if}
</div>

<p class="hand-note">
	Each swatch is the {studio.studiedMono ? 'target value' : 'photo color'} on top and your mix below.
	Tap a mix to see where it goes on the picture.
</p>

<!-- A row per mix, darkest first: tap one to find it on the picture. -->
<MixList {zones} {settings} selected={studio.selected} onselect={(i) => studio.select(i)} />

{#if needsDarks}
	<Choice
		label="Darkest with"
		options={darks.options}
		value={studio.settings.darks}
		onchange={(d) => studio.change({ darks: d })}
	/>
	<p class="hand-note darks">{darks.note}</p>
{/if}

<p class="hand-note">Test each mix on a card first. Ratios are estimates, by volume.</p>

<div class="step-actions">
	<button type="button" class="button" disabled={saving.making} onclick={saveSheet}>
		{saving.making ? 'Making…' : 'Save painting sheet'}
	</button>
	<div class="links">
		<button type="button" class="hand-link" onclick={() => openPanel('paints')}>
			Paints to set out
		</button>
		<SaveStudy />
		<button type="button" class="hand-link" onclick={startOver}>New study</button>
	</div>
</div>

<style>
	.darks {
		margin-top: -12px;
	}

	.links {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 4px 28px;
	}
</style>
