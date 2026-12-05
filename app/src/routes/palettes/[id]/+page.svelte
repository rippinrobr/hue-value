<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { matchingPaint, type BrandId, type SearchItem } from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import {
		palettes,
		type PaletteKind,
		type PaletteRole,
		type PaletteTubeInput
	} from '#lib/palettes.svelte.ts';
	import { pigments, tube, tubeColor } from '#lib/tubes.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import ColorPicker from '#lib/panels/ColorPicker.svelte';

	const id = $derived(page.params.id ?? 'new');
	const isNew = $derived(id === 'new');

	let name = $state('');
	let line = $state<BrandId>('artisan');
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

	/** Swaps each tube for the same paint in the other brand, where it has one. */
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
		if (dropped.length) note = `No match in the other brand, so removed: ${dropped.join(', ')}.`;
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
		goto(resolve('/palettes'), { replaceState: true });
	}

	async function del() {
		if (!confirm(`Delete “${name}”? This can’t be undone.`)) return;
		busy = true;
		const result = await palettes.remove(id);
		busy = false;
		if (!result.ok) message = result.message ?? 'That didn’t delete. Try again.';
		else goto(resolve('/palettes'), { replaceState: true });
	}
</script>

<svelte:head>
	<title>{isNew ? 'New palette' : name || 'Palette'} · Hue &amp; Value</title>
</svelte:head>

<div inert={picking}>
	<Overlay
		title={isNew ? 'New palette' : 'Edit palette'}
		close="close"
		onclose={() => goto(resolve('/palettes'))}
	>
		{#if !account.signedIn}
			<div class="card box"><p>Sign in to save your own palettes.</p></div>
			<a class="button" href={resolve('/account')}>Sign in</a>
		{:else if ready}
			<label class="field">
				<span>name</span>
				<input type="text" bind:value={name} maxlength="60" placeholder="Ultramarine study" />
			</label>
			<Choice
				label="Brand"
				options={[
					{ id: 'artisan', label: 'W&N Artisan' },
					{ id: 'cobra', label: 'Cobra' }
				]}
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
			<p class="hand-note">
				{kind === 'monochrome'
					? 'one main tube and white; a darkener deepens the darks in the same family, a partner is its complement'
					: '2 to 6 tubes and white, mixed like the Zorn palette'}
			</p>
			{#if note}<p class="muted small" role="status">{note}</p>{/if}

			<div class="card tubes">
				{#each tubes as t, i (t.item)}
					{@const paint = tube(line, t.item)}
					<div class="row">
						{#if paint}<span class="dab big" style:background={tubeColor(paint)}></span>{/if}
						<span class="words">
							<span class="name">{paint?.name ?? t.item}</span>
							<span class="codes">{paint ? pigments(paint.code) : ''}</span>
							{#if kind === 'monochrome'}
								<span class="roles" role="group" aria-label="Role of {paint?.name ?? t.item}">
									{#each ROLES as role (role)}
										<button
											type="button"
											aria-pressed={t.role === role}
											onclick={() => setRole(i, role)}>{role}</button
										>
									{/each}
								</span>
							{/if}
						</span>
						<button
							type="button"
							class="remove"
							aria-label="Remove {paint?.name ?? t.item}"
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
					</div>
				{/each}
				{#if tubes.length < MAX[kind]}
					<button type="button" class="hand-link add" onclick={() => (picking = true)}>
						+ add a tube
					</button>
				{/if}
			</div>

			<label class="card share">
				<input
					type="checkbox"
					bind:checked={isPublic}
					aria-labelledby="share-title"
					aria-describedby="share-note"
				/>
				<span class="words">
					<span class="name" id="share-title">Share in public palettes</span>
					<span class="muted small" id="share-note">
						Anyone can see and copy it{account.user?.displayName
							? `, with your name, ${account.user.displayName}`
							: ', with no name: add one on your account'}.
					</span>
				</span>
			</label>

			{#if message}<p class="message" role="alert">{message}</p>{/if}
			<div class="actions-row">
				{#if !isNew}
					<button type="button" class="button soft" disabled={busy} onclick={del}>Delete</button>
				{/if}
				<button type="button" class="button grow" disabled={busy || !!missing} onclick={save}>
					{busy ? 'Saving…' : missing ? `To save, ${missing}` : 'Save palette'}
				</button>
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
	.box {
		padding: 14px 16px;
	}

	.small {
		font-size: 13px;
	}

	.tubes {
		display: flex;
		flex-direction: column;
		padding: 4px 14px;
	}

	.row {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 64px;
		padding: 8px 0;
		border-bottom: 1px solid var(--line);
	}

	.dab.big {
		width: 36px;
		height: 30px;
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

	.codes {
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--text-secondary);
	}

	/* The tube's role, circled in pencil like any other choice. */
	.roles {
		display: flex;
		flex-wrap: wrap;
		gap: 0 2px;
	}

	.roles button {
		min-height: 36px;
		padding: 0 8px;
		border: 2px solid transparent;
		border-radius: 50% 46% 52% 48% / 60% 55% 45% 40%;
		background: none;
		color: var(--text-secondary);
		font-family: var(--font-hand);
		font-size: 16px;
	}

	.roles button[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
		font-weight: 700;
	}

	.remove {
		flex: none;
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
	}

	.share {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 12px 14px;
	}

	.share input {
		flex: none;
		width: 22px;
		height: 22px;
		accent-color: var(--accent);
	}

	.actions-row {
		display: flex;
		gap: 10px;
	}

	.actions-row .grow {
		flex: 1;
	}
</style>
