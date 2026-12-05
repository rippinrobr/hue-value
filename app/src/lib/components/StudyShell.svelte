<script lang="ts">
	import type { Snippet } from 'svelte';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import { goToStep, openPanel, startOver, type Step } from '#lib/nav.ts';
	import { studySteps } from '#lib/study-steps.ts';
	import { makeSheet } from '#lib/sheet-view.svelte.ts';
	import Picture from '#lib/components/Picture.svelte';
	import { resolve } from '$app/paths';

	let { step, children }: { step: Step; children: Snippet } = $props();

	// The handwritten step bar. Photo is the start screen, so it's always done; steps before
	// this one are ticked, this one is underlined in pencil, and later ones stay reachable.
	// The study's medium decides which steps it has: charcoal has no paints to choose or mix.
	const LABELS: Record<Step, string> = { palette: 'paints', values: 'values', mix: 'mix' };
	const steps = $derived<{ id: Step | 'photo'; label: string }[]>([
		{ id: 'photo', label: 'photo' },
		...studySteps(studio.settings.med).map((id) => ({ id, label: LABELS[id] }))
	]);
	const current = $derived(steps.findIndex((s) => s.id === step));
	// On phones the picture takes as much height as each step can spare.
	const stage: Record<Step, string> = {
		palette: 'min(36dvh, 300px)',
		values: 'min(50dvh, 420px)',
		mix: 'min(42dvh, 360px)'
	};
	const ratio = $derived(studio.size.width ? studio.size.height / studio.size.width : 0.75);

	let making = $state(false);
	let failed = $state(false);

	function go(next: Step | 'photo') {
		if (step === 'palette') studio.savePrefs();
		if (next === 'photo') startOver();
		else goToStep(next);
	}

	async function save() {
		making = true;
		failed = false;
		try {
			await makeSheet();
			openPanel('lightbox');
		} catch {
			failed = true;
		}
		making = false;
	}
</script>

