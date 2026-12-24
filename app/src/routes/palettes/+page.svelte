<script module lang="ts">
	let openedInApp = false;
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { BRANDS, LINE_IDS, MEDIA, PAINT_MEDIA, lineMedium } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import PaletteTubes from '#lib/components/PaletteTubes.svelte';

	// Close goes back to where My palettes was opened from: the account, a study, or the start
	// screen when it was opened from its address. Coming back from a palette or the shared ones
	// keeps what that was.
	afterNavigate(({ from, type }) => {
		if (type === 'enter') openedInApp = false;
		else if (!from?.route.id?.startsWith('/palettes')) openedInApp = true;
	});
	const close = () => (openedInApp ? history.back() : goto(resolve('/')));

	onMount(() => {
		palettes.load();
	});

	const LINES: Record<string, string> = Object.fromEntries(
		LINE_IDS.map((id) => [id, BRANDS[id].short])
	);

	/** The palettes by medium, the study's first, then the rest in the start screen's order.
	 * Palettes on a line this app doesn't know yet come last. */
	const groups = $derived.by(() => {
		const order = [studio.paletteMedium, ...PAINT_MEDIA.filter((m) => m !== studio.paletteMedium)];
		const known = order.map((m) => ({
			id: m as string,
			title: MEDIA[m].label,
			list: palettes.list.filter((p) => lineMedium(p.line) === m)
		}));
		const other = palettes.list.filter((p) => !lineMedium(p.line));
		return [...known, { id: 'other', title: 'Other', list: other }].filter((g) => g.list.length);
	});

	/** "One color · Artisan · shared", or "3 tubes · Cobra · not sent yet". */
	function meta(p: (typeof palettes.list)[number]) {
		const parts = [
			p.kind === 'monochrome' ? 'One color' : `${p.tubes.length} tubes`,
			LINES[p.line] ?? p.line
		];
		if (palettes.isPending(p.id)) parts.push('not sent yet');
		else if (p.isPublic) parts.push('shared');
		return parts.join(' · ');
	}
</script>

<svelte:head>
	<title>My palettes · Hue &amp; Value</title>
</svelte:head>

<Overlay title="My palettes" close="Close" onclose={close}>
	{#if !account.signedIn}
		<p class="muted small intro">Sign in to save your own palettes and use them on every device.</p>
		<a class="hand-link left" href={resolve('/palettes/public')}>Browse palettes others share</a>
		<div class="end"><a class="button" href={resolve('/account')}>Sign in</a></div>
	{:else}
		{#if palettes.pending}
			<p class="muted small intro" role="status">
				{palettes.pending === 1
					? 'One change is saved here and goes'
					: `${palettes.pending} changes are saved here and go`} to your account when you’re back online.
			</p>
		{/if}
		{#if palettes.message}<p class="message" role="alert">{palettes.message}</p>{/if}
		{#if palettes.loaded && !palettes.list.length}
			<p class="muted small">No palettes yet. Make one from the tubes you own.</p>
		{/if}
		{#each groups as group (group.id)}
			<section class="group" aria-labelledby="medium-{group.id}">
				<h2 id="medium-{group.id}">{group.title}</h2>
				<div class="list">
					{#each group.list as p (p.id)}
						<a class="palette" href={resolve('/palettes/[id]', { id: p.id })}>
							<span class="title">
								<span class="name">{p.name}</span>
								<span class="muted small" aria-hidden="true">›</span>
							</span>
							<span class="muted small">{meta(p)}</span>
							<PaletteTubes line={p.line} tubes={p.tubes} />
						</a>
					{/each}
				</div>
			</section>
		{/each}
		<a class="hand-link left" href={resolve('/palettes/public')}>Browse palettes others share</a>
		<div class="end">
			<a class="button" href={resolve('/palettes/[id]', { id: 'new' })}>New palette</a>
		</div>
	{/if}
</Overlay>

<style>
	.intro {
		margin-top: -8px;
	}

	.small {
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.group h2 {
		margin: 0;
		font-size: 0.9375rem;
		font-weight: 600;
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
		color: var(--text);
		text-decoration: none;
	}

	.title {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 8px;
	}

	.name {
		font-size: 1.0625rem;
		font-weight: 500;
	}

	.left {
		align-self: flex-start;
		margin: -8px 0;
	}

	.end {
		display: flex;
		flex-direction: column;
		margin-top: auto;
	}
</style>
