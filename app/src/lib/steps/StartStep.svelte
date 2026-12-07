<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { resolve } from '$app/paths';
	import { goToStep } from '#lib/nav.ts';
	import { MEDIUM_OPTIONS, exampleCanvas } from '#lib/engine/index.ts';
	import { firstStep } from '#lib/study-steps.ts';
	import Choice from '#lib/components/Choice.svelte';

	let library = $state<HTMLInputElement>();
	let camera = $state<HTMLInputElement>();
	const preview = exampleCanvas().toDataURL('image/jpeg', 0.85);

	async function picked(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const opened = await studio.openFile(input.files?.[0]);
		input.value = '';
		if (opened) goToStep(firstStep(studio.settings.med, studio.remember));
	}

	// The pencil note's arrow, from the note up to the photo.
	const arrow = 'M4 26C10 12 18 6 32 4M32 4l-7-2M32 4l-4 6';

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
				{account.user ? account.user.displayName || 'your account' : 'sign in'}
			</a>
			<a class="settings" aria-label="Settings" href={resolve('/settings')}>
				<svg
					width="22"
					height="22"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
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
			<p class="welcome card">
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

	<h1>What are we painting today?</h1>

	<!-- The medium comes first: it decides the paints, the steps and the mixes. -->
	<Choice
		label="Working in"
		options={MEDIUM_OPTIONS}
		value={studio.defaultMedium}
		onchange={(medium) => studio.setMedium(medium)}
		disabled={studio.opening}
	/>

	<!-- The example, taped onto the page. -->
	<figure class="photo">
		<img src={preview} alt="Example still life with a sphere and a dark box" />
		<span class="tape left" aria-hidden="true"></span>
		<span class="tape right" aria-hidden="true"></span>
		<figcaption>sphere and box · the example</figcaption>
	</figure>

	<p class="note">
		<svg
			width="36"
			height="30"
			viewBox="0 0 36 30"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			aria-hidden="true"><path d={arrow}></path></svg
		>
		Add your reference. I'll squint at it for you and write down the mixes.
	</p>

	{#if studio.message}
		<p class="message" role="alert">{studio.message}</p>
	{/if}

	<div class="buttons">
		<!-- Always there, so it's read out when it appears. -->
		<div class="opening" aria-live="polite">
			{#if studio.opening}<p class="hand-note">opening the photo…</p>{/if}
		</div>
		<button
			type="button"
			class="button"
			aria-disabled={studio.opening}
			onclick={unlessOpening(() => library?.click())}
		>
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.8"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
				><rect x="3" y="4" width="18" height="16" rx="2"></rect><circle cx="9" cy="10" r="2"
				></circle><path d="M21 16l-5-5L6 20"></path></svg
			>
			Choose a photo
		</button>
		<button
			type="button"
			class="button soft camera"
			aria-disabled={studio.opening}
			onclick={unlessOpening(() => camera?.click())}>Take a photo</button
		>
		<button
			type="button"
			class="hand-link"
			aria-disabled={studio.opening}
			onclick={unlessOpening(example)}>or try the example</button
		>
		<p class="privacy">Your photos stay on this device.</p>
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
		gap: 16px;
		width: 100%;
		max-width: 520px;
		min-height: 100dvh;
		margin: 0 auto;
		padding: max(20px, env(safe-area-inset-top)) max(22px, env(safe-area-inset-right))
			max(20px, env(safe-area-inset-bottom)) max(22px, env(safe-area-inset-left));
	}

	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.brand {
		font-size: 17px;
		font-weight: 700;
	}

	.links {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.account {
		overflow: hidden;
		max-width: 50vw;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 17px;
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

	/* A note pinned under the top bar, ticked in pencil. */
	.welcome {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 14px;
		font-weight: 600;
		animation: fade 6s ease forwards;
	}

	.welcome svg {
		flex: none;
		color: var(--accent);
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
		margin-top: 8px;
		font-size: 40px;
		line-height: 1.05;
	}

	.photo {
		position: relative;
		margin: 12px 8px 0;
		padding: 10px 10px 34px;
		background: var(--surface);
		box-shadow: var(--shadow);
		transform: rotate(-1.5deg);
	}

	.photo img {
		display: block;
		width: 100%;
		height: clamp(180px, 34dvh, 300px);
		object-fit: cover;
	}

	figcaption {
		position: absolute;
		left: 14px;
		bottom: 7px;
		font-family: var(--font-hand);
		font-size: 16px;
		color: var(--text-secondary);
	}

	.tape {
		position: absolute;
		top: -8px;
		width: 74px;
		height: 24px;
		background: var(--fn-tape);
	}

	.tape.left {
		left: -10px;
		transform: rotate(-24deg);
	}

	.tape.right {
		right: -8px;
		transform: rotate(18deg);
	}

	.note {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		padding: 4px 6px 0;
		font-family: var(--font-hand);
		font-size: 18px;
		line-height: 1.3;
		color: var(--accent);
	}

	.note svg {
		flex: none;
	}

	.buttons {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-top: auto;
	}

	.camera {
		min-height: 52px;
	}

	.buttons [aria-disabled='true'] {
		pointer-events: none;
	}

	.opening {
		text-align: center;
		color: var(--accent);
	}

	/* Empty, it takes no room but stays a live region. */
	.opening:empty {
		margin-bottom: -10px;
	}

	.privacy {
		text-align: center;
		font-size: 13px;
		color: var(--text-secondary);
	}

	/* Short landscape phones: the photo smaller, so the buttons stay in view. */
	@media (orientation: landscape) and (max-height: 500px) {
		.photo img {
			height: 40dvh;
		}
	}
</style>
