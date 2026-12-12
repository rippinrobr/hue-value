<script lang="ts">
	// A palette's tubes in a line: a dot for each, then their pigment codes.
	import type { components } from '#lib/api/schema.ts';
	import { pigments, tube, tubeColor } from '#lib/tubes.ts';

	let { line, tubes }: { line: string; tubes: components['schemas']['PaletteTube'][] } = $props();
</script>

<span class="tubes">
	<span class="dots" aria-hidden="true">
		{#each tubes as t (t.item)}
			{@const paint = tube(line, t.item)}
			<span class="dot" style:background={paint ? tubeColor(paint) : 'transparent'}></span>
		{/each}
	</span>
	<span class="codes">
		{#each tubes as t, i (t.item)}{i ? '   ' : ''}{pigments(t.code)}{/each}
	</span>
</span>

<style>
	.tubes {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.dots {
		flex: none;
		display: flex;
		gap: 4px;
	}

	.dot {
		width: 14px;
		height: 14px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 14%, transparent);
	}

	.codes {
		font-size: 14px;
		color: var(--text-secondary);
	}
</style>