<div class="study" style:--stage={stage[step]} style:--ratio={ratio}>
	<nav class="steps" aria-label="Study steps">
		{#each steps as item, i (item.id)}
			<button
				type="button"
				class:done={i < current}
				aria-current={i === current ? 'step' : undefined}
				onclick={() => i !== current && go(item.id)}
			>
				{#if i < current}
					<svg
						width="16"
						height="16"
						viewBox="0 0 16 16"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						aria-hidden="true"><path d="M2 9l4 4 8-10"></path></svg
					>
				{/if}
				<span class="name">{item.label}</span>
			</button>
		{/each}
	</nav>

	<div class="stage">
		<!-- The picture on a card, taped onto the paper on wide windows. -->
		<div class="sheet">
			<span class="tape left" aria-hidden="true"></span>
			<span class="tape right" aria-hidden="true"></span>
			<div class="frame">
				<Picture fill brush={step === 'values'} />
			</div>
		</div>
		<button type="button" class="on-picture new" aria-label="New photo" onclick={startOver}>
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
				><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><path d="M12 10.5v5M9.5 13h5"></path></svg
			>
		</button>
		<a class="on-picture settings" aria-label="Settings" href={resolve('/settings')}>
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				aria-hidden="true"
				><path d="M4 7h10M18 7h2M4 17h2M10 17h10"></path><circle cx="16" cy="7" r="2"
				></circle><circle cx="8" cy="17" r="2"></circle></svg
			>
		</a>
		<!-- Signing in is optional: a person outline until then, the account's initial after. -->
		<a
			class="on-picture account"
			aria-label={account.user ? 'Your account' : 'Sign in'}
			href={resolve('/account')}
		>
			{#if account.user}
				<span class="initial" aria-hidden="true"
					>{(account.user.displayName || account.user.email).charAt(0).toUpperCase()}</span
				>
			{:else}
				<svg
					width="20"
					height="20"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					aria-hidden="true"
					><circle cx="12" cy="8" r="3.5"></circle><path d="M5 20c1-4 4-6 7-6s6 2 7 6"></path></svg
				>
			{/if}
		</a>
		<button type="button" class="on-picture save" disabled={making} onclick={save}>
			{making ? 'Making…' : 'Save sheet'}
		</button>
	</div>

	<div class="panel">
		<main class="content">
			{#if failed}<p class="message" role="alert">Could not make the sheet. Try again.</p>{/if}
			{#if studio.message}<p class="message" role="alert">{studio.message}</p>{/if}
			{@render children()}
		</main>
	</div>
</div>

<style>
	/* Phones: the step bar, the picture on a card below it, then the step. */
	.study {
		--panel: var(--bg);
		display: flex;
		flex-direction: column;
		height: 100dvh;
		overflow: hidden;
	}

	/* The step bar, handwritten: ✓ photo ✓ paints values mix. */
	.steps {
		flex: none;
		display: flex;
		align-items: center;
		gap: 4px;
		padding: env(safe-area-inset-top) max(12px, env(safe-area-inset-right)) 0
			max(12px, env(safe-area-inset-left));
		font-family: var(--font-hand);
		font-size: 17px;
	}

	.steps button {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 44px;
		padding: 0 6px;
		border: 0;
		background: none;
		color: var(--text-secondary);
	}

	.steps button:hover .name {
		color: var(--text);
	}

	.steps .done {
		color: var(--text);
	}

	.steps .done .name {
		text-decoration: underline;
		text-decoration-color: var(--accent);
		text-underline-offset: 4px;
	}

	.steps [aria-current] {
		cursor: default;
	}

	.steps [aria-current] .name,
	.steps [aria-current]:hover .name {
		color: var(--accent);
		font-weight: 700;
		border-bottom: 2px solid var(--accent);
	}

	.stage {
		position: relative;
		flex: none;
		/* As tall as the step can spare, but no taller than the picture needs. */
		height: min(var(--stage), calc((100vw - 48px) * var(--ratio) + 16px));
		min-height: 180px;
		margin: 4px max(16px, env(safe-area-inset-right)) 0 max(16px, env(safe-area-inset-left));
	}

	.sheet {
		position: relative;
		height: 100%;
		padding: 8px;
		background: var(--surface);
		box-shadow: var(--shadow);
	}

	.frame {
		height: 100%;
	}

	/* Tape only shows when the picture is pinned up on a wide window. */
	.tape {
		display: none;
	}

	.on-picture {
		position: absolute;
		top: 16px;
		display: grid;
		place-items: center;
		height: 44px;
		border: var(--fn-button-outline) solid var(--text);
		border-radius: var(--fn-button-radius);
		background: var(--surface);
		color: var(--text);
		font-size: 15px;
		font-weight: 600;
	}

	.new {
		left: 16px;
		width: 44px;
	}

	.settings {
		left: 66px;
		width: 44px;
	}

	.account {
		left: 116px;
		width: 44px;
	}

	.initial {
		font-family: var(--font-hand);
		font-size: 20px;
		font-weight: 700;
		line-height: 1;
	}

	.save {
		right: 16px;
		padding: 0 16px;
		border-color: var(--primary);
		background: var(--primary);
		color: var(--on-primary);
	}

	.save:not(:disabled):hover {
		border-color: var(--primary-hover);
		background: var(--primary-hover);
	}

	.panel {
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}

	.content {
		display: flex;
		flex-direction: column;
		gap: 16px;
		flex: 1;
		width: 100%;
		max-width: 640px;
		margin: 0 auto;
		overflow-y: auto;
		padding: 16px max(20px, env(safe-area-inset-right)) max(0px, env(safe-area-inset-bottom))
			max(20px, env(safe-area-inset-left));
	}

	/* The step scrolls as a whole; nothing inside it gets squeezed. */
	.content > :global(*) {
		flex-shrink: 0;
	}

	/* Tall tablets keep the phone layout, with a bigger picture. */
	@media (min-width: 600px) and (min-height: 900px) {
		.stage {
			height: min(calc(var(--stage) * 1.6), calc((100vw - 48px) * var(--ratio) + 16px));
		}
	}

	/* Wide windows: the picture pinned up large on the left, the step on a page down the right. */
	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.study {
			--panel: var(--surface);
			display: grid;
			grid-template-columns: 1fr clamp(340px, 32vw, 480px);
			grid-template-rows: auto 1fr;
		}

		.steps {
			grid-column: 2;
			grid-row: 1;
			margin: 0 max(24px, env(safe-area-inset-right)) 0 24px;
			padding: max(12px, env(safe-area-inset-top)) 0 6px;
			border-bottom: 1px solid var(--line);
			font-size: 18px;
		}

		.steps::before {
			/* The page behind the step bar and the step. */
			content: '';
			position: fixed;
			inset: 0 0 0 auto;
			z-index: -1;
			width: clamp(340px, 32vw, 480px);
			background: var(--surface);
			box-shadow:
				-1px 0 0 var(--line),
				-8px 0 24px rgb(60 40 20 / 0.08);
		}

		.stage {
			grid-column: 1;
			grid-row: 1 / span 2;
			display: flex;
			align-items: center;
			justify-content: center;
			height: 100dvh;
			min-width: 0;
			margin: 0;
			padding: 80px 32px 96px max(32px, env(safe-area-inset-left));
		}

		/* The card hugs the picture: as wide as the window allows, as tall as the height does. */
		.sheet {
			width: min(100%, calc((100dvh - 200px) / var(--ratio) + 24px));
			height: auto;
			padding: 12px;
			background: none;
			box-shadow: none;
		}

		/* The paper is tilted a little; the picture stays square, so brushing lands where it should. */
		.sheet::before {
			content: '';
			position: absolute;
			inset: 0;
			z-index: -1;
			background: var(--surface);
			box-shadow:
				0 1px 2px rgb(0 0 0 / 0.12),
				0 10px 24px rgb(60 40 20 / 0.14);
			transform: rotate(-0.8deg);
		}

		.frame {
			height: auto;
			aspect-ratio: 1 / var(--ratio);
		}

		.tape {
			display: block;
			position: absolute;
			top: -10px;
			z-index: 1;
			width: 96px;
			height: 28px;
			background: var(--fn-tape);
		}

		.tape.left {
			left: -14px;
			transform: rotate(-24deg);
		}

		.tape.right {
			right: -12px;
			transform: rotate(18deg);
		}

		.new {
			left: max(20px, env(safe-area-inset-left));
		}

		.settings {
			left: calc(max(20px, env(safe-area-inset-left)) + 52px);
		}

		.account {
			left: calc(max(20px, env(safe-area-inset-left)) + 104px);
		}

		.save {
			right: 20px;
		}

		/* Under the picture: the photo / value map tabs on the left, enlarge on the right. */
		.sheet :global(.views) {
			left: 0;
			bottom: -64px;
		}

		.sheet :global(.enlarge) {
			right: 0;
			bottom: -64px;
		}

		.panel {
			grid-column: 2;
			grid-row: 2;
			min-height: 0;
		}

		.content {
			max-width: none;
			padding: 20px max(28px, env(safe-area-inset-right)) 0 28px;
		}
	}

	/* A short landscape phone: tighter, so more of the step fits. */
	@media (orientation: landscape) and (max-height: 500px) {
		.stage {
			padding: 64px 16px 80px max(16px, env(safe-area-inset-left));
		}

		.sheet {
			width: min(100%, calc((100dvh - 168px) / var(--ratio) + 24px));
		}

		.sheet :global(.views),
		.sheet :global(.enlarge) {
			bottom: -56px;
		}
	}
</style>
