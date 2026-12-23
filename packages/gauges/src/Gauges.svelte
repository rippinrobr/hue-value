<script lang="ts">
	import type { Reading } from '../../color/src/reading';
	import { chromaName, hueName, valueName } from '../../color/src/reading';
	import HueGauge from './HueGauge.svelte';
	import ValueGauge from './ValueGauge.svelte';
	import ChromaGauge from './ChromaGauge.svelte';

	let { reading, swatch }: { reading: Reading; swatch: string } = $props();
	const hue = $derived(reading.hue === null ? '–' : `${Math.round(reading.hue) % 360}°`);
</script>

{#snippet gauge(name: string, about: string, number: string, word: string)}
	<dt>{name}</dt>
	<dd>
		<span class="number">{number}</span>
		<span class="word">{word}</span>
		<span class="about">{about}</span>
	</dd>
{/snippet}

<div class="gauges">
	<section>
		<HueGauge {reading} {swatch} />
		<dl>{@render gauge('Hue', 'which color it is', hue, hueName(reading.hue))}</dl>
	</section>
	<section>
		<ValueGauge {reading} />
		<dl>
			{@render gauge(
				'Value',
				'how light or dark',
				reading.value.toFixed(1),
				valueName(reading.value)
			)}
		</dl>
	</section>
	<section>
		<ChromaGauge {reading} {swatch} />
		<dl>
			{@render gauge(
				'Chroma',
				'how strong or gray',
				reading.chroma.toFixed(1),
				chromaName(reading.chroma)
			)}
		</dl>
	</section>
</div>

<style>
	.gauges {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
	}

	section {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	dl,
	dd {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin: 0;
		text-align: center;
	}

	dt {
		font-size: 0.875rem;
		font-weight: 600;
	}

	.number {
		font-size: 1.75rem;
		font-weight: 600;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
	}

	.word {
		font-size: 0.875rem;
	}

	.about {
		margin-top: 2px;
		font-size: 0.75rem;
		color: var(--text-secondary);
	}
</style>
