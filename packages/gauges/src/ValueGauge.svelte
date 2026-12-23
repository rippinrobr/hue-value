<script lang="ts">
	// The value ladder: ten steps from black to white in the reading's own hue and chroma, with
	// an arrow at its value.
	import { hex } from '../../color/src/index';
	import { colorAt, type Reading } from '../../color/src/reading';

	let { reading }: { reading: Reading } = $props();

	const TOP = 12;
	const STEP = 17.6;
	const y = (value: number) => TOP + (10 - value) * STEP;
	const steps = $derived(
		Array.from({ length: 10 }, (_, i) => ({
			i,
			fill: hex(colorAt(reading.hue, i + 0.5, reading.chroma))
		}))
	);
</script>

<svg viewBox="0 0 200 200" aria-hidden="true">
	{#each steps as step (step.i)}
		<rect x="76" y={y(step.i + 1)} width="48" height={STEP + 0.4} fill={step.fill} />
	{/each}
	<rect class="edge" x="76" y={TOP} width="48" height={STEP * 10} />
	{#each [0, 2, 4, 6, 8, 10] as n (n)}
		<text x="66" y={y(n)} dy="0.35em">{n}</text>
	{/each}
	<path class="arrow" d="M128 0 L146 -9 V9 Z" style:transform="translateY({y(reading.value)}px)" />
</svg>

<style>
	svg {
		width: 100%;
		max-width: 180px;
	}

	.edge {
		fill: none;
		stroke: var(--line);
	}

	text {
		fill: var(--text-secondary);
		/* Drawing units: about 11px on a phone, and more with larger text. */
		font-size: min(1.25rem, 22px);
		text-anchor: end;
		font-variant-numeric: tabular-nums;
	}

	.arrow {
		fill: var(--text);
	}
</style>
