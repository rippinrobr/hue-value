<script lang="ts">
	import { isValueOnly, paintList, workingTips, zoneRecipe } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';

	const zones = $derived(studio.study?.zones ?? []);
	// Charcoal and graphite: tools to set out, and each says which tones it draws.
	const drawn = $derived(isValueOnly(studio.studied));
	const paints = $derived(paintList(zones, studio.studied));
	const tips = $derived(workingTips(studio.studied, studio.painted));
	// Each mix's recipe, to find which paints it uses. Only the recipe itself: a note under it
	// can name a paint it leaves out ("No white").
	const recipes = $derived(zones.map((z) => zoneRecipe(z, studio.studied).main.toLowerCase()));

	/** Which mixes use a paint: "In all 5 mixes", "Only for the darkest", "In 2 of 5". Nothing
	 * for the medium. */
	function uses(label: string) {
		const words = label.toLowerCase();
		const white = /white/.test(words);
		const key = white ? 'white' : words;
		const using = recipes.flatMap((r, i) => (r.includes(key) ? [i] : []));
		const n = using.length;
		const all = recipes.length;
		if (!n) return '';
		if (n === all) return `In all ${n} mixes`;
		if (n === 1 && using[0] === 0) return 'Only for the darkest';
		if (n === 1 && using[0] === all - 1) return 'Only for the lightest';
		return `In ${n} of ${all}${white && n > all / 2 ? ', so set out plenty' : ''}`;
	}
</script>

<Overlay title={drawn ? 'Before you draw' : 'Before you paint'}>
	<h2 class="visually-hidden">Set out</h2>
	<ul>
		{#each paints as paint (paint.name)}
			{@const count = paint.label ? uses(paint.label) : ''}
			<li>
				<span class="dot" class:empty={paint.chip === 'transparent'} style:background={paint.chip}
				></span>
				<span class="words">
					<span class="name">{paint.label ?? paint.name}</span>
					<span class="desc">{count || paint.desc}</span>
				</span>
			</li>
		{/each}
	</ul>
	<section class="tips">
		<h2>Tips</h2>
		{#each tips as tip (tip)}
			<p>{tip}</p>
		{/each}
	</section>
</Overlay>

<style>
	ul {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 32px minmax(0, 1fr);
		align-items: center;
		gap: 14px;
	}

	.dot {
		width: 32px;
		height: 32px;
		border-radius: 16px;
		/* An edge that shows on either page, for white and the darkest paints. */
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 18%, transparent);
	}

	.dot.empty {
		box-shadow: none;
		border: 1.5px dashed var(--text-secondary);
	}

	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.name {
		font-size: 16px;
		font-weight: 500;
	}

	.desc {
		font-size: 14px;
		line-height: 1.4;
		color: var(--text-secondary);
	}

	.tips {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: 8px;
	}

	.tips h2 {
		font-size: 15px;
		font-weight: 600;
	}

	.tips p {
		font-size: 16px;
		line-height: 1.5;
	}
</style>
