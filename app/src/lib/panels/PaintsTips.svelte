<script lang="ts">
	import { isValueOnly, paintList, workingTips, zoneRecipe } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import { closePanel } from '#lib/nav.ts';

	const zones = $derived(studio.study?.zones ?? []);
	// Charcoal and graphite: tools to set out, and each says which tones it draws.
	const drawn = $derived(isValueOnly(studio.studied));
	const paints = $derived(paintList(zones, studio.studied));
	const tips = $derived(workingTips(studio.studied, studio.painted));
	const recipes = $derived(
		zones.map((z) => {
			const r = zoneRecipe(z, studio.studied);
			return `${r.main} ${r.sub ?? ''}`.toLowerCase();
		})
	);

	/** "all 5" or "2 of 5": how many of the mixes use this paint. Nothing for the medium. */
	function uses(name: string) {
		const words = name.toLowerCase();
		const key = /white/.test(words) ? 'white' : words;
		const n = recipes.filter((r) => r.includes(key)).length;
		if (!n) return '';
		return n === recipes.length ? `all ${n}` : `${n} of ${recipes.length}`;
	}
</script>

<Overlay title={drawn ? 'Before you draw' : 'Before you paint'}>
	<h2>{drawn ? 'Set out' : 'Set out on the palette'}</h2>
	<ul class="card">
		{#each paints as paint (paint.name)}
			{@const count = drawn || paint.chip === 'transparent' ? '' : uses(paint.name)}
			<li>
				<span class="dab" class:empty={paint.chip === 'transparent'} style:background={paint.chip}
				></span>
				<span class="words">
					<span class="name">{paint.name}</span>
					<span class="desc">{paint.desc}</span>
				</span>
				{#if count}<span class="count">{count}</span>{/if}
			</li>
		{/each}
	</ul>
	<h2>Working tips</h2>
	<ol>
		{#each tips as tip, i (tip)}
			<li><span class="number" aria-hidden="true">{i + 1}.</span>{tip}</li>
		{/each}
	</ol>
	<button type="button" class="button back" onclick={closePanel}
		>{drawn ? 'Back to the values' : 'Back to my mixing notes'}</button
	>
</Overlay>

<style>
	h2 {
		margin-top: 4px;
		font-size: 15px;
	}

	ul,
	ol {
		display: flex;
		flex-direction: column;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ul {
		padding: 4px 14px;
	}

	ul li {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 64px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}

	ul li:last-child {
		border-bottom: 0;
	}

	.dab {
		width: 40px;
		height: 32px;
	}

	.dab.empty {
		border: 1.5px dashed var(--text-secondary);
		border-radius: 50%;
	}

	.words {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.name {
		font-size: 15px;
		font-weight: 600;
	}

	.desc {
		font-family: var(--font-hand);
		font-size: 15px;
		line-height: 1.3;
		color: var(--text-secondary);
	}

	.count {
		flex: none;
		font-family: var(--font-hand);
		font-size: 17px;
		font-weight: 700;
		color: var(--accent);
	}

	ol {
		gap: 8px;
		font-size: 14px;
		line-height: 1.45;
	}

	ol li {
		display: grid;
		grid-template-columns: 26px 1fr;
		gap: 6px;
	}

	.back {
		margin-top: 8px;
	}

	.number {
		font-family: var(--font-hand);
		font-size: 20px;
		font-weight: 700;
		line-height: 1;
		color: var(--accent);
	}
</style>
