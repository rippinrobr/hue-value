<script lang="ts" generics="T extends string">
	let {
		label,
		options,
		value,
		onchange,
		disabled = false,
		look = 'words',
		hideLabel = false
	}: {
		label: string;
		options: { id: T; label: string }[];
		value: T;
		onchange: (value: T) => void;
		disabled?: boolean;
		/** words: short options in a line, the chosen one underlined. rows: longer ones as a
		 * list, the chosen one ticked. */
		look?: 'words' | 'rows';
		/** Keeps the name for screen readers only, where the options say it already. */
		hideLabel?: boolean;
	} = $props();
</script>

<div class="field" role="group" aria-label={label}>
	<span class={hideLabel ? 'visually-hidden' : 'label'}>{label}</span>
	<div class="options {look}">
		{#each options as option (option.id)}
			<button
				type="button"
				aria-pressed={option.id === value}
				{disabled}
				onclick={() => onchange(option.id)}
			>
				<!-- No space after the name, so the option's text is just its label. -->
				<span class="name">{option.label}</span>{#if look === 'rows'}<svg
						width="20"
						height="20"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"><path d="M5 12l5 5L20 7"></path></svg
					>{/if}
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
		font-size: 0.875rem;
		font-weight: 400;
		color: var(--text-secondary);
	}

	button {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--text-secondary);
		font-size: 1rem;
		font-weight: 400;
		text-align: left;
	}

	button[aria-pressed='true'] {
		color: var(--text);
		font-weight: 600;
	}

	button:not([aria-pressed='true']):not(:disabled):hover {
		color: var(--text);
	}

	/* Words in a line: the chosen one underlined. */
	.words {
		display: flex;
		flex-wrap: wrap;
		gap: 0 22px;
	}

	.words button[aria-pressed='true'] {
		text-decoration: underline;
		text-decoration-thickness: 2px;
		text-underline-offset: 6px;
	}

	/* A list: one option a row, the chosen one ticked. */
	.rows {
		display: flex;
		flex-direction: column;
	}

	.rows button {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 52px;
		border-bottom: 1px solid var(--line);
		color: var(--text);
		font-size: 1.0625rem;
	}

	.rows svg {
		flex: none;
		color: transparent;
	}

	.rows button[aria-pressed='true'] svg {
		color: var(--text);
	}
</style>
