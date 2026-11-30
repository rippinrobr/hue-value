<script lang="ts">
	import {
		BRANDS,
		LIMITED_PALETTES,
		hex,
		mix,
		paintById,
		paintNote,
		paletteTubes,
		requirePaint,
		type LimitedPaletteId,
		type PaletteId
	} from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { resolve } from '$app/paths';
	import { goToStep, openPanel } from '#lib/nav.ts';
	import Choice from '#lib/components/Choice.svelte';

	const OPTIONS: { id: PaletteId; name: string; blurb: string }[] = [
		{ id: 'mono', name: 'One color', blurb: 'One paint plus white. A pure value study.' },
		{
			id: 'zorn',
			name: LIMITED_PALETTES.zorn.name,
			blurb: 'Earth yellow, warm red and black. Black stands in for blue.'
		},
		{
			id: 'primary',
			name: LIMITED_PALETTES.primary.name,
			blurb: 'Yellow, magenta-leaning red and cyan-leaning blue. The widest range.'
		},
		{
			id: 'warmcool',
			name: LIMITED_PALETTES.warmcool.name,
			blurb: 'Two strings, warm and cool, that combine into skin tones.'
		}
	];

	const brand = $derived(studio.settings.brand);
	const paint = $derived(requirePaint(brand, studio.settings.pig));
	const partner = $derived(paintById(brand, paint[studio.settings.darks]));
	const selected = $derived(studio.settings.palette);
	const limited = $derived(selected === 'mono' ? undefined : LIMITED_PALETTES[selected]);
	/** The tubes a palette uses. One dab is one tube, however many pigments are in it. */
	const tubes = (id: PaletteId) => (id === 'mono' ? [paint] : paletteTubes(id, brand));
	/** "PY184 + PY154": a tube's pigments. */
	const pigments = (code: string) => code.split(/,\s*/).join(' + ');
	/** The tube's color straight from the tube. */
	const tube = (p: Parameters<typeof mix>[1]) => hex(mix(1, p));
	const note = (id: LimitedPaletteId) => LIMITED_PALETTES[id].note?.[brand];
</script>

<div class="step-head">
	<h1>Pick a palette</h1>
	<p class="muted">{BRANDS[brand].brand} tubes, plus white</p>
</div>

<div class="palettes">
	{#each OPTIONS as option (option.id)}
		{@const list = tubes(option.id)}
		<button
			type="button"
			class="palette"
			aria-pressed={selected === option.id}
			onclick={() => studio.choosePalette(option.id)}
		>
			<span class="title">
				<span class="name">{option.name}</span>
				<span class="count">{list.length} {list.length === 1 ? 'tube' : 'tubes'}</span>
			</span>
			<span class="blurb">{option.blurb}</span>
			<span class="tubes">
				{#each list as t (t.id)}
					<span class="tube" title={t.name}>
						<span class="dab" style:background={tube(t)}></span>
						<span class="codes">{pigments(t.code)}</span>
					</span>
				{/each}
			</span>
		</button>
	{/each}
</div>

{#if selected === 'mono'}
	<button type="button" class="paint" onclick={() => openPanel('picker')}>
		<span class="dab big" style:background={tube(paint)}></span>
		<span class="words">
			<span class="paint-name">{paint.name}</span>
			<span class="codes">{pigments(paint.code)}</span>
		</span>
		<span class="hand-link">change</span>
	</button>
	<p class="muted small">{paintNote(paint)}</p>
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
{:else if limited}
	<div class="about">
		<p class="muted small">
			{limited.about}
			{note(selected as LimitedPaletteId) ?? ''}
			{#if limited.link}
				<a href={limited.link} target="_blank" rel="noopener external">Read her guide.</a>
			{/if}
		</p>
		<p class="muted small">
			Uses {paletteTubes(selected, brand)
				.map((t) => t.name)
				.join(', ')} and {BRANDS[brand].white}.
		</p>
	</div>
{/if}

{#if account.signedIn}
	<a class="hand-link mine" href={resolve('/palettes')}>my palettes →</a>
{/if}

<div class="step-actions">
	<button
		type="button"
		class="button"
		onclick={() => {
			studio.savePrefs();
			goToStep('values');
		}}
	>
		Squint at the values
	</button>
</div>

<style>
	.palettes {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	/* One card per palette. The chosen one sits on the paper; the others are a little faded. */
	.palette {
		display: flex;
		flex-direction: column;
		gap: 6px;
		width: 100%;
		padding: 10px 14px 12px;
		border: 0;
		background: color-mix(in srgb, var(--surface) 55%, transparent);
		color: var(--text);
		text-align: left;
	}

	.palette:hover {
		background: color-mix(in srgb, var(--surface) 80%, transparent);
	}

	.palette[aria-pressed='true'] {
		background: var(--surface);
		box-shadow: var(--shadow);
		outline: 2px solid var(--accent);
		outline-offset: -2px;
	}

	.title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.name {
		font-size: 16px;
		font-weight: 600;
	}

	.count {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}

	.blurb {
		font-size: 13px;
		line-height: 1.4;
		color: var(--text-secondary);
	}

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

	.codes {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}

	.tube .codes {
		color: var(--text);
	}

	.paint {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 8px 14px;
		border: 0;
		background: var(--surface);
		box-shadow: var(--shadow);
		color: var(--text);
		text-align: left;
	}

	.dab.big {
		width: 34px;
		height: 28px;
	}

	.words {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-width: 0;
	}

	.paint-name {
		font-size: 15px;
		font-weight: 600;
	}

	.small {
		font-size: 14px;
	}

	.mine {
		align-self: flex-start;
	}

	.about {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
</style>
