<script lang="ts">
	import { hex } from '#lib/engine/index.ts';
	import { studio } from '#lib/studio.svelte.ts';

	const zones = $derived(studio.study?.zones ?? []);
	const unit = $derived(studio.studiedMono ? 'Tone' : 'Color');
</script>

<div class="strip" role="group" aria-label="{unit} scale, darkest to lightest">
	{#each zones as zone, i (i)}
		<button
			type="button"
			aria-label="{unit} {i + 1}"
			aria-pressed={studio.selected === i}
			style:--tone={hex(zone.mix)}
			onclick={() => studio.select(i)}
		>
			<span></span>
		</button>
	{/each}
</div>

<style>
	/* One rounded bar, a band per tone. Each band is a 44px target around the 28px bar. */
	.strip {
		display: flex;
	}

	button {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
	}

	span {
		flex: 1;
		height: 28px;
		background: var(--tone);
	}

	button:first-child span {
		border-radius: 14px 0 0 14px;
	}

	button:last-child span {
		border-radius: 0 14px 14px 0;
	}

	/* The tone picked out on the picture is ringed. */
	/* Above its neighbours, so the ring isn't drawn under them. */
	button[aria-pressed='true'] {
		position: relative;
		z-index: 1;
	}

	button[aria-pressed='true'] span {
		box-shadow:
			0 0 0 2px var(--bg),
			0 0 0 4px var(--text);
	}
</style>
