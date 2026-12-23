<script lang="ts">
	// The chroma dial: gray at the left to the strongest colors at the right, in the reading's own
	// hue. Paint seldom passes 16; a screen's purest colors can, and rest at the end.
	import { hex } from '../../color/src/index';
	import { colorAt, type Reading } from '../../color/src/reading';

	let { reading, swatch }: { reading: Reading; swatch: string } = $props();

	const MAX = 20;
	const SLICES = 40;
	const START = 215;
	const SWEEP = 250;
	const angle = (chroma: number) => START - (Math.min(MAX, chroma) / MAX) * SWEEP;
	const point = (deg: number, r: number): [number, number] => {
		const a = (deg * Math.PI) / 180;
		return [100 + Math.cos(a) * r, 108 - Math.sin(a) * r];
	};
	const at = (deg: number, r: number) =>
		point(deg, r)
			.map((v) => v.toFixed(2))
			.join(' ');
	const marks = [0, 4, 8, 12, 16, 20].map((n) => {
		const [x, y] = point(angle(n), 47);
		return { n, x, y };
	});
	// Middle values hold the most chroma, so a very dark or light reading borrows one.
	const value = $derived(Math.max(4, Math.min(7, reading.value)));
	const slices = $derived(
		Array.from({ length: SLICES }, (_, i) => {
			const from = angle((i / SLICES) * MAX);
			const to = angle(((i + 1) / SLICES) * MAX) - (i < SLICES - 1 ? 0.6 : 0);
			return {
				i,
				d: `M${at(from, 88)}A88 88 0 0 1 ${at(to, 88)}L${at(to, 64)}A64 64 0 0 0 ${at(from, 64)}Z`,
				fill: hex(colorAt(reading.hue, value, ((i + 0.5) / SLICES) * MAX))
			};
		})
	);
</script>

<svg viewBox="0 0 200 200" aria-hidden="true">
	{#each slices as slice (slice.i)}<path d={slice.d} fill={slice.fill} />{/each}
	{#each marks as mark (mark.n)}
		<text x={mark.x} y={mark.y} dy="0.35em">{mark.n}</text>
	{/each}
	<g class="needle" style:transform="rotate({-angle(reading.chroma)}deg)">
		<path d="M100 104.5 L138 108 L100 111.5 Z" />
		<circle class="dab" cx="176" cy="108" r="15" fill={swatch} />
	</g>
	<circle class="pivot" cx="100" cy="108" r="6" />
</svg>

<style>
	svg {
		width: 100%;
		max-width: 180px;
		overflow: visible;
	}

	text {
		fill: var(--text-secondary);
		/* Drawing units: about 11px on a phone, and more with larger text. */
		font-size: min(1.25rem, 22px);
		text-anchor: middle;
		font-variant-numeric: tabular-nums;
	}

	.needle {
		transform-origin: 100px 108px;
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
