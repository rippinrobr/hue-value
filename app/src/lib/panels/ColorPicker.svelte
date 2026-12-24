<script lang="ts">
	import {
		BRANDS,
		fitLine,
		hex,
		lineOptions,
		mix,
		searchPaints,
		type BrandId,
		type SearchItem
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { closePanel } from '#lib/nav.ts';
	import { untrack } from 'svelte';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';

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
	// In a study the list browses any of the medium's lines, starting with the study's own. A
	// study on another medium's line, as a saved palette can put it, starts on the medium's.
	// Lines the painter hid stay out, but for the study's own.
	let browse = $state<BrandId>(
		untrack(() =>
			fitLine(
				studio.settings.brand,
				studio.settings.med,
				studio.hiddenLines.filter((id) => id !== studio.settings.brand)
			)
		)
	);
	const shownBrand = $derived(brand ?? browse);
	const hidden = $derived(studio.hiddenLines.filter((id) => id !== settings.brand));
	const brandOptions = $derived(lineOptions(settings.med, hidden));
	const result = $derived.by(() => {
		const found = searchPaints(query, shownBrand, hidden);
		if (!brand) return found;
		const groups = found.groups
			.map((g) => ({
				...g,
				items: g.items.filter((i) => i.brand === brand).map((i) => ({ ...i, showBrand: false }))
			}))
			.filter((g) => g.items.length);
		return { ...found, groups };
	});
	/** "PB15 · value 1.7 · Cobra · in use" */
	const metaLine = (item: SearchItem) =>
		[
			item.meta,
			item.showBrand || item.brand !== shownBrand ? BRANDS[item.brand].short : '',
			isCurrent(item) ? (chosen ? 'in the palette' : 'in use') : ''
		]
			.filter(Boolean)
			.join(' · ');
	const key = (item: SearchItem) => `${item.brand}/${item.paint.id}`;
	const isCurrent = (item: SearchItem) =>
		chosen
			? item.brand === brand && chosen.includes(item.paint.id)
			: item.paint.id === settings.pig && item.brand === settings.brand;

	// A tap chooses a row; the button under the list uses it. In a study the paint in use starts
	// chosen; in the editor nothing is until a tube is tapped.
	let picked = $state<SearchItem | null>(null);
	const shownItems = $derived(result.groups.flatMap((g) => g.items));
	const pending = $derived(
		picked ?? (chosen ? null : (shownItems.find((i) => isCurrent(i)) ?? null))
	);

	function use() {
		if (!pending) return;
		if (onpick) return onpick(pending);
		studio.choosePaint(pending.paint.id, pending.brand);
		closePanel();
	}
</script>

<Overlay title="Choose a paint" onclose={onclose ?? closePanel}>
	<input
		type="search"
		class="search"
		aria-label="Search by name or pigment"
		bind:value={query}
		placeholder="Search: Phthalo, or PB29"
		autocomplete="off"
	/>
	{#if !brand && !query.trim()}
		<Choice
			label="Brand to browse"
			hideLabel
			options={brandOptions}
			value={browse}
			onchange={(id) => (browse = id)}
		/>
	{/if}
	{#if result.intro}<p class="hand-note">{result.intro}</p>{/if}
	{#each result.groups as group (group.title)}
		<section>
			{#if result.groups.length > 1}<h2>{group.title}</h2>{/if}
			<div class="items">
				{#each group.items as item (key(item))}
					{@const on = pending !== null && key(pending) === key(item)}
					<button type="button" aria-pressed={on} onclick={() => (picked = item)}>
						<span class="dot" style:background={hex(mix(1, item.paint))}></span>
						<span class="words">
							<span class="name">{item.paint.name}</span>
							<span class="meta">{metaLine(item)}</span>
						</span>
						<svg
							class="check"
							width="20"
							height="20"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg
						>
					</button>
				{/each}
			</div>
		</section>
	{/each}
	<div class="step-actions">
		<button type="button" class="button" disabled={!pending} onclick={use}>
			{pending
				? `${chosen ? 'Add' : 'Use'} ${pending.paint.name}`
				: chosen
					? 'Tap a tube to add it'
					: 'Tap a paint'}
		</button>
	</div>
</Overlay>

<style>
	/* A filled, rounded search field. */
	.search {
		height: 48px;
		padding: 0 18px;
		border: 0;
		border-radius: 24px;
		background: var(--control);
		color: var(--text);
		font-size: 1rem;
	}

	.search::placeholder {
		color: var(--text-secondary);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	h2 {
		margin-top: 4px;
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--text-secondary);
	}

	.items {
		display: flex;
		flex-direction: column;
	}

	/* A row per tube; the chosen one is bold with a check. */
	.items button {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr) 20px;
		align-items: center;
		gap: 14px;
		min-height: 56px;
		padding: 6px 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		text-align: left;
	}

	.dot {
		width: 28px;
		height: 28px;
		border-radius: 14px;
		/* An edge that shows on either page, so the darkest paints don't vanish. */
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	.name {
		font-size: 1rem;
	}

	.meta {
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.check {
		color: transparent;
	}

	[aria-pressed='true'] .name {
		font-weight: 600;
	}

	[aria-pressed='true'] .check {
		color: var(--text);
	}
</style>
