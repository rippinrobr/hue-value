<script lang="ts">
	import type { components } from '#lib/api/schema.ts';
	import { pigments, tube, tubeColor } from '#lib/tubes.ts';

	let { line, tubes }: { line: string; tubes: components['schemas']['PaletteTube'][] } = $props();
</script>

<span class="tubes">
	{#each tubes as t (t.item)}
		{@const paint = tube(line, t.item)}
		<span class="tube" title={t.name}>
			{#if paint}<span class="dab" style:background={tubeColor(paint)}></span>{/if}
			<span class="codes">{pigments(t.code)}</span>
			{#if t.role !== 'main'}<span class="role">{t.role}</span>{/if}
		</span>
	{/each}
</span>

<style>
	.tubes {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 14px;
	}

	.tube {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.codes,
	.role {
		font-family: var(--font-hand);
		font-size: 15px;
	}

	.role {
		color: var(--text-secondary);
	}
</style>
