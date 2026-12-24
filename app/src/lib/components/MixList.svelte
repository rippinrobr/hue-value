<script lang="ts">
	import {
		grayHex,
		hex,
		isToneStudy,
		mixWarning,
		mixWords,
		targetSwatch,
		zoneRecipe,
		type StudySettings,
		type Zone
	} from '#lib/engine/index.ts';

	// A study's mixes, darkest first. Tapping one picks it out and shows the rest of its recipe.
	interface Props {
		zones: Zone[];
		/** The settings the mixes were made with. */
		settings: StudySettings;
		selected: number;
		onselect: (i: number) => void;
	}
	let { zones, settings, selected, onselect }: Props = $props();

	const mono = $derived(isToneStudy(settings));
	const unit = $derived(mono ? 'Tone' : 'Color');
	const top = (zone: Zone) => (mono ? grayHex(zone.L) : targetSwatch(zone, settings));
</script>

<div class="tones" role="group" aria-label="{unit}s, darkest to lightest">
	{#each zones as zone, i (i)}
		{@const recipe = zoneRecipe(zone, settings)}
		{@const warning = mixWarning(zone, settings)}
		{@const chosen = selected === i}
		<button type="button" class="mix" aria-pressed={chosen} onclick={() => onselect(i)}>
			<span class="number" aria-hidden="true">{i + 1}</span>
			<!-- The target on top, your mix below. -->
			<span class="swatch" aria-hidden="true">
				<span style:background={top(zone)}></span>
				<span style:background={hex(zone.mix)}></span>
			</span>
			<span class="words">
				<span class="visually-hidden">{unit} {i + 1},</span>
				<span class="recipe">{recipe.main}</span>
				{#if mixWords(zone, settings)}<span class="meta">{mixWords(zone, settings)}</span>{/if}
				<span class="meta">
					Value {(zone.L / 10).toFixed(1)} · {Math.round(zone.area * 100)}% of the picture
				</span>
				{#if chosen && recipe.sub}<span class="meta">{recipe.sub}</span>{/if}
				{#if warning}<span class="warning">{warning}</span>{/if}
			</span>
		</button>
	{/each}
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

	/* Screen readers hear "Tone 2," first, from the words; on screen it's last. */
	.number {
		grid-column: 3;
		grid-row: 1;
		font-size: 0.875rem;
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
		font-size: 1.0625rem;
		font-weight: 500;
	}

	.meta {
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.warning {
		font-size: 0.875rem;
		color: var(--danger);
	}
</style>
