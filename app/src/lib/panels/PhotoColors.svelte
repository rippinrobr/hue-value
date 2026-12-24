<script lang="ts">
	// Builds a palette from the photo: tap a color to read it, add 2 to 6, and see the few tubes
	// that mix them.
	import { untrack } from 'svelte';
	import { hex } from '@huevalue/color';
	import { averageArea, chromaName, hueName, readingOf, valueName } from '@huevalue/color/reading';
	import { Gauges, MAX_CIRCLE, MIN_CIRCLE, Photo, circleRadius, pixelsOf } from '@huevalue/gauges';
	import { lineOptions, matchName, requirePaint, type BrandId } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import { photoPalette } from '#lib/palette-queue.ts';
	import { MAX_COLORS, MIN_COLORS, photoColors } from '#lib/photo-colors.svelte.ts';
	import { pigments, tubeColor } from '#lib/tubes.ts';
	import { closePanel } from '#lib/nav.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import Toggle from '#lib/components/Toggle.svelte';

	// The panel only opens over a study, so there is a photo, and it stays the same one.
	const photo = untrack(() => studio.photo!);
	const image = pixelsOf(photo.image, photo.width, photo.height);
	photoColors.open(photo);

	let spot = $state({ x: image.width / 2, y: image.height / 2 });
	/** The circle's width, as a percentage of the photo's longer side. */
	let size = $state(4);
	let line = $state<BrandId>(untrack(() => studio.settings.brand));
	let name = $state('From the photo');
	let keep = $state(true);
	let busy = $state(false);
	let message = $state('');

	const med = $derived(studio.settings.med);
	const radius = $derived(circleRadius(image, size));
	const color = $derived(
		averageArea(image.data, image.width, image.height, spot.x, spot.y, radius)
	);
	const reading = $derived(color && readingOf(color));
	const found = $derived(photoColors.palette);
	const tubes = $derived(found ? found.tubes.map((id) => requirePaint(found.brand, id)) : []);

	$effect(() => {
		// Runs again when a color or the line changes.
		void photoColors.list;
		const brand = line;
		untrack(() => photoColors.find(brand));
	});

	const describe = (c: ArrayLike<number>) => {
		const r = readingOf(c);
		const words = [hueName(r.hue), valueName(r.value)];
		if (r.hue !== null) words.push(chromaName(r.chroma));
		return words.join(', ');
	};

	async function use() {
		if (!found) return;
		message = '';
		const input = {
			name: name.trim() || 'From the photo',
			line: found.brand,
			kind: 'limited' as const,
			tubes: found.tubes.map((item) => ({ item, role: 'main' as const })),
			isPublic: false
		};
		let palette = photoPalette(input);
		if (account.signedIn && keep) {
			busy = true;
			const result = await palettes.save(input);
			busy = false;
			if (!result.ok || !result.palette) {
				message = result.message ?? 'That didn’t save. Try again.';
				return;
			}
			palette = result.palette;
		}
		if (studio.chooseSaved(palette)) closePanel();
		else message = 'That palette doesn’t fit this study.';
	}

	const button = $derived(
		photoColors.list.length < MIN_COLORS
			? `Add ${MIN_COLORS} to ${MAX_COLORS} colors`
			: busy
				? 'Saving…'
				: photoColors.finding
					? 'Finding tubes…'
					: 'Use this palette'
	);
</script>

