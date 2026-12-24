<script lang="ts">
	// An on or off setting: its name and a note on the left, a switch on the right. The whole
	// row is the switch, so it's one large target.
	let {
		label,
		note,
		checked,
		compact = false,
		disabled = false,
		onchange
	}: {
		label: string;
		note?: string;
		checked: boolean;
		/** A shorter row, for a list of them. */
		compact?: boolean;
		disabled?: boolean;
		onchange: (checked: boolean) => void;
	} = $props();
</script>

<button
	type="button"
	role="switch"
	class="toggle"
	class:compact
	aria-checked={checked}
	{disabled}
	onclick={() => onchange(!checked)}
>
	<span class="words">
		<span class="name">{label}</span>
		{#if note}<span class="note">{note}</span>{/if}
	</span>
	<span class="track" aria-hidden="true"><span class="knob"></span></span>
</button>

<style>
	.toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 64px;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--text);
		text-align: left;
	}

	.compact {
		width: 100%;
		min-height: 48px;
	}

	.compact .name {
		font-weight: 400;
	}

	.toggle:disabled {
		opacity: 0.5;
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.name {
		font-size: 1rem;
		font-weight: 500;
	}

	.note {
		font-size: 0.875rem;
		color: var(--text-secondary);
	}

	.track {
		flex: none;
		display: flex;
		justify-content: flex-start;
		width: 52px;
		height: 32px;
		padding: 3px;
		border-radius: 16px;
		background: color-mix(in srgb, var(--text) 16%, var(--bg));
		transition: background 0.15s;
	}

	.knob {
		width: 26px;
		height: 26px;
		border-radius: 13px;
		background: #fefefe;
		box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
	}

	[aria-checked='true'] .track {
		justify-content: flex-end;
		background: var(--text);
	}

	[aria-checked='true'] .knob {
		background: var(--bg);
	}

	/* Forced colors drops both backgrounds: an outlined track, and a knob in the theme's colors,
	 * filled when on. */
	@media (forced-colors: active) {
		.track,
		.knob {
			forced-color-adjust: none;
		}

		.track {
			border: 1px solid ButtonText;
			background: Canvas;
		}

		.knob {
			border: 2px solid ButtonText;
			background: Canvas;
		}

		[aria-checked='true'] .track {
			background: Canvas;
		}

		[aria-checked='true'] .knob {
			background: Highlight;
		}
	}
</style>
