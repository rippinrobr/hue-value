<script lang="ts">
	import SaveStudy from '#lib/components/SaveStudy.svelte';
	import { studio } from '#lib/studio.svelte.ts';
	import { goToStep, openPanel } from '#lib/nav.ts';
	import { stepAfter } from '#lib/study-steps.ts';
	import ToneStrip from '#lib/components/ToneStrip.svelte';
	import Counter from '#lib/components/Counter.svelte';
	import TuneControls from '#lib/components/TuneControls.svelte';
	import ToneTools from '#lib/components/ToneTools.svelte';
	import { wide } from '#lib/layout.svelte.ts';
	import { saveSheet, saving } from '#lib/sheet-view.svelte.ts';

	const tones = $derived(studio.mono ? studio.settings.n : studio.settings.nColors);
	const max = $derived(studio.mono ? 9 : 12);
	const next = $derived(stepAfter(studio.settings.med, 'values'));

	function setTones(value: number) {
		studio.change(studio.mono ? { n: value } : { nColors: value });
	}
</script>

<!-- The header above names the step; the heading is for screen readers. -->
<h1 class="visually-hidden">Value study</h1>

<!-- Charcoal and graphite list each tone's tool below instead. -->
{#if !studio.drawn}<ToneStrip />{/if}
<Counter
	label={studio.mono ? 'Values' : 'Colors'}
	heading="{tones} {studio.mono ? 'values' : 'colors'}"
	note="Fewer makes a bolder study"
	value={tones}
	min={3}
	{max}
	showValue={false}
	onchange={setTones}
/>
<!-- With room to spare the adjustments sit here, and brushing happens on the big picture. -->
{#if wide.current}
	<TuneControls />
{:else}
	<button type="button" class="hand-link adjust" onclick={() => openPanel('tune')}>
		Adjust contrast and brightness
	</button>
{/if}

<!-- Charcoal and graphite end here: each tone's tool, and the sheet to save. -->
{#if studio.drawn}
	<ToneTools />
{/if}

{#if next}
	<div class="step-actions">
		<button type="button" class="button" onclick={() => goToStep(next)}>See the mixes</button>
	</div>
{:else}
	<div class="step-actions">
		<button type="button" class="button" disabled={saving.making} onclick={saveSheet}>
			{saving.making ? 'Making…' : 'Save painting sheet'}
		</button>
		<button type="button" class="hand-link set-out" onclick={() => openPanel('paints')}>
			What to set out, and tips
		</button>
		<span class="set-out"><SaveStudy /></span>
	</div>
{/if}

<style>
	.set-out {
		align-self: center;
	}

	.adjust {
		align-self: flex-start;
		margin: -8px 0;
	}
</style>
