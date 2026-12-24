<script lang="ts">
	import type { Snippet } from 'svelte';
	import { closePanel } from '#lib/nav.ts';

	let {
		title,
		close = 'Close',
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

	// Focus moves to Close on opening, and back to what opened the panel on closing. The opener
	// is noted before the screen behind goes inert (which drops its focus), and focused again a
	// frame after closing, once that screen can take focus.
	const opener = document.activeElement as HTMLElement | null;
	$effect(() => {
		closeButton?.focus();
		return () => {
			requestAnimationFrame(() => {
				if (opener?.isConnected && opener !== document.body) opener.focus();
			});
		};
	});

	const FOCUSABLE =
		'a[href], button:not(:disabled), input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])';

	/** Escape closes; Tab stays inside. The innermost panel handles it, so a picker over the
	 * palette editor closes on its own. */
	function keydown(event: KeyboardEvent) {
		if (event.key === 'Escape') {
			event.stopPropagation();
			onclose();
		} else if (event.key === 'Tab') {
			const dialog = event.currentTarget as HTMLElement;
			const items = [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
				(el) => el.closest('[role="dialog"]') === dialog && el.getClientRects().length
			);
			const first = items[0];
			const last = items[items.length - 1];
			if (!first) return;
			event.stopPropagation();
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}
	}
</script>

<div
	class="overlay"
	role="dialog"
	aria-modal="true"
	aria-label={title}
	tabindex="-1"
	onkeydown={keydown}
>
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
		background: var(--bg);
	}

	.body {
		display: flex;
		flex-direction: column;
		gap: 20px;
		width: 100%;
		max-width: 560px;
		min-height: 100%;
		margin: 0 auto;
		padding: max(12px, env(safe-area-inset-top)) max(24px, env(safe-area-inset-right))
			max(24px, env(safe-area-inset-bottom)) max(24px, env(safe-area-inset-left));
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

	/* The title, and Close or Done as a plain link at the right. */
	header h1 {
		font-size: 1.75rem;
		line-height: 1.15;
		letter-spacing: -0.02em;
	}

	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.overlay {
			display: grid;
			place-items: center;
			padding: 32px;
			background: rgb(0 0 0 / 0.45);
		}

		.body {
			max-width: 600px;
			min-height: 0;
			max-height: calc(100dvh - 64px);
			overflow-y: auto;
			padding: 24px 28px 28px;
			border-radius: 16px;
			background: var(--bg);
			box-shadow: 0 24px 64px rgb(0 0 0 / 0.3);
		}

		.body.wide {
			max-width: min(1200px, 100%);
		}

		/* The dialog scrolls, so its sticky actions reach down over its bottom padding;
		   otherwise the list shows through below them. */
		.body :global(.step-actions) {
			bottom: -28px;
			margin-bottom: -28px;
			padding-bottom: 28px;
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
