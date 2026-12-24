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
		label="Tones"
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
	label="Brightness"
	options={[
		{ id: 'darker', label: 'Darker' },
		{ id: 'natural', label: 'Natural' },
		{ id: 'brighter', label: 'Brighter' }
	]}
	value={settings.key}
	onchange={(key) => studio.change({ key })}
/>
<div class="brighten">
	<div class="heading">
		<span class="label">Brighten one area</span>
		<button
			type="button"
			class="hand-link"
			aria-pressed={studio.brushing}
			onclick={() => (studio.brushing = !studio.brushing)}
		>
			{studio.brushing ? 'Stop painting' : 'Paint on picture'}
		</button>
	</div>
	{#if studio.brushing}
		<p class="hand-note">Rub over the part you want brighter.</p>
	{:else if !studio.painted}
		<p class="hand-note">Paint an area first, then set how much brighter it gets.</p>
	{/if}
	<!-- How much only lifts the painted area, so it waits until there is one. -->
	<label class="slider" class:waiting={!studio.painted}>
		<span>How much</span>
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
		<span>Brush size</span>
		<input type="range" min="8" max="80" bind:value={studio.brushSize} />
		<output>{studio.brushSize}</output>
	</label>
	{#if studio.painted}
		<button type="button" class="hand-link clear" onclick={() => studio.clearMask()}>
			Clear brightened area
		</button>
	{/if}
</div>

<style>
	.brighten {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}

	.label {
		font-size: 1rem;
		font-weight: 500;
	}

	.heading .hand-link {
		font-weight: 600;
	}

	.heading .hand-link[aria-pressed='true'] {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 6px;
	}

	.slider {
		display: grid;
		grid-template-columns: 84px minmax(0, 1fr) 32px;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.slider.waiting {
		opacity: 0.6;
	}

	input[type='range'] {
		width: 100%;
		height: 44px;
		margin: 0;
		accent-color: var(--text);
	}

	output {
		text-align: right;
		font-size: 0.875rem;
		font-variant-numeric: tabular-nums;
	}

	.clear {
		align-self: flex-start;
	}
</style>
