<script lang="ts">
	import {
		withLightener,
		BRANDS,
		LIMITED_PALETTES,
		MEDIA,
		lineMedium,
		darksChoice,
		hex,
		mix,
		paintById,
		paintNote,
		paletteTubes,
		requirePaint,
		studyTubes,
		type BrandId,
		type BuiltinPaletteId,
		type LimitedPaletteId,
		type Paint
	} from '#lib/engine/index.ts';
	import { onMount } from 'svelte';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { palettes, type Palette } from '#lib/palettes.svelte.ts';
	import { resolve } from '$app/paths';
	import { goToStep, openPanel } from '#lib/nav.ts';
	import { isFromPhoto } from '#lib/palette-queue.ts';
	import Choice from '#lib/components/Choice.svelte';

	const OPTIONS: { id: BuiltinPaletteId; name: string }[] = [
		{ id: 'mono', name: 'One color' },
		...(['zorn', 'primary', 'warmcool'] as const).map((id) => ({
			id,
			name: LIMITED_PALETTES[id].name
		}))
	];

	const brand = $derived(studio.settings.brand);
	const paint = $derived(requirePaint(brand, studio.settings.pig));
	const darks = $derived(darksChoice(studio.settings));
	const selected = $derived(studio.settings.palette);
	/** The saved palette in use, if any. */
	const saved = $derived(studio.saved);
	/** The palette in use when it was built from the photo and never saved to an account. */
	const unkept = $derived(saved && isFromPhoto(saved.id) ? saved : null);
	const limited = $derived(
		selected === 'mono' || selected === 'custom' ? undefined : LIMITED_PALETTES[selected]
	);
	/** The tubes a palette uses. One dab is one tube, however many pigments are in it. */
	const tubes = (id: BuiltinPaletteId) => (id === 'mono' ? [paint] : paletteTubes(id, brand));
	/** A saved palette's tubes, main first. */
	const savedTubes = (p: Palette) =>
		p.tubes
			.toSorted((a, b) => Number(b.role === 'main') - Number(a.role === 'main'))
			.flatMap((t) => paintById(p.line as BrandId, t.item) ?? []);
	/** The study's medium, which the account's palettes must be in to be used. */
	const medium = $derived(MEDIA[studio.paletteMedium]);
	const mine = $derived(palettes.list.filter((p) => lineMedium(p.line) === medium.id));
	let cannot = $state('');

	function pickSaved(p: Palette) {
		cannot = studio.chooseSaved(p)
			? ''
			: `“${p.name}” uses a tube this version of the app doesn't know yet. Reload to update.`;
	}

	// The account's palettes, and the newest copy of the one in use.
	onMount(async () => {
		if (!account.signedIn) return;
		if (!palettes.loaded) await palettes.load();
		studio.updateSaved((id) => palettes.find(id));
	});
	/** "PY184 + PY154": a tube's pigments. */
	const pigments = (code: string) => code.split(/,\s*/).join(' + ');
	/** The tube's color straight from the tube. */
	const tube = (p: Parameters<typeof mix>[1]) => hex(mix(1, p));
	const note = (id: LimitedPaletteId) => LIMITED_PALETTES[id].note?.[brand];
</script>

