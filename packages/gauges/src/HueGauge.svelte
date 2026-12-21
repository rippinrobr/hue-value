<script lang="ts">
	// The color wheel: Lab hue angles, red at the right and counterclockwise to yellow, green
	// and blue. A gray has no hue, so the needle goes.
	import { hex } from '../../color/src/index';
	import { colorAt, type Reading } from '../../color/src/reading';

	let { reading, swatch }: { reading: Reading; swatch: string } = $props();

	const STEP = 5;
	const point = (deg: number, r: number) => {
		const a = (deg * Math.PI) / 180;
		return `${(100 + Math.cos(a) * r).toFixed(2)} ${(100 - Math.sin(a) * r).toFixed(2)}`;
	};
	// Each slice runs a little under the next, so no gaps show between them.
	const slices = Array.from({ length: 360 / STEP }, (_, i) => {
		const from = i * STEP;
		const to = from + STEP + 0.6;
		return {
			d: `M${point(from, 88)}A88 88 0 0 0 ${point(to, 88)}L${point(to, 64)}A64 64 0 0 1 ${point(from, 64)}Z`,
			fill: hex(colorAt(from + STEP / 2, 6.5, 11))
		};
	});
</script>

<svg viewBox="0 0 200 200" aria-hidden="true">
	{#each slices as slice (slice.d)}<path d={slice.d} fill={slice.fill} />{/each}
	{#if reading.hue !== null}
		<g class="needle" style:transform="rotate({-reading.hue}deg)">
			<path d="M100 96.5 L160 100 L100 103.5 Z" />
			<circle class="dab" cx="176" cy="100" r="15" fill={swatch} />
		</g>
	{/if}
	<circle class="pivot" cx="100" cy="100" r="6" />
</svg>

<style>
	svg {
		width: 100%;
		max-width: 180px;
		overflow: visible;
	}

	.needle {
		transform-origin: 100px 100px;
	}

	.needle path,
	.pivot {
		fill: var(--text);
	}

	.dab {
		stroke: var(--bg);
		stroke-width: 4;
	}
</style>
