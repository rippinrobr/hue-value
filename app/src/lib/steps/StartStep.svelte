<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { resolve } from '$app/paths';
	import { goToStep } from '#lib/nav.ts';
	import { MEDIUM_OPTIONS, type Medium } from '#lib/engine/index.ts';
	import { firstStep } from '#lib/study-steps.ts';
	import Choice from '#lib/components/Choice.svelte';
	import { savedStudies, studyName, type StudyListItem } from '#lib/saved-studies.svelte.ts';
	import NameForm from '#lib/components/NameForm.svelte';
	import { studySteps } from '#lib/study-steps.ts';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { wide } from '#lib/layout.svelte.ts';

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

	// Saved studies, newest first. One saved here opens as it was saved, on its last step; one
	// saved on another device, whose photo isn't here, opens to its mixes.
	onMount(() => {
		if (!savedStudies.loaded) savedStudies.load();
	});
	async function reopen(saved: StudyListItem) {
		if (!saved.onDevice) {
			goto(resolve('/studies/[id]', { id: saved.id }));
			return;
		}
		if (await studio.openSaved(saved.id)) {
			goToStep(studySteps(studio.studied.med).at(-1) ?? 'values');
		}
	}
	/** The study being renamed, if any. */
	let renaming = $state<string | null>(null);
	async function rename(id: string, name: string) {
		const failed = await savedStudies.rename(id, name);
		if (!failed) renaming = null;
		return failed;
	}

	async function remove(saved: StudyListItem) {
		const name = studyName(saved);
		const inAccount = !saved.onDevice || (account.signedIn && !!saved.sent);
		const question = !saved.onDevice
			? `Delete “${name}” from your account? Its mixes go from every device.`
			: inAccount
				? `Delete “${name}” from this device and your account? Its photo stays wherever you keep it.`
				: `Delete “${name}” from this device? Its photo stays wherever you keep it.`;
		if (confirm(question)) await savedStudies.remove(saved.id);
	}
	/** "Dec 14", or "Dec 14, 2025" for another year. */
	const when = (iso: string) => {
		const date = new Date(iso);
		return date.toLocaleDateString(undefined, {
			day: 'numeric',
			month: 'short',
			...(date.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' })
		});
	};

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

	<!-- What to start with. On a wide window it takes the left, and saved studies the right. -->
	<div class="begin">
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
	</div>

	{#if savedStudies.all.length || wide.current}
		<section class="saved" aria-labelledby="saved-heading">
			<h2 id="saved-heading">Saved studies</h2>
			{#if !savedStudies.all.length}
				<p class="empty">
					Studies you save show here. Save one from its last step, with Save study.
				</p>
			{/if}
			<ul>
				{#each savedStudies.all as saved (saved.id)}
					<li>
						{#if renaming === saved.id}
							<NameForm
								value={studyName(saved)}
								action="Rename"
								onsave={(name) => rename(saved.id, name)}
								oncancel={() => (renaming = null)}
							/>
						{:else}
							<button
								type="button"
								class="open"
								aria-disabled={studio.opening}
								onclick={unlessOpening(() => reopen(saved))}
							>
								{#if saved.onDevice}
									<img src={saved.thumbnail} alt="" />
								{:else}
									<!-- Saved on another device: the photo stays there. -->
									<span class="no-photo" aria-hidden="true">
										<svg
											width="22"
											height="22"
											viewBox="0 0 24 24"
											fill="none"
											stroke="currentColor"
											stroke-width="1.6"
											stroke-linecap="round"
											stroke-linejoin="round"
											><rect x="3" y="5" width="18" height="14" rx="2"></rect><circle
												cx="9"
												cy="11"
												r="2"
											></circle><path d="M21 16l-5-5-9 8"></path></svg
										>
									</span>
								{/if}
								<span class="words">
									<span class="name">{studyName(saved)}</span>
									<span class="meta">
										{saved.onDevice ? saved.name : 'On another device'} · {when(saved.savedAt)}
									</span>
								</span>
							</button>
							<button
								type="button"
								class="icon"
								aria-label="Rename {studyName(saved)}"
								onclick={() => (renaming = saved.id)}
							>
								<svg
									width="18"
									height="18"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.8"
									stroke-linecap="round"
									stroke-linejoin="round"
									aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"></path></svg
								>
							</button>
							<button
								type="button"
								class="icon delete"
								aria-label="Delete {studyName(saved)}"
								onclick={() => remove(saved)}
							>
								<svg
									width="18"
									height="18"
									viewBox="0 0 24 24"
									fill="none"
									stroke="currentColor"
									stroke-width="1.8"
									stroke-linecap="round"
									aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg
								>
							</button>
						{/if}
					</li>
				{/each}
			</ul>
		</section>
	{/if}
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
	.start,
	.begin {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.begin {
		flex: 1;
	}

	.start {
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
		font-size: 1rem;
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
		font-size: 0.875rem;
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

	.saved h2 {
		margin-bottom: 8px;
		font-size: 0.875rem;
		font-weight: 500;
		color: var(--text-secondary);
	}

	.saved ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.saved li {
		display: flex;
		align-items: center;
		border-top: 1px solid var(--line);
	}

	.open {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 14px;
		min-width: 0;
		min-height: 64px;
		padding: 8px 0;
		border: 0;
		background: none;
		color: var(--text);
		text-align: left;
	}

	.open[aria-disabled='true'] {
		pointer-events: none;
	}

	.open img {
		flex: none;
		width: 48px;
		height: 48px;
		border-radius: 8px;
		object-fit: cover;
	}

	.no-photo {
		display: grid;
		flex: none;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: 8px;
		background: var(--control);
		color: var(--text-secondary);
	}

	.words {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.name,
	.meta {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}

	.meta {
		font-size: 0.8125rem;
		color: var(--text-secondary);
	}

	.saved li :global(.name-form) {
		padding: 16px 0 12px;
	}

	.icon {
		display: grid;
		flex: none;
		place-items: center;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--text-secondary);
	}

	.delete {
		margin-right: -12px;
	}

	.privacy {
		text-align: center;
		font-size: 0.8125rem;
		color: var(--text-secondary);
	}

	.empty {
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--text-secondary);
	}

	/* Wide windows, as in a study: what to start with at the left, saved studies in a column at
	 * the right that scrolls on its own. */
	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.start {
			display: grid;
			grid-template-columns: 1fr clamp(360px, 32vw, 480px);
			grid-template-rows: auto 1fr;
			gap: 0;
			max-width: none;
			padding: 0;
		}

		.top {
			grid-column: 1;
			grid-row: 1;
			padding: max(16px, env(safe-area-inset-top)) 24px 0 max(24px, env(safe-area-inset-left));
		}

		.begin {
			grid-column: 1;
			grid-row: 2;
			justify-content: center;
			width: 100%;
			max-width: 520px;
			margin: 0 auto;
			padding: 24px 48px 64px;
		}

		.begin h1 {
			margin-top: 0;
		}

		.buttons {
			margin-top: 12px;
		}

		.saved {
			grid-column: 2;
			grid-row: 1 / span 2;
			position: sticky;
			top: 0;
			height: 100dvh;
			overflow-y: auto;
			padding: max(24px, env(safe-area-inset-top)) max(28px, env(safe-area-inset-right)) 24px 28px;
			border-left: 1px solid var(--line);
		}

		.saved h2 {
			margin-bottom: 16px;
			font-size: 1.375rem;
			font-weight: 600;
			color: var(--text);
		}
	}
</style>
