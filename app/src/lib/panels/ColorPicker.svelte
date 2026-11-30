<script lang="ts">
	import {
		BRANDS,
		hex,
		mix,
		searchPaints,
		type BrandId,
		type SearchItem
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { closePanel } from '#lib/nav.ts';
	import Overlay from '#lib/components/Overlay.svelte';

	// In a study it picks the study's paint, from either brand. The palette editor gives it a
	// brand to stay within, what's already chosen, and its own action.
	let {
		brand,
		chosen,
		onpick,
		onclose
	}: {
		brand?: BrandId;
		chosen?: string[];
		onpick?: (item: SearchItem) => void;
		onclose?: () => void;
	} = $props();

	let query = $state('');
	const settings = $derived(studio.settings);
	const result = $derived.by(() => {
		const found = searchPaints(query, brand ?? settings.brand);
		if (!brand) return found;
		const groups = found.groups
			.map((g) => ({
				...g,
				items: g.items.filter((i) => i.brand === brand).map((i) => ({ ...i, showBrand: false }))
			}))
			.filter((g) => g.items.length);
		return { ...found, groups };
	});
	const isCurrent = (item: SearchItem) =>
		chosen
			? item.brand === brand && chosen.includes(item.paint.id)
			: item.paint.id === settings.pig && item.brand === settings.brand;

	function pick(item: SearchItem) {
		if (onpick) return onpick(item);
		studio.choosePaint(item.paint.id, item.brand);
		closePanel();
	}
</script>

<Overlay title="Which tube?" onclose={onclose ?? closePanel}>
	<label class="search">
		<span class="hint">look up a name or pigment</span>
		<input type="search" bind:value={query} placeholder="Phthalo, or PB29 PG7" autocomplete="off" />
	</label>
	{#if result.intro}<p class="muted">{result.intro}</p>{/if}
	{#each result.groups as group (group.title)}
		<section>
			<h2 class="hand-note">{group.title}</h2>
			<div class="card items">
				{#each group.items as item (`${item.brand}/${item.paint.id}`)}
					{@const current = isCurrent(item)}
					<button
						type="button"
						aria-current={current ? 'true' : undefined}
						onclick={() => pick(item)}
					>
						<span class="dabs">
							<span class="dab" style:background={hex(mix(1, item.paint))}></span>
							<span class="dab" style:background={hex(mix(0.3, item.paint))}></span>
						</span>
						<span class="words">
							<span class="name">{item.paint.name}</span>
							{#if item.showBrand || item.brand !== (brand ?? settings.brand)}
								<span class="meta">{BRANDS[item.brand].brand}</span>
							{/if}
							<span class="meta">{item.meta}</span>
						</span>
						<span class="tick" class:on={current}
							><svg
								width="18"
								height="18"
								viewBox="0 0 16 16"
								fill="none"
								stroke="currentColor"
								stroke-width="2.4"
								stroke-linecap="round"
								aria-hidden="true"><path d="M2 9l4 4 8-10"></path></svg
							></span
						>
					</button>
				{/each}
			</div>
		</section>
	{/each}
	<p class="key">left dab: straight from the tube · right: with white</p>
</Overlay>

<style>
	.search {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.hint {
		font-family: var(--font-hand);
		font-size: 16px;
		color: var(--text-secondary);
	}

	/* Written on a ruled line, not in a box. */
	input {
		height: 44px;
		padding: 0 2px;
		border: 0;
		border-bottom: var(--fn-button-outline) solid var(--text);
		border-radius: 0;
		background: transparent;
		font-size: 16px;
	}

	input::placeholder {
		color: var(--text-secondary);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	h2 {
		font-size: 16px;
		font-weight: 400;
	}

	.items {
		display: flex;
		flex-direction: column;
		padding: 2px 12px;
	}

	.items button {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 58px;
		padding: 6px 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		text-align: left;
	}

	.items button:last-child {
		border-bottom: 0;
	}

	.dabs {
		flex: none;
		display: flex;
		gap: 3px;
	}

	.dabs .dab {
		width: 22px;
		height: 28px;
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

	.meta {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}

	.key {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}
</style>
