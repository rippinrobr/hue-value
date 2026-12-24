<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import {
		BRANDS,
		MEDIA,
		PAINT_MEDIA,
		fitLine,
		lineOptions,
		matchingPaint,
		type BrandId,
		type Medium,
		type SearchItem
	} from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import {
		palettes,
		type PaletteKind,
		type PaletteRole,
		type PaletteTubeInput
	} from '#lib/palettes.svelte.ts';
	import { pigments, tube, tubeColor } from '#lib/tubes.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import Toggle from '#lib/components/Toggle.svelte';
	import ColorPicker from '#lib/panels/ColorPicker.svelte';

	// Opened from My palettes, leaving steps back to it, so My palettes' own Close then goes
	// back to wherever it was opened from. Opened from its address, it goes to My palettes.
	let fromList = $state(false);
	afterNavigate(({ from, type }) => {
		if (type !== 'enter') fromList = from?.route.id === '/palettes';
	});
	const leave = () =>
		fromList ? history.back() : goto(resolve('/palettes'), { replaceState: true });

	const id = $derived(page.params.id ?? 'new');
	const isNew = $derived(id === 'new');

	let name = $state('');
	// A new palette starts in the study's medium, on its line.
	let line = $state<BrandId>(
		fitLine(studio.settings.brand, studio.paletteMedium, studio.hiddenLines)
	);
	/** The palette's medium is its line's. */
	const medium = $derived(BRANDS[line]?.medium ?? PAINT_MEDIA[0]);
	let kind = $state<PaletteKind>('monochrome');
	let tubes = $state<PaletteTubeInput[]>([]);
	let isPublic = $state(false);
	let picking = $state(false);
	let busy = $state(false);
	let message = $state('');
	let note = $state('');
	let ready = $state(false);

	onMount(async () => {
		if (!isNew) {
			if (!palettes.find(id)) await palettes.load();
			const p = palettes.find(id);
			if (p) {
				name = p.name;
				line = p.line as BrandId;
				kind = p.kind;
				tubes = p.tubes.map((t) => ({ item: t.item, role: t.role }));
				isPublic = p.isPublic;
			} else {
				message = palettes.message || 'You have no palette with that id.';
			}
		}
		ready = true;
	});

	const MAX: Record<PaletteKind, number> = { monochrome: 3, limited: 6 };
	const ROLES: PaletteRole[] = ['main', 'darkener', 'partner'];

	// What still stops it saving, in words, or '' when it's ready.
	const missing = $derived.by(() => {
		if (!name.trim()) return 'give it a name';
		if (kind === 'monochrome' && !tubes.some((t) => t.role === 'main')) return 'add its main tube';
		if (kind === 'limited' && tubes.length < 2) return 'add 2 to 6 tubes';
		return '';
	});

	/** The role a new tube takes: main first, then darkener, then partner. */
	function nextRole(): PaletteRole {
		if (kind === 'limited') return 'main';
		return ROLES.find((r) => !tubes.some((t) => t.role === r)) ?? 'main';
	}

	function add(item: SearchItem) {
		picking = false;
		if (tubes.some((t) => t.item === item.paint.id) || tubes.length >= MAX[kind]) return;
		tubes = [...tubes, { item: item.paint.id, role: nextRole() }];
	}

	function remove(i: number) {
		tubes = tubes.filter((_, k) => k !== i);
	}

	/** Gives a tube a role; whichever tube had it takes this tube's old role. */
	function setRole(i: number, role: PaletteRole) {
		const old = tubes[i].role;
		tubes = tubes.map((t, k) =>
			k === i ? { ...t, role } : t.role === role ? { ...t, role: old } : t
		);
	}

	function setKind(next: PaletteKind) {
		note = '';
		if (next === 'limited') {
			tubes = tubes.map((t) => ({ ...t, role: 'main' as const }));
		} else {
			if (tubes.length > 3) note = `Kept the first 3 tubes; a one-color palette has at most 3.`;
			tubes = tubes.slice(0, 3).map((t, i) => ({ ...t, role: ROLES[i] }));
		}
		kind = next;
	}

	/** Moves to another medium: its line from the same maker where there is one. */
	function setMedium(next: Medium) {
		setLine(fitLine(line, next, studio.hiddenLines));
	}

	/** Swaps each tube for the same paint in the new line, where it has one. */
	function setLine(next: BrandId) {
		note = '';
		const moved: PaletteTubeInput[] = [];
		const dropped: string[] = [];
		for (const t of tubes) {
			const same = matchingPaint(t.item, line, next);
			if (same && !moved.some((m) => m.item === same)) moved.push({ ...t, item: same });
			else dropped.push(tube(line, t.item)?.name ?? t.item);
		}
		if (kind === 'monochrome' && moved.length && !moved.some((t) => t.role === 'main')) {
			moved[0].role = 'main';
		}
		if (dropped.length)
			note = `No match in ${BRANDS[next].short}, so removed: ${dropped.join(', ')}.`;
		tubes = moved;
		line = next;
	}

	async function save() {
		busy = true;
		message = '';
		const result = await palettes.save(
			{ name, line, kind, tubes, isPublic },
			isNew ? undefined : id
		);
		busy = false;
		if (!result.ok) {
			message = result.message ?? 'That didn’t save. Try again.';
			return;
		}
		leave();
	}

	async function del() {
		if (!confirm(`Delete “${name}”? This can’t be undone.`)) return;
		busy = true;
		const result = await palettes.remove(id);
		busy = false;
		if (!result.ok) message = result.message ?? 'That didn’t delete. Try again.';
		else leave();
	}
