<script lang="ts">
	import { hex } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';

	const zones = $derived(studio.study?.zones ?? []);
	const unit = $derived(studio.studiedMono ? 'Tone' : 'Color');
</script>

<div class="strip" role="group" aria-label="{unit} scale, darkest to lightest">
	{#each zones as zone, i (i)}
		<button
			type="button"
			aria-label="{unit} {i + 1}"
			aria-pressed={studio.selected === i}
			style:background={hex(zone.mix)}
			style:color={zone.L > 55 ? '#111' : '#f2f2f2'}
			onclick={() => studio.select(i)}
		>
			{i + 1}
		</button>
	{/each}
</div>

<style>
	/* Separate swatches in an outlined box, like a value scale drawn in a notebook. */
	.strip {
		display: flex;
		gap: 6px;
		min-height: 52px;
		margin: 4px;
		outline: var(--fn-button-outline) solid var(--text);
		outline-offset: 4px;
	}

	button {
		flex: 1;
		min-width: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		box-shadow: inset 0 0 0 1px var(--fn-dab-ring);
		font-family: var(--font-hand);
		font-size: 16px;
		font-weight: 700;
	}

	button[aria-pressed='true'] {
		box-shadow:
			inset 0 0 0 3px var(--accent),
			inset 0 0 0 5px var(--surface);
	}
</style>
