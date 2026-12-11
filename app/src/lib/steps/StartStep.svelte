<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { resolve } from '$app/paths';
	import { goToStep } from '#lib/nav.ts';
	import { MEDIUM_OPTIONS, type Medium } from '#lib/engine/index.ts';
	import { firstStep } from '#lib/study-steps.ts';
	import Choice from '#lib/components/Choice.svelte';

	let library = $state<HTMLInputElement>();
	let camera = $state<HTMLInputElement>();

	async function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const opened = await studio.openFile(input.files?.[0]);
		input.value = '';
		if (opened) goToStep(firstStep(studio.settings.med, studio.remember));
	}

	// What happens next in each medium, under the list.
	const PAINT_NOTE = 'You will pick a palette, check the values, then get a recipe for each one.';
	const NOTES: Partial<Record<Medium, string>> = {
		acrylic: 'Acrylic dries a little darker, so the recipes are set slightly lighter.',
		charcoal: 'No paint. Each value gets a charcoal and a pressure.',
		graphite: 'No paint. Each value gets a pencil grade, from 2H to 8B, and a pressure.'
	};
	const note = $derived(NOTES[studio.defaultMedium] ?? PAINT_NOTE);

	// Just signed in or signed up: say so for a few seconds.
	$effect(() => {
		if (!account.welcome) return;
		const timer = setTimeout(() => (account.welcome = null), 6000);
		return () => clearTimeout(timer);
	});
	const firstName = $derived(account.user?.displayName.split(' ')[0] ?? '');

	async function example() {
		// The example brings its own palette, so the Palette step is skipped.
		if (await studio.openExample()) goToStep(firstStep(studio.settings.med, true));
	}

	// While a photo opens the buttons stay focusable but do nothing, so focus stays put.
	function unlessOpening(action: () => void) {
		return () => {
			if (!studio.opening) action();
		};
	}
</script>

<main class="start">
	<div class="top">
		<span class="brand">Hue &amp; Value</span>
		<span class="links">
			<!-- Signing in is optional; once in, this names the account and leads to it. -->
			<a class="hand-link account" href={resolve('/account')}>
				{account.user ? account.user.displayName || 'Your account' : 'Sign in'}
			</a>
			<a class="settings" aria-label="Settings" href={resolve('/settings')}>
				<svg
					width="22"
					height="22"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.6"
					stroke-linecap="round"
					aria-hidden="true"
					><path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"
					></circle><circle cx="8" cy="17" r="2"></circle></svg
				>
			</a>
		</span>
	</div>

	<!-- A live region that's always there, so the confirmation is read out when it appears. -->
	<div class="welcome-slot" role="status">
		{#if account.welcome && account.user}
			<p class="welcome">
				<svg
					width="18"
					height="18"
					viewBox="0 0 16 16"
					fill="none"
					stroke="currentColor"
					stroke-width="2.4"
					stroke-linecap="round"
					aria-hidden="true"><path d="M2 9l4 4 8-10"></path></svg
				>
				{#if account.welcome === 'signup'}
					Account created. Welcome{firstName ? `, ${firstName}` : ''}.
				{:else}
					Signed in. Welcome back{firstName ? `, ${firstName}` : ''}.
				{/if}
			</p>
		{/if}
	</div>

	<h1>What are we <span class="line">creating today?</span></h1>

	<!-- The medium comes first: it decides the paints, the steps and the mixes. -->
	<Choice
		label="Working in"
		look="rows"
		options={MEDIUM_OPTIONS}
		value={studio.defaultMedium}
		onchange={(medium) => studio.setMedium(medium)}
		disabled={studio.opening}
	/>
	<p class="medium-note">{note}</p>

	{#if studio.message}
		<p class="message" role="alert">{studio.message}</p>
	{/if}

	<div class="buttons">
		<!-- Always there, so it's read out when it appears. -->
		<div class="opening" aria-live="polite">
			{#if studio.opening}<p class="hand-note">opening the photo…</p>{/if}
		</div>
		<!-- One black button; the camera and the example are links under it. -->
		<button
			type="button"
			class="button"
			aria-disabled={studio.opening}
			onclick={unlessOpening(() => library?.click())}>Choose a photo</button
		>
		<div class="others">
			<button
				type="button"
				class="hand-link"
				aria-disabled={studio.opening}
				onclick={unlessOpening(() => camera?.click())}>Take a photo</button
			>
			<button
				type="button"
				class="hand-link"
				aria-disabled={studio.opening}
				onclick={unlessOpening(example)}>Try the example</button
			>
		</div>
		<p class="privacy">Photos stay on this device.</p>
	</div>
	<input bind:this={library} type="file" accept="image/*" hidden onchange={picked} />
	<input
		bind:this={camera}
		type="file"
		accept="image/*"
		capture="environment"
		hidden
		onchange={picked}
	/>
</main>

<style>
	.start {
		display: flex;
		flex-direction: column;
		gap: 20px;
		width: 100%;
		max-width: 520px;
		min-height: 100dvh;
		margin: 0 auto;
		padding: max(12px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right))
			max(24px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left));
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.brand {
		font-size: 16px;
		font-weight: 600;
	}

	.links {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.account {
		overflow: hidden;
		max-width: 50vw;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.settings {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		margin-right: -10px;
		color: var(--text);
	}

	.welcome-slot:empty {
		display: none;
	}

	.welcome {
		display: flex;
		align-items: center;
		gap: 8px;
		font-weight: 500;
		animation: fade 6s ease forwards;
	}

	.welcome svg {
		flex: none;
	}

	@keyframes fade {
		0%,
		85% {
			opacity: 1;
		}
		100% {
			opacity: 0;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.welcome {
			animation: none;
		}
	}

	h1 {
		margin-top: 24px;
	}

	/* The title breaks where the design does, and reads as one sentence. */
	.line {
		display: block;
	}

	.medium-note {
		font-size: 14px;
		line-height: 1.45;
		color: var(--text-secondary);
	}

	.buttons {
		display: flex;
		flex-direction: column;
		gap: 4px;
		margin-top: auto;
	}

	.others {
		display: flex;
		justify-content: center;
		gap: 28px;
	}

	.buttons [aria-disabled='true'] {
		pointer-events: none;
	}

	.opening {
		text-align: center;
	}

	/* Empty, it takes no room but stays a live region. */
	.opening:empty {
		margin-bottom: -4px;
	}

	.privacy {
		text-align: center;
		font-size: 13px;
		color: var(--text-secondary);
	}
</style>
