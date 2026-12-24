<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRANDS, LINE_IDS } from '#lib/engine/index.ts';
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

	function setKind(next: PaletteKind | 'all') {
		kind = next;
		fetchPage();
	}

	const openLinks: Record<string, HTMLAnchorElement | undefined> = $state({});

	async function copy(p: PublicPalette) {
		copying = p.id;
		copyMessage = null;
		const result = await palettes.copy(p.id);
		copying = '';
		if (result.ok && result.palette) {
			copies[p.id] = result.palette.id;
			// The Copy button is gone; keep focus on this palette, at the link to the copy.
			await tick();
			openLinks[p.id]?.focus();
		} else copyMessage = { id: p.id, text: result.message ?? 'That didn’t copy. Try again.' };
	}

	const LINES: Record<string, string> = Object.fromEntries(
		LINE_IDS.map((id) => [id, BRANDS[id].short])
	);

	onMount(() => {
		fetchPage();
		return () => clearTimeout(typing);
	});
</script>

<svelte:head>
	<title>Public palettes · Hue &amp; Value</title>
</svelte:head>

<Overlay title="Public palettes" close="Close" onclose={close}>
	<label class="field">
		<span class="visually-hidden">Search by name</span>
		<input
			type="search"
			bind:value={q}
			oninput={search}
			maxlength="60"
			placeholder="Search by name"
		/>
	</label>
	<div class="filter">
		<Choice
			label="Kind"
			hideLabel
			options={[
				{ id: 'all', label: 'Any' },
				{ id: 'monochrome', label: 'One color' },
				{ id: 'limited', label: 'Limited' }
			]}
			value={kind}
			onchange={setKind}
		/>
	</div>

	{#if message}<p class="message" role="alert">{message}</p>{/if}
	{#if loaded && !list.length && !loading}
		<p class="muted small">
			{q.trim() || kind !== 'all'
				? 'No shared palettes match.'
				: 'No one has shared a palette yet.'}
		</p>
	{/if}

	{#if list.length}
		<div class="list">
			{#each list as p (p.id)}
				<article class="palette" aria-label={p.name}>
					<span class="title">
						<span class="name">{p.name}</span>
						{#if copies[p.id]}
							<span class="copied">
								<span class="muted small" role="status">Copied</span>
								<a
									bind:this={openLinks[p.id]}
									class="hand-link"
									href={resolve('/palettes/[id]', { id: copies[p.id] })}
									aria-label="Open your copy">Open</a
								>
							</span>
						{:else if account.signedIn}
							<button
								type="button"
								class="copy"
								disabled={copying === p.id}
								onclick={() => copy(p)}
							>
								{#if copying === p.id}Copying…{:else}Copy<span class="visually-hidden">
										to my palettes</span
									>{/if}
							</button>
						{/if}
					</span>
					<span class="muted small">
						{p.author ? `Shared by ${p.author}` : 'Shared without a name'} · {LINES[p.line] ??
							p.line}
					</span>
					<PaletteTubes line={p.line} tubes={p.tubes} />
					{#if copyMessage?.id === p.id}
						<p class="message" role="alert">{copyMessage.text}</p>
					{/if}
				</article>
			{/each}
		</div>
	{/if}

	<!-- Show more stays put while the next page loads, so focus isn't lost. -->
	{#if next}
		<button
			type="button"
			class="hand-link more"
			aria-disabled={loading}
			onclick={() => !loading && fetchPage(next)}
		>
			{loading ? 'Looking…' : 'Show more'}
		</button>
	{/if}
	<p class="muted small" class:visually-hidden={!loading || next} role="status">
		{loading ? 'Looking…' : ''}
	</p>

	{#if !account.signedIn}
		<div class="end">
			<p class="muted small">Sign in to copy a palette into your own and use it in your studies.</p>
			<a class="button" href={resolve('/account')}>Sign in</a>
		</div>
	{/if}
</Overlay>

<style>
	.field input {
		height: 48px;
		border-radius: 24px;
	}

	.filter {
		margin: -8px 0;
	}

	.small {
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.list {
		display: flex;
		flex-direction: column;
	}

	.palette {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding: 14px 0;
		border-bottom: 1px solid var(--line);
	}

	.title {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	.name {
		font-size: 1.0625rem;
		font-weight: 500;
	}

	.copy {
		flex: none;
		min-height: 36px;
		padding: 0 14px;
		border: 0;
		border-radius: 18px;
		background: var(--control);
		color: var(--text);
		font-size: 0.875rem;
		font-weight: 600;
	}

	.copy:not(:disabled):hover {
		background: var(--line);
	}

	.copied {
		flex: none;
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.copied .hand-link {
		min-height: 36px;
		font-size: 0.875rem;
	}

	.more {
		align-self: center;
	}

	.end {
		display: flex;
		flex-direction: column;
		gap: 12px;
		margin-top: auto;
	}

	.end p {
		margin: 0;
	}
</style>
