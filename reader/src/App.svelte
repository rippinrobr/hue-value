<script lang="ts">
	import { hex } from '@huevalue/color';
	import { averageArea, readingOf } from '@huevalue/color/reading';
	import { Gauges, MAX_CIRCLE, MIN_CIRCLE, Photo, circleRadius, pixelsOf } from '@huevalue/gauges';
	import { exampleCanvas } from './example';
	import { asText, describe, loadKept, numbers, saveKept, type Kept } from './kept';
	import { openPhoto } from './photo';
	import {
		LINE_GROUPS,
		loadLine,
		loadRecipes,
		recipeFor,
		recipesAsText,
		saveLine,
		saveRecipes,
		type SavedRecipe
	} from './recipes';

	let image = $state.raw<ImageData | null>(null);
	let spot = $state({ x: 0, y: 0 });
	/** The circle's width, as a percentage of the photo's longer side. */
	let size = $state(4);
	let kept = $state.raw<Kept[]>(loadKept());
	let line = $state(loadLine());
	/** The color a recipe was asked for. Moving off it puts the recipe away. */
	let asked = $state('');
	let recipes = $state.raw<SavedRecipe[]>(loadRecipes());
	let opening = $state(false);
	let problem = $state('');
	let status = $state('');

	let library: HTMLInputElement;
	let camera: HTMLInputElement;

	const radius = $derived(image ? circleRadius(image, size) : 0);
	const color = $derived(
		image && averageArea(image.data, image.width, image.height, spot.x, spot.y, radius)
	);
	const reading = $derived(color && readingOf(color));
	const code = $derived(color ? hex(color) : '');
	const recipe = $derived(color && asked === code ? recipeFor(color, line) : null);
	const recipeSaved = $derived(
		!!recipe &&
			recipes.some((r) => r.hex === recipe.hex && r.line === recipe.line && r.main === recipe.main)
	);
	/** The key that turns the wheel into a size control, on a computer with a mouse. */
	const wheelKey = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl';
	const canShare = typeof navigator.share === 'function';

	function show(next: ImageData, at = { x: next.width / 2, y: next.height / 2 }) {
		image = next;
		spot = at;
		problem = '';
		status = '';
	}

	async function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Cleared, so choosing the same photo again still counts as a change.
		input.value = '';
		if (!file) return;
		opening = true;
		try {
			show(await openPhoto(file));
		} catch {
			problem = 'That file didn’t open as a photo. Try a JPG or PNG.';
		} finally {
			opening = false;
		}
	}

	function example() {
		const canvas = exampleCanvas();
		show(pixelsOf(canvas, canvas.width, canvas.height), { x: 80, y: 150 });
	}

	function change(next: Kept[], said: string) {
		kept = next;
		status = saveKept(next)
			? said
			: 'This browser won’t store the list, so it ends with this visit.';
	}

	function keep() {
		if (!reading) return;
		change(
			[{ id: crypto.randomUUID(), hex: code, ...reading }, ...kept],
			`Kept ${describe(reading)}.`
		);
	}

	const remove = (k: Kept) =>
		change(
			kept.filter((other) => other.id !== k.id),
			`Removed ${describe(k)}.`
		);

	function clear() {
		if (confirm('Remove every kept color?')) change([], 'Removed every kept color.');
	}

	function changeRecipes(next: SavedRecipe[], said: string) {
		recipes = next;
		status = saveRecipes(next)
			? said
			: 'This browser won’t store recipes, so they end with this visit.';
	}

	function saveRecipe() {
		if (!recipe || recipeSaved) return;
		changeRecipes([{ id: crypto.randomUUID(), ...recipe }, ...recipes], 'Saved the recipe.');
	}

	const removeRecipe = (r: SavedRecipe) =>
		changeRecipes(
			recipes.filter((other) => other.id !== r.id),
			'Removed the recipe.'
		);

	function clearRecipes() {
		if (confirm('Remove every saved recipe?')) changeRecipes([], 'Removed every saved recipe.');
	}

	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			status = 'Copied the list.';
		} catch {
			status = 'This browser didn’t allow copying.';
		}
	}

	async function share(title: string, text: string) {
		try {
			await navigator.share({ title, text });
		} catch (error) {
			if ((error as Error).name !== 'AbortError') status = 'Sharing didn’t work here. Try Copy.';
		}
	}
</script>

