<script lang="ts">
	import type { Snippet } from 'svelte';
	import { closePanel } from '#lib/nav.ts';

	let {
		title,
		close = 'close',
		wide = false,
		onclose = closePanel,
		children
	}: {
		title: string;
		close?: string;
		wide?: boolean;
		onclose?: () => void;
		children: Snippet;
	} = $props();

	let closeButton = $state<HTMLButtonElement>();

	$effect(() => {
		closeButton?.focus();
	});
</script>

<div class="overlay" role="dialog" aria-modal="true" aria-label={title}>
	<div class="body" class:wide>
		<header>
			<h1>{title}</h1>
			<button bind:this={closeButton} type="button" class="hand-link" onclick={onclose}>
				{close}
			</button>
		</header>
		{@render children()}
	</div>
</div>

<style>
	/* Phones: a full screen. Wide windows: a dialog over the dimmed study. */
	.overlay {
		position: fixed;
		inset: 0;
		z-index: 10;
		overflow-y: auto;
		background-color: var(--bg);
		background-image:
			linear-gradient(var(--fn-grid) 1px, transparent 1px),
			linear-gradient(90deg, var(--fn-grid) 1px, transparent 1px);
		background-size: var(--fn-grid-size) var(--fn-grid-size);
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: 14px;
		width: 100%;
		max-width: 560px;
		min-height: 100%;
		margin: 0 auto;
		padding: max(20px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right))
			max(20px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
	}

	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}

	header .hand-link {
		flex: none;
		white-space: nowrap;
	}

	header h1 {
		font-size: 32px;
		line-height: 1.05;
	}

	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.overlay {
			display: grid;
			place-items: center;
			padding: 32px;
			background: rgb(28 26 23 / 0.6);
		}

		.body {
			max-width: 600px;
			min-height: 0;
			max-height: calc(100dvh - 64px);
			overflow-y: auto;
			padding: 24px 28px 28px;
			/* A page of the notebook, on its graph paper. */
			background-color: var(--bg);
			background-image:
				linear-gradient(var(--fn-grid) 1px, transparent 1px),
				linear-gradient(90deg, var(--fn-grid) 1px, transparent 1px);
			background-size: var(--fn-grid-size) var(--fn-grid-size);
			box-shadow: 0 24px 64px rgb(0 0 0 / 0.35);
		}

		.body.wide {
			max-width: min(1200px, 100%);
		}
	}

	@media (orientation: landscape) and (max-height: 500px) {
		.overlay {
			padding: 12px;
		}

		.body {
			max-height: calc(100dvh - 24px);
			padding: 16px 20px;
		}
	}
</style>
