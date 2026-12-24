<script lang="ts">
	import { drawingMedium, grayHex, mixWarning, toneTool } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';

	// What to draw each tone with, for charcoal and graphite: the tool, then the pressure. Tap a
	// row to find it on the picture. Results and their settings always stay a matching pair.
	const settings = $derived(studio.studied);
	const medium = $derived(drawingMedium(settings));
	const zones = $derived(studio.study?.zones ?? []);
	const pressure = (p: string | null) =>
		p
			? `${p[0].toUpperCase()}${p.slice(1)} pressure`
			: 'Leave it bare, or lift with a kneaded eraser';
</script>

{#if medium}
	<section class="tools" aria-labelledby="tone-tools">
		<h2 id="tone-tools" class="visually-hidden">Draw each tone with</h2>
		{#each zones as zone, i (i)}
			{@const t = toneTool(medium, zone.L)}
			{@const warning = mixWarning(zone, settings)}
			<button
				type="button"
				class="row"
				aria-pressed={studio.selected === i}
				onclick={() => studio.select(i)}
			>
				<span class="swatch" style:background={grayHex(zone.L)}></span>
				<span class="words">
					<span class="visually-hidden"
						>Tone {i + 1}, value {(zone.L / 10).toFixed(1)}, {Math.round(zone.area * 100)}% of the
						picture:</span
					>
					<span class="tool">{t.tool.name}</span>
					<span class="pressure">{pressure(t.pressure)}</span>
					{#if warning}<span class="warning">{warning}</span>{/if}
				</span>
			</button>
		{/each}
	</section>
{/if}

<style>
	.tools {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	/* A row per tone, darkest first; the one picked out on the picture is shaded. */
	.row {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		align-items: center;
		gap: 14px;
		min-height: 54px;
		margin: 0 -12px;
		padding: 6px 12px;
		border: 0;
		border-radius: 12px;
		background: none;
		color: var(--text);
		text-align: left;
	}

	.row[aria-pressed='true'] {
		background: var(--control);
	}

	.swatch {
		width: 32px;
		height: 32px;
		border-radius: 16px;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	.tool {
		font-size: 1rem;
		font-weight: 500;
	}

	.pressure {
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.warning {
		font-size: 0.875rem;
		color: var(--danger);
	}
</style>
