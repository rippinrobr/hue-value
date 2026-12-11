<script lang="ts">
	// An on or off setting: its name and a note on the left, a switch on the right. The whole
	// row is the switch, so it's one large target.
	let {
		label,
		note,
		checked,
		onchange
	}: {
		label: string;
		note?: string;
		checked: boolean;
		onchange: (checked: boolean) => void;
	} = $props();
</script>

<button
	type="button"
	role="switch"
	class="toggle"
	aria-checked={checked}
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

	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.name {
		font-size: 16px;
		font-weight: 500;
	}

	.note {
		font-size: 14px;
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
</style>
