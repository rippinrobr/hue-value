<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import Choice from '#lib/components/Choice.svelte';

	// The Values panel already shows contrast, so it can leave it out here.
	let { contrast = true }: { contrast?: boolean } = $props();

	const settings = $derived(studio.settings);

	// Brushing stops when these controls go away.
	$effect(() => () => {
		studio.brushing = false;
	});
</script>

{#if studio.mono}
	<Choice
		label="How tones are chosen"
		options={[
			{ id: 'fit', label: 'Fit the photo' },
			{ id: 'even', label: 'Even steps' }
		]}
		value={settings.mode}
		onchange={(mode) => studio.change({ mode })}
	/>
{/if}
{#if contrast}
	<Choice
		label="Contrast"
		options={[
			{ id: 'soft', label: 'Soft' },
			{ id: 'natural', label: 'Natural' },
			{ id: 'punchy', label: 'Punchy' },
			{ id: 'bold', label: 'Bold' }
		]}
		value={settings.contrast}
		onchange={(contrast) => studio.change({ contrast })}
	/>
{/if}
<Choice
	label="Overall brightness"
	options={[
		{ id: 'darker', label: 'Darker' },
		{ id: 'natural', label: 'Natural' },
		{ id: 'brighter', label: 'Brighter' }
	]}
	value={settings.key}
	onchange={(key) => studio.change({ key })}
/>
<div class="card brighten">
	<div class="heading">
		<span class="label">Brighten one area</span>
		<button
			type="button"
			class="button small toggle"
			class:soft={!studio.brushing}
			aria-pressed={studio.brushing}
			onclick={() => (studio.brushing = !studio.brushing)}
		>
			{studio.brushing ? 'Painting…' : 'Paint on picture'}
		</button>
	</div>
	{#if studio.brushing}
		<p class="hand-note">rub over the bit you want brighter</p>
	{:else if !studio.painted}
		<p class="hand-note">paint an area first, then set how much brighter it gets</p>
	{/if}
	<!-- How much only lifts the painted area, so it waits until there is one. -->
	<label class="slider" class:waiting={!studio.painted}>
		How much
		<input
			type="range"
			min="0"
			max="20"
			disabled={!studio.painted}
			value={settings.lift}
			oninput={(event) => (settings.lift = +event.currentTarget.value)}
			onchange={() => studio.refresh()}
		/>
		<output>{settings.lift}</output>
	</label>
	<label class="slider">
		Brush size
		<input type="range" min="8" max="80" bind:value={studio.brushSize} />
		<output>{studio.brushSize}</output>
	</label>
	{#if studio.painted}
		<button type="button" class="button soft small" onclick={() => studio.clearMask()}>
			Clear brightened area
		</button>
	{/if}
</div>

<style>
	.brighten {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 12px 14px;
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.slider {
		display: grid;
		grid-template-columns: 88px minmax(0, 1fr) 28px;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		font-size: 15px;
	}

	.slider.waiting {
		color: var(--text-secondary);
	}

	input[type='range'] {
		width: 100%;
		accent-color: var(--accent);
	}

	output {
		text-align: right;
		font-family: var(--font-hand);
		font-size: 20px;
		font-weight: 700;
	}
</style>
