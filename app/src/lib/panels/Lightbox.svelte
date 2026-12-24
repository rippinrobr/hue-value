<script lang="ts">
	import { saveCanvas, saveSheetPdf } from '#lib/save.ts';
	import { currentSheetText, currentView, sheetView } from '#lib/sheet-view.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';

	const view = currentView();
	let shown = $state<HTMLCanvasElement>();
	let message = $state('');
	let fallback = $state('');

	$effect(() => {
		if (!shown || !view) return;
		shown.width = view.canvas.width;
		shown.height = view.canvas.height;
		(shown.getContext('2d') as CanvasRenderingContext2D).drawImage(view.canvas, 0, 0);
		return () => {
			sheetView.active = false;
		};
	});

	let busy = $state(false);

	async function save() {
		if (view) message = await saveCanvas(view.canvas, view.fileName);
	}

	async function savePdf() {
		if (!view) return;
		busy = true;
		message = 'Making the PDF…';
		message = await saveSheetPdf(view.canvas, view.fileName.replace(/\.png$/, '.pdf'));
		busy = false;
	}

	async function copy() {
		const text = currentSheetText();
		try {
			await navigator.clipboard.writeText(text);
			message = 'Copied. Paste it into Notes or a doc.';
		} catch {
			fallback = text;
			message = 'Select all and copy the text below.';
		}
	}
</script>

<Overlay title={view?.title ?? 'Picture'} wide>
	<canvas bind:this={shown} class:fit={view?.kind !== 'sheet'} aria-label={view?.title}></canvas>
	{#if view && view.kind !== 'photo'}
		<div class="step-actions">
			<p class="muted" class:visually-hidden={!message} role="status">{message}</p>
			{#if fallback}<textarea readonly aria-label="Painting sheet text" value={fallback}
				></textarea>{/if}
			{#if view.kind === 'sheet'}
				<button type="button" class="button" disabled={busy} onclick={savePdf}>Save PDF</button>
				<div class="links">
					<button type="button" class="hand-link" onclick={save}>Save image</button>
					<button type="button" class="hand-link" onclick={copy}>Copy as text</button>
				</div>
			{:else}
				<button type="button" class="button" onclick={save}>Save image</button>
			{/if}
		</div>
	{/if}
</Overlay>

<style>
	/* The sheet or picture as a page, lifted off the screen. */
	canvas {
		display: block;
		width: 100%;
		height: auto;
		border-radius: 4px;
		background: #ffffff;
		box-shadow:
			0 1px 3px rgb(0 0 0 / 0.08),
			0 8px 24px rgb(0 0 0 / 0.06);
	}

	/* A picture shows whole; a painting sheet scrolls. */
	canvas.fit {
		max-height: calc(100dvh - 200px);
		object-fit: contain;
		box-shadow: none;
		background: none;
	}

	.links {
		display: flex;
		justify-content: center;
		gap: 28px;
	}

	.step-actions p {
		margin: 0 0 8px;
		text-align: center;
	}

	textarea {
		width: 100%;
		min-height: 160px;
		margin-bottom: 8px;
		padding: 12px;
		border: 0;
		border-radius: 12px;
		background: var(--control);
		color: var(--text);
		font: inherit;
		font-size: 0.875rem;
	}
</style>
