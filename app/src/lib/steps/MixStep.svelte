<script lang="ts">
	import {
		BRANDS,
		grayHex,
		hex,
		mixWarning,
		darksChoice,
		requirePaint,
		studyTubes,
		targetSwatch,
		zoneRecipe
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { openPanel, startOver } from '#lib/nav.ts';
	import { saveSheet, saving } from '#lib/sheet-view.svelte.ts';
	import Choice from '#lib/components/Choice.svelte';
	import SaveStudy from '#lib/components/SaveStudy.svelte';

	// Results and their settings always stay a matching pair.
	const settings = $derived(studio.studied);
	const zones = $derived(studio.study?.zones ?? []);
	const unit = $derived(studio.studiedMono ? 'Tone' : 'Color');
	const paint = $derived(requirePaint(settings.brand, settings.pig));
	const usedPaints = $derived(
		studio.studiedMono
			? `${paint.name} and ${BRANDS[settings.brand].white}`
			: `${studyTubes(settings)
					.map((t) => t.name)
					.join(', ')} and ${BRANDS[settings.brand].white}`
	);
	const needsDarks = $derived(
		studio.studiedMono && zones.some((z) => (z.v?.near.deep ?? 0) > 0 || (z.v?.comp.deep ?? 0) > 0)
	);
	const darks = $derived(darksChoice(settings));
	const top = (zone: (typeof zones)[number]) =>
		studio.studiedMono ? grayHex(zone.L) : targetSwatch(zone, settings);
</script>

<div class="step-head">
	<h1>Your mixes</h1>
	<p class="muted">{usedPaints}</p>
</div>

<!-- A row per mix, darkest first: tap one to find it on the picture. -->
<div class="tones" role="group" aria-label="{unit}s, darkest to lightest">
	{#each zones as zone, i (i)}
		{@const recipe = zoneRecipe(zone, settings)}
		{@const warning = mixWarning(zone, settings)}
		{@const chosen = studio.selected === i}
		<button type="button" class="mix" aria-pressed={chosen} onclick={() => studio.select(i)}>
			<span class="number"><span class="visually-hidden">{unit} </span>{i + 1}</span>
			<!-- The target on top, your mix below. -->
			<span class="swatch" aria-hidden="true">
				<span style:background={top(zone)}></span>
				<span style:background={hex(zone.mix)}></span>
			</span>
			<span class="words">
				<span class="recipe">{recipe.main}</span>
				<span class="meta">
					Value {(zone.L / 10).toFixed(1)} · {Math.round(zone.area * 100)}% of the picture
				</span>
				{#if chosen && recipe.sub}<span class="meta">{recipe.sub}</span>{/if}
				{#if warning}<span class="warning">{warning}</span>{/if}
			</span>
		</button>
	{/each}
</div>

{#if needsDarks}
	<Choice
		label="Darkest with"
		options={darks.options}
		value={studio.settings.darks}
		onchange={(d) => studio.change({ darks: d })}
	/>
	<p class="hand-note darks">{darks.note}</p>
{/if}

<p class="hand-note">
	Tap a mix to see where it goes on the picture. Test each one on a card first. Each swatch is the {studio.studiedMono
		? 'target value'
		: 'photo color'} on top and your mix below; ratios are estimates, by volume.
</p>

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
	.tones {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	/* A row per mix; the one picked out on the picture is shaded. */
	.mix {
		display: grid;
		grid-template-columns: 40px minmax(0, 1fr) auto;
		align-items: center;
		gap: 14px;
		min-height: 64px;
		margin: 0 -12px;
		padding: 8px 12px;
		border: 0;
		border-radius: 12px;
		background: none;
		color: var(--text);
		text-align: left;
	}

	.mix[aria-pressed='true'] {
		background: var(--control);
	}

	/* First for screen readers ("Tone 2, …"), last on screen. */
	.number {
		grid-column: 3;
		grid-row: 1;
		font-size: 14px;
		color: var(--text-secondary);
	}

	.swatch {
		grid-column: 1;
		grid-row: 1;
		display: flex;
		flex-direction: column;
		width: 40px;
		height: 40px;
		overflow: hidden;
		border-radius: 20px;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.swatch span {
		flex: 1;
	}

	.words {
		grid-column: 2;
		grid-row: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.recipe {
		font-size: 17px;
		font-weight: 500;
	}

	.meta {
		font-size: 14px;
		color: var(--text-secondary);
	}

	.warning {
		font-size: 14px;
		color: var(--danger);
	}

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