</script>

<svelte:head>
	<title>{isNew ? 'New palette' : name || 'Palette'} · Hue &amp; Value</title>
</svelte:head>

<div inert={picking}>
	<Overlay title={isNew ? 'New palette' : 'Edit palette'} close="Close" onclose={leave}>
		{#if !account.signedIn}
			<p class="muted small">Sign in to save your own palettes.</p>
			<div class="end"><a class="button" href={resolve('/account')}>Sign in</a></div>
		{:else if ready}
			<label class="title-field">
				<span class="visually-hidden">Name</span>
				<input type="text" bind:value={name} maxlength="60" placeholder="Name this palette" />
			</label>
			<Choice
				label="Medium"
				options={PAINT_MEDIA.map((id) => ({ id, label: MEDIA[id].label }))}
				value={medium}
				onchange={setMedium}
			/>
			<div class="pair">
				<Choice
					label="Line"
					options={lineOptions(medium, studio.hiddenLines, line)}
					value={line}
					onchange={setLine}
				/>
				<Choice
					label="Kind"
					options={[
						{ id: 'monochrome', label: 'One color' },
						{ id: 'limited', label: 'Limited' }
					]}
					value={kind}
					onchange={setKind}
				/>
			</div>
			<p class="muted small" class:visually-hidden={!note} role="status">{note}</p>

			<div class="tubes">
				{#each tubes as t, i (t.item)}
					{@const paint = tube(line, t.item)}
					{@const label = paint?.name ?? t.item}
					<div class="tube">
						<span class="head">
							<span
								class="dot"
								style:background={paint ? tubeColor(paint) : 'transparent'}
								aria-hidden="true"
							></span>
							<span class="words">
								<span class="name">{label}</span>
								<span class="muted small">{paint ? pigments(paint.code) : ''}</span>
							</span>
							<button
								type="button"
								class="remove"
								aria-label="Remove {label}"
								onclick={() => remove(i)}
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
						</span>
						{#if kind === 'monochrome'}
							<span class="roles" role="group" aria-label="Role of {label}">
								{#each ROLES as role (role)}
									<button
										type="button"
										aria-pressed={t.role === role}
										onclick={() => setRole(i, role)}>{role}</button
									>
								{/each}
							</span>
						{/if}
					</div>
				{/each}
			</div>
			{#if tubes.length < MAX[kind]}
				<button type="button" class="hand-link add" onclick={() => (picking = true)}>
					+ Add a tube
				</button>
			{/if}

			<Toggle
				label="Share publicly"
				note={`Anyone can copy it${
					account.user?.displayName
						? `, with your name, ${account.user.displayName}`
						: ', with no name: add one on your account'
				}.`}
				checked={isPublic}
				onchange={(on) => (isPublic = on)}
			/>

			{#if message}<p class="message" role="alert">{message}</p>{/if}
			<div class="end">
				<button type="button" class="button" disabled={busy || !!missing} onclick={save}>
					{busy ? 'Saving…' : missing ? `To save, ${missing}` : 'Save'}
				</button>
				{#if !isNew}
					<button type="button" class="hand-link delete" disabled={busy} onclick={del}>
						Delete palette
					</button>
				{/if}
			</div>
		{/if}
	</Overlay>
</div>

<!-- After the editor, so it opens on top of it. -->
{#if picking}
	<ColorPicker
		brand={line}
		chosen={tubes.map((t) => t.item)}
		onpick={add}
		onclose={() => (picking = false)}
	/>
{/if}

<style>
	.small {
		font-size: 0.875rem;
		line-height: 1.4;
	}

	.title-field input {
		width: 100%;
		height: 52px;
		padding: 0;
		border: 0;
		border-bottom: 1px solid var(--text);
		border-radius: 0;
		background: transparent;
		color: var(--text);
		font-size: 1.375rem;
		font-weight: 600;
	}

	.title-field input::placeholder {
		color: var(--text-secondary);
	}

	.pair {
		display: flex;
		flex-wrap: wrap;
		gap: 16px 28px;
	}

	.tubes {
		display: flex;
		flex-direction: column;
		margin-top: -8px;
	}

	.tube {
		display: flex;
		flex-direction: column;
		padding: 10px 0;
		border-bottom: 1px solid var(--line);
	}

	.head {
		display: grid;
		grid-template-columns: 28px 1fr 44px;
		gap: 14px;
		align-items: center;
	}

	.dot {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px var(--m-ring);
	}

	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.name {
		font-size: 1rem;
		font-weight: 500;
	}

	/* The tube's role as words, the chosen one underlined. */
	.roles {
		display: flex;
		flex-wrap: wrap;
		gap: 0 22px;
		padding-left: 42px;
	}

	.roles button {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--text-secondary);
		font-size: 0.875rem;
	}

	.roles button[aria-pressed='true'] {
		color: var(--text);
		font-weight: 600;
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 6px;
	}

	.remove {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--text-secondary);
	}

	.add {
		align-self: flex-start;
		margin: -12px 0;
	}

	.end {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-top: auto;
	}

	.delete {
		align-self: center;
		color: var(--danger);
	}

	.delete:hover {
		color: var(--danger);
		text-decoration: underline;
	}
</style>