<Overlay title="Colors from the photo">
	<p class="muted small">Tap the colors that matter most, and get the few tubes that mix them.</p>
	<div class="photo"><Photo {image} bind:spot bind:size /></div>
	<label class="size">
		Circle size
		<input
			type="range"
			min={MIN_CIRCLE}
			max={MAX_CIRCLE}
			step="0.5"
			bind:value={size}
			aria-valuetext="{Math.round(size)}% of the photo"
		/>
	</label>

	{#if color && reading}
		<section class="reading" aria-label="Reading">
			<div class="color">
				<span class="swatch" style:background={hex(color)}></span>
				<span class="words"><span class="first">{describe(color)}</span></span>
				<button
					type="button"
					class="add"
					disabled={photoColors.full}
					onclick={() => photoColors.add(color)}
				>
					{photoColors.full ? 'That’s all 6' : 'Add color'}
				</button>
			</div>
			<Gauges {reading} swatch={hex(color)} />
		</section>
	{/if}

	{#if photoColors.list.length}
		<section aria-labelledby="colors-to-mix">
			<h2 id="colors-to-mix">Colors to mix</h2>
			<ul>
				{#each photoColors.list as picked, i (picked.id)}
					{@const mix = found?.mixes[i]}
					<li>
						<!-- The photo's color beside its mix, touching, so a difference shows. -->
						<span class="pair" aria-hidden="true">
							<span style:background={hex(picked.color)}></span>
							<span style:background={mix ? hex(mix.mix) : 'transparent'}></span>
						</span>
						<span class="words">
							<span class="first">{describe(picked.color)}</span>
							<span class="muted small">{mix ? matchName(mix.err) : 'Photo, then its mix'}</span>
						</span>
						<button
							type="button"
							class="remove"
							aria-label="Remove {describe(picked.color)}"
							onclick={() => photoColors.remove(picked.id)}
						>
							<svg
								width="18"
								height="18"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="2"
								stroke-linecap="round"
								aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg
							>
						</button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if photoColors.list.length >= MIN_COLORS}
		<section aria-labelledby="its-palette">
			<h2 id="its-palette">The palette</h2>
			<Choice
				label="Line"
				options={lineOptions(med, studio.hiddenLines, studio.settings.brand)}
				value={line}
				onchange={(id) => (line = id)}
			/>
			{#if found}
				<ul class="tubes">
					{#each tubes as paint (paint.id)}
						<li>
							<span class="swatch" style:background={tubeColor(paint)}></span>
							<span class="words">
								<span>{paint.name}</span>
								<span class="muted small">{pigments(paint.code)}</span>
							</span>
						</li>
					{/each}
				</ul>
				{#if account.signedIn}
					<Toggle label="Save to My palettes" checked={keep} onchange={(on) => (keep = on)} />
					{#if keep}
						<label class="field">
							<span>Name</span>
							<input type="text" bind:value={name} maxlength="60" />
						</label>
					{/if}
				{/if}
			{/if}
			<p class="muted small" class:visually-hidden={!photoColors.finding} role="status">
				{photoColors.finding ? 'Finding tubes…' : found ? `Found ${tubes.length} tubes.` : ''}
			</p>
			{#if photoColors.failed}
				<p class="message" role="alert">That didn’t work. Remove a color and add it again.</p>
			{/if}
		</section>
	{/if}

	{#if message}<p class="message" role="alert">{message}</p>{/if}
	<div class="step-actions">
		<button type="button" class="button" disabled={!found || busy} onclick={use}>{button}</button>
	</div>
</Overlay>

<style>
	.small {
		font-size: 0.875rem;
	}

	.photo {
		--room: 40dvh;
	}

	/* A dialog is shorter than the window, so the gauges need more of it. */
	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.photo {
			--room: 28dvh;
		}
	}

	.size {
		display: flex;
		align-items: center;
		gap: 16px;
		margin: -8px 0;
		font-size: 0.875rem;
	}

	.size input {
		flex: 1;
		min-width: 0;
		height: 44px;
		margin: 0;
		accent-color: var(--text);
	}

	section {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	h2 {
		margin: 0;
		font-size: 1.0625rem;
		font-weight: 600;
	}

	.color,
	li {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.words {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
	}

	.first {
		display: block;
		font-weight: 500;
	}

	.first::first-letter {
		text-transform: uppercase;
	}

	.swatch {
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.add {
		flex: none;
		min-height: 44px;
		padding: 0 20px;
		border: 0;
		border-radius: 22px;
		background: var(--primary);
		color: var(--on-primary);
		font-size: 0.9375rem;
		font-weight: 600;
	}

	.add:disabled {
		background: var(--control);
		color: var(--text-secondary);
	}

	ul {
		margin: -8px 0 0;
		padding: 0;
		list-style: none;
	}

	li {
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
	}

	.pair {
		display: flex;
		flex: none;
		width: 72px;
		height: 40px;
		overflow: hidden;
		border-radius: 8px;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.pair span {
		flex: 1;
	}

	.remove {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-secondary);
	}
</style>
