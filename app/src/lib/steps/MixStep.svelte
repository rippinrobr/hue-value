<script module lang="ts">
	// Which mixes are ticked off. Kept outside the component so the ticks survive a trip to
	// another step, and cleared when the recipes change: another tone count, palette or paint.
	let ticked = $state<boolean[]>([]);
	let tickedFor = '';
</script>

<script lang="ts">
	import {
		BRANDS,
		grayHex,
		hex,
		mixWarning,
		paintById,
		paletteTubes,
		requirePaint,
		targetSwatch,
		zoneRecipe
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { openPanel, startOver } from '#lib/nav.ts';
	import Choice from '#lib/components/Choice.svelte';

	// Results and their settings always stay a matching pair.
	const settings = $derived(studio.studied);
	const zones = $derived(studio.study?.zones ?? []);
	const unit = $derived(studio.studiedMono ? 'Tone' : 'Color');
	const paint = $derived(requirePaint(settings.brand, settings.pig));
	const usedPaints = $derived(
		studio.studiedMono
			? `${paint.name} and ${BRANDS[settings.brand].white}`
			: `${paletteTubes(settings.palette, settings.brand)
					.map((t) => t.name)
					.join(', ')} and ${BRANDS[settings.brand].white}`
	);
	const needsDarks = $derived(
		studio.studiedMono && zones.some((z) => (z.v?.near.deep ?? 0) > 0 || (z.v?.comp.deep ?? 0) > 0)
	);
	const partner = $derived(paintById(settings.brand, paint[settings.darks]));
	// The tone shown large: the one picked, or the darkest until one is.
	const current = $derived(studio.selected ?? 0);
	const shown = $derived(zones[current]);
	const shownRecipe = $derived(shown ? zoneRecipe(shown, settings) : undefined);
	const top = (zone: (typeof zones)[number]) =>
		studio.studiedMono ? grayHex(zone.L) : targetSwatch(zone, settings);

	const position = (i: number) =>
		i === 0 ? ' · darkest' : i === zones.length - 1 ? ' · lightest' : '';
	const arrow = 'M4 4C10 18 18 24 32 26M32 26l-7 1M32 26l-5-5';

	const recipesFor = $derived(
		`${settings.brand}|${settings.palette}|${settings.pig}|${settings.darks}|${zones.length}`
	);
	$effect.pre(() => {
		if (recipesFor !== tickedFor) {
			tickedFor = recipesFor;
			ticked = [];
		}
	});

	function tick(i: number) {
		const next = [...ticked];
		next[i] = !next[i];
		ticked = next;
	}
</script>

<div class="step-head">
	<h1>Mixing notes</h1>
	<p class="muted">{usedPaints}. Tick each pile off as you mix it.</p>
</div>

<div class="tones" role="group" aria-label="{unit}s, darkest to lightest">
	{#each zones as zone, i (i)}
		<button
			type="button"
			aria-label="{unit} {i + 1}"
			aria-pressed={studio.selected === i}
			style:background={hex(zone.mix)}
			style:color={zone.L > 55 ? '#111' : '#f2f2f2'}
			onclick={() => studio.select(i)}
		>
			{i + 1}
		</button>
	{/each}
</div>

{#if shown && shownRecipe}
	<section class="current card" aria-live="polite">
		<span class="swatch big">
			<span style:background={top(shown)}></span>
			<span style:background={hex(shown.mix)}></span>
		</span>
		<div class="words">
			<span class="muted small">
				{unit}
				{current + 1}{position(current)} · value {(shown.L / 10).toFixed(1)}
			</span>
			<p class="big-recipe">{shownRecipe.main}</p>
			{#if shownRecipe.sub}<p class="muted small">{shownRecipe.sub}</p>{/if}
			{#if studio.selected === null}<p class="hand-note">
					tap a {unit.toLowerCase()} to see where it goes
				</p>{/if}
		</div>
	</section>
{/if}

{#if needsDarks}
	<Choice
		label="Mix the darks with"
		options={[
			{ id: 'near', label: 'Same family' },
			{ id: 'comp', label: 'Complement' }
		]}
		value={studio.settings.darks}
		onchange={(darks) => studio.change({ darks })}
	/>
	<p class="hand-note">
		{partner ? `darks deepened with ${partner.name}` : 'no darker partner in this range'}
	</p>
{/if}

<!-- Every mix on one card: tap a row to find it on the picture, tick it once it's mixed. -->
<div class="card list">
	{#each zones as zone, i (i)}
		{@const recipe = zoneRecipe(zone, settings)}
		{@const warning = mixWarning(zone, settings)}
		<div class="row" class:selected={studio.selected === i}>
			<button
				type="button"
				class="mix"
				aria-pressed={studio.selected === i}
				onclick={() => studio.select(i)}
			>
				<span class="swatch">
					<span style:background={top(zone)}></span>
					<span style:background={hex(zone.mix)}></span>
				</span>
				<span class="words">
					<span class="meta">
						{unit}
						{i + 1}{position(i)} · value {(zone.L / 10).toFixed(1)} · {Math.round(zone.area * 100)}%
						of picture
					</span>
					<span class="recipe">{recipe.main}</span>
					{#if warning}<span class="warning">{warning}</span>{/if}
				</span>
			</button>
			<button
				type="button"
				class="mixed"
				aria-label="Mixed {unit.toLowerCase()} {i + 1}"
				aria-pressed={!!ticked[i]}
				onclick={() => tick(i)}
			>
				<span class="tick"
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
		</div>
	{/each}
</div>

<p class="note hand-note">
	<svg
		width="30"
		height="26"
		viewBox="0 0 36 30"
		fill="none"
		stroke="currentColor"
		stroke-width="1.8"
		stroke-linecap="round"
		aria-hidden="true"><path d={arrow}></path></svg
	>
	Test each mix on a card next to the photo before you commit.
</p>
<button type="button" class="hand-link paints" onclick={() => openPanel('paints')}>
	paints to set out
</button>
<p class="muted small">
	Swatch: {studio.studiedMono ? 'target value' : 'photo color'} on top, your mix below. Ratios are estimates
	from a paint-mixing model. Brands vary, so test the first mix on a card next to your reference. Parts
	are by volume.
</p>
<div class="end">
	<button type="button" class="button soft" onclick={startOver}>New study</button>
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		padding: 4px 14px;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 8px;
		border-bottom: 1px solid var(--line);
	}

	.row:last-child {
		border-bottom: 0;
	}

	.mix {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
		min-height: 76px;
		padding: 10px 0;
		border: 0;
		background: none;
		color: var(--text);
		text-align: left;
	}

	.row.selected .meta {
		color: var(--accent);
		font-weight: 600;
	}

	.mixed {
		flex: none;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
	}

	/* A mix as a paint dab: the target on top, your mix below. */
	.swatch {
		flex: none;
		display: flex;
		flex-direction: column;
		width: 48px;
		height: 40px;
		overflow: hidden;
		border-radius: 46% 54% 42% 58% / 55% 45% 55% 45%;
		box-shadow: inset 0 0 0 1px var(--fn-dab-ring);
	}

	.swatch span {
		flex: 1;
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-width: 0;
	}

	.recipe {
		font-family: var(--font-hand);
		font-size: 18px;
		line-height: 1.25;
	}

	.meta {
		font-size: 14px;
		font-weight: 600;
	}

	.warning {
		color: var(--danger);
		font-size: 14px;
	}

	.small {
		font-size: 14px;
	}

	.tones {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(44px, 1fr));
		gap: 6px;
		margin: 4px;
		outline: var(--fn-button-outline) solid var(--text);
		outline-offset: 4px;
	}

	.tones button {
		height: 52px;
		border: 0;
		box-shadow: inset 0 0 0 1px var(--fn-dab-ring);
		font-family: var(--font-hand);
		font-size: 17px;
		font-weight: 700;
	}

	.tones button[aria-pressed='true'] {
		box-shadow:
			inset 0 0 0 3px var(--accent),
			inset 0 0 0 5px var(--surface);
	}

	.current {
		display: flex;
		align-items: flex-start;
		gap: 14px;
		padding: 14px;
	}

	.swatch.big {
		width: 64px;
		height: 54px;
	}

	.big-recipe {
		font-family: var(--font-hand);
		font-size: 24px;
		line-height: 1.15;
		font-weight: 700;
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		padding: 0 4px;
	}

	.note svg {
		flex: none;
	}

	.paints {
		align-self: flex-start;
		padding: 0 4px;
	}

	.end {
		display: flex;
		flex-direction: column;
		padding-bottom: 16px;
	}
</style>
