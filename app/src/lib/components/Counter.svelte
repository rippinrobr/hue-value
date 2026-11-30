<script lang="ts">
	let {
		label,
		heading = label,
		note,
		value,
		min,
		max,
		onchange
	}: {
		/** What's counted, as the buttons name it: "Fewer tones". */
		label: string;
		/** What the row says: "How many values?". */
		heading?: string;
		/** A pencil note under the heading. */
		note?: string;
		value: number;
		min: number;
		max: number;
		onchange: (value: number) => void;
	} = $props();
</script>

<div class="counter">
	<span class="words">
		<span class="name">{heading}</span>
		{#if note}<span class="hand-note note">{note}</span>{/if}
	</span>
	<span class="controls">
		<button
			type="button"
			aria-label="Fewer {label.toLowerCase()}"
			disabled={value <= min}
			onclick={() => onchange(value - 1)}>−</button
		>
		<output aria-live="polite">{value}</output>
		<button
			type="button"
			aria-label="More {label.toLowerCase()}"
			disabled={value >= max}
			onclick={() => onchange(value + 1)}>+</button
		>
	</span>
</div>

<style>
	.counter {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 4px 0;
	}

	.words {
		display: flex;
		flex-direction: column;
	}

	.name {
		font-size: 16px;
		font-weight: 600;
	}

	.note {
		font-size: 16px;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	button {
		width: 44px;
		height: 44px;
		border: var(--fn-button-outline) solid var(--text);
		border-radius: 22px;
		background: transparent;
		color: var(--text);
		font-size: 22px;
		line-height: 1;
	}

	button:not(:disabled):hover {
		background: color-mix(in srgb, var(--fn-ink) 7%, transparent);
	}

	output {
		width: 36px;
		text-align: center;
		font-family: var(--font-hand);
		font-size: 30px;
		font-weight: 700;
	}
</style>
