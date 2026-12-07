<script lang="ts">
	import { BRANDS, requirePaint, studyMedium, studyPalette } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { goToStep, openPanel, startOver } from '#lib/nav.ts';
	import { stepAfter, stepBefore } from '#lib/study-steps.ts';
	import ToneStrip from '#lib/components/ToneStrip.svelte';
	import Counter from '#lib/components/Counter.svelte';
	import TuneControls from '#lib/components/TuneControls.svelte';
	import ToneTools from '#lib/components/ToneTools.svelte';
	import { wide } from '#lib/layout.svelte.ts';

	const tones = $derived(studio.mono ? studio.settings.n : studio.settings.nColors);
	const max = $derived(studio.mono ? 9 : 12);
	const settings = $derived(studio.settings);
	// What the study is made with, under the title: "French Ultramarine + white", a saved
	// one-color palette's name, or "Charcoal".
	const paints = $derived(
		studio.drawn
			? studyMedium(settings).label
			: settings.palette === 'mono'
				? settings.saved
					? `${settings.saved.name} · ${BRANDS[settings.brand].brand}`
					: `${requirePaint(settings.brand, settings.pig).name} + white`
				: `${studyPalette(settings).name} · ${BRANDS[settings.brand].brand}`
	);

	const back = $derived(stepBefore(studio.settings.med, 'values'));
	const next = $derived(stepAfter(studio.settings.med, 'values'));

	function setTones(value: number) {
		studio.change(studio.mono ? { n: value } : { nColors: value });
	}
</script>

<div class="step-head title-row">
	<h1>Value study</h1>
	<p class="muted">{paints}</p>
</div>

<div class="scale">
	<span class="caption">{studio.mono ? 'value scale, dark to light' : 'colors, dark to light'}</span
	>
	<ToneStrip />
</div>
<Counter
	label={studio.mono ? 'Tones' : 'Colors'}
	heading={studio.mono ? 'How many values?' : 'How many colors?'}
	note="fewer = bolder study"
	value={tones}
	min={3}
	{max}
	onchange={setTones}
/>
<!-- With room to spare the adjustments sit here, and brushing happens on the big picture. -->
{#if wide.current}
	<TuneControls />
{:else}
	<button type="button" class="hand-link adjust" onclick={() => openPanel('tune')}>
		adjust contrast &amp; brightness →
	</button>
{/if}

<!-- Charcoal and graphite end here: each tone's tool, and what to set out. -->
{#if studio.drawn}
	<ToneTools />
	<button type="button" class="hand-link adjust" onclick={() => openPanel('paints')}>
		what to set out, and tips →
	</button>
{/if}

<div class="step-actions">
	<div class="pair">
		<button
			type="button"
			class="button soft back"
			onclick={() => (back ? goToStep(back) : startOver())}>Back</button
		>
		{#if next}
			<button type="button" class="button grow" onclick={() => goToStep(next)}>
				Write down the mixes
			</button>
		{/if}
	</div>
</div>

<style>
	.title-row {
		flex-direction: row;
		align-items: baseline;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 4px 12px;
	}

	.title-row .muted {
		font-size: 14px;
	}

	.scale {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.caption {
		font-family: var(--font-hand);
		font-size: 17px;
		color: var(--text-secondary);
	}

	.adjust {
		justify-content: flex-start;
		color: var(--accent);
	}
</style>
