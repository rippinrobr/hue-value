<script lang="ts">
	let {
		label,
		heading = label,
		note,
		value,
		min,
		max,
		showValue = true,
		onchange
	}: {
		/** What's counted, as the buttons name it: "Fewer values". */
		label: string;
		/** What the row says: "How many values?". */
		heading?: string;
		/** A short note under the heading. */
		note?: string;
		value: number;
		min: number;
		max: number;
		/** Show the count between the buttons. Off when the heading says it: "5 values". */
		showValue?: boolean;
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
		<output aria-live="polite" class:visually-hidden={!showValue}>{value}</output>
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
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.name {
		font-size: 1.0625rem;
		font-weight: 600;
	}

	.note {
		font-size: 0.875rem;
	}

	.controls {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	/* Round, filled buttons either side of the count. */
	button {
		width: 44px;
		height: 44px;
		border: 0;
		border-radius: 22px;
		background: var(--control);
		color: var(--text);
		font-size: 1.375rem;
		line-height: 1;
	}

	button:not(:disabled):hover {
		background: var(--line);
	}

	output {
		min-width: 28px;
		text-align: center;
		font-size: 1.0625rem;
		font-weight: 600;
	}
</style>
