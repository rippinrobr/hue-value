<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRANDS, type BrandId } from '#lib/engine/index.ts';
	import { account } from '#lib/account.svelte.ts';
	import type { components } from '#lib/api/schema.ts';
	import { palettes, type PaletteKind } from '#lib/palettes.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';
	import PaletteTubes from '#lib/components/PaletteTubes.svelte';

	type PublicPalette = components['schemas']['PublicPalette'];

	const OFFLINE = "Can't reach Hue & Value right now. Check your connection and try again.";

	let cameFromApp = $state(false);
	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});
	const close = () => (cameFromApp ? history.back() : goto(resolve('/palettes')));

	let q = $state('');
	let line = $state<BrandId | 'all'>('all');
	let kind = $state<PaletteKind | 'all'>('all');

	let list = $state<PublicPalette[]>([]);
	let next = $state<string | undefined>();
	let loading = $state(false);
	let loaded = $state(false);
	let message = $state('');
	/** Palette id → the id of this account's copy of it, once copied. */
	let copies = $state<Record<string, string>>({});
	let copying = $state('');
	let copyMessage = $state<{ id: string; text: string } | null>(null);

	/** Counts searches, so an older answer arriving late doesn't replace a newer one. */
	let asked = 0;

	async function fetchPage(cursor?: string) {
		const n = ++asked;
		loading = true;
		message = '';
		let result;
		try {
			result = await account.api.GET('/v1/palettes/public', {
				params: {
					query: {
						q: q.trim() || undefined,
						line: line === 'all' ? undefined : line,
						kind: kind === 'all' ? undefined : kind,
						cursor
					}
				}
			});
		} catch {
			result = null;
		}
		if (n !== asked) return;
		loading = false;
		if (!result?.data) {
			message = result?.error?.message ?? OFFLINE;
			return;
		}
		list = cursor ? [...list, ...result.data.palettes] : result.data.palettes;
		next = result.data.next;
		loaded = true;
	}

	let typing: ReturnType<typeof setTimeout> | undefined;
	function search() {
		clearTimeout(typing);
		typing = setTimeout(() => fetchPage(), 300);
	}

	function setLine(next: BrandId | 'all') {
		line = next;
		fetchPage();
	}

	function setKind(next: PaletteKind | 'all') {
		kind = next;
		fetchPage();
	}

	async function copy(p: PublicPalette) {
		copying = p.id;
		copyMessage = null;
		const result = await palettes.copy(p.id);
		copying = '';
		if (result.ok && result.palette) copies[p.id] = result.palette.id;
		else copyMessage = { id: p.id, text: result.message ?? 'That didn’t copy. Try again.' };
	}

	onMount(() => {
		fetchPage();
		return () => clearTimeout(typing);
	});
</script>

<svelte:head>
	<title>Public palettes · Hue &amp; Value</title>
</svelte:head>

<Overlay title="Public palettes" close="close" onclose={close}>
	<p class="hand-note">palettes painters have shared: copy one to make it your own</p>
	<label class="field">
		<span>search by name</span>
		<input type="search" bind:value={q} oninput={search} maxlength="60" placeholder="Zorn" />
	</label>
	<Choice
		label="Brand"
		options={[
			{ id: 'all', label: 'Any' },
			{ id: 'artisan', label: 'W&N Artisan' },
			{ id: 'cobra', label: 'Cobra' }
		]}
		value={line}
		onchange={setLine}
	/>
	<Choice
		label="Kind"
		options={[
			{ id: 'all', label: 'Any' },
			{ id: 'monochrome', label: 'One color' },
			{ id: 'limited', label: 'Limited' }
		]}
		value={kind}
		onchange={setKind}
	/>

	{#if message}<p class="message" role="alert">{message}</p>{/if}
	{#if loaded && !list.length && !loading}
		<p class="hand-note">
			{q.trim() || line !== 'all' || kind !== 'all'
				? 'no shared palettes match'
				: 'no one has shared a palette yet'}
		</p>
	{/if}

	<div class="list">
		{#each list as p (p.id)}
			<article class="card palette" aria-label={p.name}>
				<span class="title">
					<span class="name">{p.name}</span>
					<span class="count">
						{p.kind === 'monochrome' ? 'one color' : `${p.tubes.length} tubes`}
					</span>
				</span>
				<span class="muted small">
					{BRANDS[p.line as BrandId]?.brand ?? p.line} · {p.author
						? `shared by ${p.author}`
						: 'shared without a name'}
				</span>
				<PaletteTubes line={p.line} tubes={p.tubes} />
				{#if copies[p.id]}
					<p class="done" role="status">
						copied to your palettes:
						<a class="hand-link" href={resolve('/palettes/[id]', { id: copies[p.id] })}>
							open it →
						</a>
					</p>
				{:else if account.signedIn}
					<button
						type="button"
						class="button soft small copy"
						disabled={copying === p.id}
						onclick={() => copy(p)}
					>
						{copying === p.id ? 'Copying…' : 'Copy to my palettes'}
					</button>
				{/if}
				{#if copyMessage?.id === p.id}
					<p class="message" role="alert">{copyMessage.text}</p>
				{/if}
			</article>
		{/each}
	</div>

	{#if loading}
		<p class="hand-note" role="status">looking…</p>
	{:else if next}
		<button type="button" class="button soft" onclick={() => fetchPage(next)}>Show more</button>
	{/if}

	{#if !account.signedIn}
		<div class="card note">
			<p>Sign in to copy a palette into your own and use it in your studies.</p>
		</div>
		<a class="button" href={resolve('/account')}>Sign in</a>
	{/if}
</Overlay>

<style>
	.note {
		padding: 14px 16px;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.palette {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 10px 14px 12px;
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

	.small {
		font-size: 13px;
	}

	.copy {
		align-self: flex-start;
		margin-top: 6px;
	}

	.done {
		margin: 6px 0 0;
		font-family: var(--font-hand);
		font-size: 15px;
		color: var(--accent);
	}
</style>