<!-- One row per palette: its name, a dot and the pigment codes for each tube, and a check
     on the chosen one. -->
{#snippet row(name: string, list: Paint[], chosen: boolean, pick: () => void)}
	<button type="button" class="palette" aria-pressed={chosen} onclick={pick}>
		<span class="words">
			<span class="name">{name}</span>
			<span class="tubes">
				<span class="dots">
					{#each list as t (t.id)}
						<span class="dot" style:background={tube(t)}></span>
					{/each}
				</span>
				<span class="codes">{list.map((t) => pigments(t.code)).join('\u00a0\u00a0 ')}</span>
			</span>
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
{/snippet}

<div class="step-head">
	<h1>Pick a palette</h1>
	<p class="muted">
		{BRANDS[brand].brand}, {medium.group === 'transparent'
			? 'with the paper for white'
			: 'plus white'}
	</p>
</div>

<div class="palettes">
	{#each OPTIONS as option (option.id)}
		{@render row(option.name, tubes(option.id), !saved && selected === option.id, () =>
			studio.choosePalette(option.id)
		)}
	{/each}
</div>

<!-- A palette built from the photo and not saved to an account shows here while it's in use. -->
{#if unkept}
	<div class="palettes">
		{@render row(unkept.name, savedTubes(unkept), true, () => {})}
	</div>
{/if}
<button type="button" class="hand-link from-photo" onclick={() => openPanel('colors')}>
	Build one from the photo
</button>

{#if account.signedIn}
	<div class="mine-head">
		<h2>Yours</h2>
		<a class="hand-link" href={resolve('/palettes')} aria-label="All your palettes">All</a>
	</div>
	{#if mine.length}
		<div class="palettes">
			{#each mine as p (p.id)}
				{@render row(p.name, savedTubes(p), saved?.id === p.id, () => pickSaved(p))}
			{/each}
		</div>
	{:else if palettes.loading}
		<p class="muted small">Looking for your palettes…</p>
	{:else if palettes.message}
		<p class="muted small">{palettes.message}</p>
	{:else if palettes.list.length}
		<p class="muted small">None in {medium.noun} yet. Build one from All and it shows up here.</p>
	{:else}
		<p class="muted small">None yet. Build one from All and it shows up here.</p>
	{/if}
	{#if cannot}<p class="message" role="alert">{cannot}</p>{/if}
{/if}

{#if saved && selected === 'mono'}
	<div class="paint">
		<span class="dot big" style:background={tube(paint)}></span>
		<span class="words">
			<span class="paint-name">{paint.name}</span>
			<span class="codes">{pigments(paint.code)}</span>
		</span>
		<a class="hand-link" href={resolve('/palettes/[id]', { id: saved.id })}>Edit</a>
	</div>
	<Choice
		label="Mix the darks with"
		options={darks.options}
		value={studio.settings.darks}
		onchange={(d) => studio.change({ darks: d })}
	/>
	<p class="hand-note">{darks.note}</p>
{:else if saved}
	<p class="muted small">
		Uses {withLightener(
			studyTubes(studio.settings).map((t) => t.name),
			studio.settings
		)}.
		{#if !unkept}
			<a class="hand-link" href={resolve('/palettes/[id]', { id: saved.id })}>Edit</a>
		{/if}
	</p>
{:else if selected === 'mono'}
	<button type="button" class="paint" onclick={() => openPanel('picker')}>
		<span class="dot big" style:background={tube(paint)}></span>
		<span class="words">
			<span class="paint-name">{paint.name}</span>
			<span class="codes">{pigments(paint.code)}</span>
		</span>
		<span class="hand-link">Change</span>
	</button>
	<p class="muted small">{paintNote(paint)}</p>
	<Choice
		label="Mix the darks with"
		options={darks.options}
		value={studio.settings.darks}
		onchange={(d) => studio.change({ darks: d })}
	/>
	<p class="hand-note">{darks.note}</p>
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
			Uses {withLightener(
				paletteTubes(selected, brand).map((t) => t.name),
				studio.settings
			)}.
		</p>
	</div>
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
		Continue
	</button>
</div>

<style>
	.palettes {
		display: flex;
		flex-direction: column;
	}

	/* A row per palette, ruled underneath; the chosen one is bold with a check. */
	.palette {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		width: 100%;
		min-height: 64px;
		padding: 10px 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		text-align: left;
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 6px;
		flex: 1;
		min-width: 0;
	}

	.name {
		font-size: 1.0625rem;
	}

	.palette[aria-pressed='true'] .name {
		font-weight: 600;
	}

	.check {
		flex: none;
		color: transparent;
	}

	.palette[aria-pressed='true'] .check {
		color: var(--text);
	}

	.tubes {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.dots {
		display: flex;
		flex: none;
		gap: 4px;
	}

	.dot {
		flex: none;
		display: inline-block;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.dot.big {
		width: 28px;
		height: 28px;
	}

	.codes {
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	/* The one paint of a one-color palette, and the way to change it. */
	.paint {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 8px 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: none;
		color: var(--text);
		text-align: left;
	}

	.paint-name {
		font-size: 0.9375rem;
		font-weight: 600;
	}

	.small {
		font-size: 0.875rem;
	}

	/* "Edit" inside a sentence sits on its line rather than standing 44px tall. */
	.small .hand-link {
		display: inline;
		min-height: 0;
		font-size: inherit;
	}

	.from-photo {
		align-self: flex-start;
		margin: -8px 0;
	}

	.mine-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: -12px;
	}

	.mine-head h2 {
		margin: 0;
		font-size: 0.9375rem;
		font-weight: 600;
	}

	.mine-head .hand-link {
		font-size: 0.9375rem;
	}

	.about {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
</style>