{#snippet cross(label: string, onclick: () => void)}
	<button type="button" class="remove" aria-label={label} {onclick}>
		<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"
			><path d="M6 6l12 12M18 6L6 18"></path></svg
		>
	</button>
{/snippet}

{#snippet listHead(id: string, title: string, text: () => string, clear: () => void)}
	<div class="kept-head">
		<h2 {id}>{title}</h2>
		<button type="button" class="link" onclick={() => copy(text())}>Copy</button>
		{#if canShare}
			<button type="button" class="link" onclick={() => share(title, text())}>Share</button>
		{/if}
		<button type="button" class="link" onclick={clear}>Clear</button>
	</div>
{/snippet}

<!-- The photo's color beside its mix, touching, so a difference shows. -->
{#snippet pair(r: Omit<SavedRecipe, 'id'>)}
	<span class="pair" aria-hidden="true">
		<span style:background={r.hex}></span>
		<span style:background={r.mix}></span>
	</span>
{/snippet}

<main class={{ reading: image }}>
	<header>
		<h1>Color reader</h1>
		{#if image}
			<button type="button" class="link" onclick={() => (image = null)}>New photo</button>
		{/if}
	</header>

	{#if image}
		<div class="picture">
			<Photo {image} bind:spot bind:size />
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
			<p class="muted wheel">{wheelKey} + scroll over the photo changes it too.</p>
		</div>
	{:else}
		<div class="start">
			<p>Tap a photo to read the hue, value and chroma of any color in it.</p>
			<button type="button" class="pill" disabled={opening} onclick={() => library.click()}>
				{opening ? 'Opening…' : 'Choose a photo'}
			</button>
			<button type="button" class="pill quiet" disabled={opening} onclick={() => camera.click()}>
				Take a photo
			</button>
			<button type="button" class="link" disabled={opening} onclick={example}
				>Try the example</button
			>
			{#if problem}<p class="problem" role="alert">{problem}</p>{/if}
			<p class="muted">Your photo stays on this device.</p>
		</div>
	{/if}
	<input
		bind:this={library}
		type="file"
		accept="image/*"
		aria-label="Photo"
		hidden
		onchange={picked}
	/>
	<input
		bind:this={camera}
		type="file"
		accept="image/*"
		capture="environment"
		aria-label="Camera"
		hidden
		onchange={picked}
	/>

	<div class="results">
		{#if reading}
			<section aria-label="Reading">
				<div class="color">
					<span class="swatch" style:background={code}></span>
					<span class="code">{code.toUpperCase()}</span>
					<button type="button" class="pill small" onclick={keep}>Keep</button>
				</div>
				<Gauges {reading} swatch={code} />
				<p class="muted note">
					This reads the photo, not the scene. Light and the camera shift colors.
				</p>
			</section>

			<section aria-labelledby="recipe">
				<h2 id="recipe">Paint recipe</h2>
				<label class="line">
					Paint line
					<select bind:value={line} onchange={() => saveLine(line)}>
						{#each LINE_GROUPS as group (group.label)}
							<optgroup label={group.label}>
								{#each group.lines as option (option.id)}
									<option value={option.id}>{option.label}</option>
								{/each}
							</optgroup>
						{/each}
					</select>
				</label>
				{#if recipe}
					<div class="recipe" role="status">
						{@render pair(recipe)}
						<span class="words">
							<span class="main">{recipe.main}</span>
							<span class="muted">{recipe.sub}</span>
							<span class="muted">{recipe.match}</span>
						</span>
					</div>
					<button type="button" class="pill quiet" disabled={recipeSaved} onclick={saveRecipe}>
						{recipeSaved ? 'Recipe saved' : 'Save recipe'}
					</button>
					<p class="muted note">Calculated from the pigments. Test a dab before mixing a lot.</p>
				{:else}
					<button type="button" class="pill quiet" onclick={() => (asked = code)}>
						Get paint recipe
					</button>
				{/if}
			</section>
		{/if}

		{#if recipes.length}
			<section aria-labelledby="recipes">
				{@render listHead('recipes', 'Saved recipes', () => recipesAsText(recipes), clearRecipes)}
				<ul>
					{#each recipes as r (r.id)}
						<li>
							{@render pair(r)}
							<span class="words">
								<span>{r.main}</span>
								<span class="muted">{r.line} · {r.match}</span>
							</span>
							{@render cross(`Remove ${r.main}`, () => removeRecipe(r))}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if kept.length}
			<section aria-labelledby="kept">
				{@render listHead('kept', 'Kept', () => asText(kept), clear)}
				<ul>
					{#each kept as k (k.id)}
						<li>
							<span class="swatch" style:background={k.hex}></span>
							<span class="words">
								<span>{describe(k)}</span>
								<span class="muted">{k.hex.toUpperCase()} · {numbers(k)}</span>
							</span>
							{@render cross(`Remove ${describe(k)}`, () => remove(k))}
						</li>
					{/each}
				</ul>
			</section>
		{/if}
		<p class="muted status" role="status">{status}</p>
	</div>
</main>

<style>
	main {
		display: flex;
		flex-direction: column;
		gap: 20px;
		max-width: 560px;
		margin: 0 auto;
		padding: max(16px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom));
	}

	header,
	.color,
	.kept-head,
	li {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	header {
		justify-content: space-between;
		min-height: 44px;
	}

	h1 {
		margin: 0;
		font-size: 28px;
		line-height: 1.2;
	}

	h2 {
		flex: 1;
		margin: 0;
		font-size: 17px;
	}

	p {
		margin: 0;
	}

	.muted {
		font-size: 14px;
		color: var(--text-secondary);
	}

	.problem {
		color: var(--danger);
	}

	.start {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.start p:first-child {
		margin-bottom: 12px;
		font-size: 17px;
	}

	.start .link {
		align-self: center;
	}

	.start .muted {
		text-align: center;
	}

	button {
		font: inherit;
		color: inherit;
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.5;
		cursor: default;
	}

	.pill {
		min-height: 56px;
		padding: 0 28px;
		border: 1.5px solid var(--text);
		border-radius: 28px;
		background: var(--text);
		color: var(--bg);
		font-size: 17px;
		font-weight: 600;
	}

	.pill.quiet {
		background: none;
		color: var(--text);
	}

	.pill.small {
		min-height: 44px;
		margin-left: auto;
		padding: 0 22px;
		font-size: 15px;
	}

	.link {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 15px;
		font-weight: 600;
	}

	.link:hover {
		text-decoration: underline;
		text-underline-offset: 4px;
	}

	:is(button, input, select):focus-visible {
		outline: 3px solid var(--text);
		outline-offset: 3px;
	}

	.picture,
	.results,
	section {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}

	.results {
		gap: 24px;
	}

	.size {
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 14px;
	}

	.size input {
		flex: 1;
		min-width: 0;
		height: 44px;
		margin: 0;
		accent-color: var(--text);
	}

	.code {
		font-size: 17px;
		font-weight: 600;
	}

	.swatch {
		flex: none;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px var(--ring);
	}

	.wheel {
		display: none;
		margin-top: -16px;
		text-align: center;
	}

	/* Only where there's a mouse or trackpad. */
	@media (hover: hover) and (pointer: fine) {
		.wheel {
			display: block;
		}
	}

	.line {
		display: flex;
		align-items: center;
		gap: 16px;
		font-size: 14px;
	}

	select {
		flex: 1;
		min-width: 0;
		height: 44px;
		padding: 0 8px;
		border: 1px solid var(--line);
		border-radius: 8px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 16px;
	}

	.recipe {
		display: flex;
		gap: 16px;
	}

	.main {
		font-size: 17px;
		font-weight: 600;
	}

	.pair {
		display: flex;
		flex: none;
		width: 72px;
		height: 44px;
		overflow: hidden;
		border-radius: 8px;
		box-shadow: inset 0 0 0 1px var(--ring);
	}

	.pair span {
		flex: 1;
	}

	.note {
		text-align: center;
	}

	.kept-head {
		gap: 20px;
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

	.words {
		display: flex;
		flex: 1;
		flex-direction: column;
		min-width: 0;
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

	.remove path {
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}

	/* On a wide window the photo stays put at the left while the readings scroll. */
	@media (min-width: 900px) {
		main.reading {
			display: grid;
			grid-template-columns: minmax(0, 1.4fr) minmax(380px, 1fr);
			column-gap: 40px;
			align-items: start;
			max-width: 1240px;
		}

		.reading header {
			grid-column: 1 / -1;
		}

		.reading .picture {
			position: sticky;
			top: 20px;
			--room: 74svh;
		}
	}
</style>
