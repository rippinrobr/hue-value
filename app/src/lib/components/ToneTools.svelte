<script lang="ts">
	import { grayHex, mixWarning, zoneRecipe } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';

	// What to draw each tone with, for charcoal and graphite: tap a row to find it on the
	// picture. Results and their settings always stay a matching pair.
	const settings = $derived(studio.studied);
	const zones = $derived(studio.study?.zones ?? []);
	const position = (i: number) =>
		i === 0 ? ' · darkest' : i === zones.length - 1 ? ' · lightest' : '';
</script>

<section class="tools" aria-labelledby="tone-tools">
	<h2 id="tone-tools" class="caption">draw each tone with</h2>
	<div class="card list">
		{#each zones as zone, i (i)}
			{@const tool = zoneRecipe(zone, settings)}
			{@const warning = mixWarning(zone, settings)}
			<button
				type="button"
				class="row"
				class:selected={studio.selected === i}
				aria-pressed={studio.selected === i}
				onclick={() => studio.select(i)}
			>
				<span class="swatch" style:background={grayHex(zone.L)}></span>
				<span class="words">
					<span class="meta">
						Tone {i + 1}{position(i)} · value {(zone.L / 10).toFixed(1)} · {Math.round(
							zone.area * 100
						)}% of picture
					</span>
					<span class="tool">{tool.main}</span>
					{#if warning}<span class="warning">{warning}</span>{/if}
				</span>
			</button>
		{/each}
	</div>
</section>

<style>
	.tools {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.caption {
		font-family: var(--font-hand);
		font-size: 17px;
		font-weight: 400;
		color: var(--text-secondary);
	}

	.list {
		display: flex;
		flex-direction: column;
		padding: 4px 14px;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 64px;
		padding: 8px 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		text-align: left;
	}

	.row:last-child {
		border-bottom: 0;
	}

	.row.selected .meta {
		color: var(--accent);
	}

	/* The tone as a smudge of the drawing tool. */
	.swatch {
		flex: none;
		width: 48px;
		height: 36px;
		border-radius: 46% 54% 42% 58% / 55% 45% 55% 45%;
		box-shadow: inset 0 0 0 1px var(--fn-dab-ring);
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	.meta {
		font-size: 14px;
		font-weight: 600;
	}

	.tool {
		font-family: var(--font-hand);
		font-size: 18px;
		line-height: 1.25;
	}

	.warning {
		color: var(--danger);
		font-size: 14px;
	}
</style>
