<script lang="ts" generics="T extends string">
	let {
		label,
		options,
		value,
		onchange,
		disabled = false
	}: {
		label: string;
		options: { id: T; label: string }[];
		value: T;
		onchange: (value: T) => void;
		disabled?: boolean;
	} = $props();
</script>

<div class="field" role="group" aria-label={label}>
	<span class="label">{label}</span>
	<div class="options" style:--count={options.length}>
		{#each options as option (option.id)}
			<button
				type="button"
				aria-pressed={option.id === value}
				{disabled}
				onclick={() => onchange(option.id)}
			>
				{option.label}
			</button>
		{/each}
	</div>
</div>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.label {
		font-size: 14px;
	}

	.options {
		display: flex;
		flex-wrap: wrap;
		gap: 2px 4px;
	}

	/* Options are written in pencil; the chosen one is circled, as you'd mark it in a notebook. */
	button {
		min-height: 44px;
		padding: 0 12px;
		border: 2px solid transparent;
		border-radius: 50% 46% 52% 48% / 60% 55% 45% 40%;
		background: transparent;
		color: var(--text);
		font-family: var(--font-hand);
		font-size: 18px;
		font-weight: 400;
		text-transform: lowercase;
	}

	button:not([aria-pressed='true']):not(:disabled):hover {
		border-color: color-mix(in srgb, var(--accent) 35%, transparent);
	}

	button[aria-pressed='true'] {
		border-color: var(--accent);
		color: var(--accent);
		font-weight: 700;
	}
</style>
