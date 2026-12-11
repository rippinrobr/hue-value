<script lang="ts">
	import Overlay from '#lib/components/Overlay.svelte';
	import Picture from '#lib/components/Picture.svelte';
	import TuneControls from '#lib/components/TuneControls.svelte';
</script>

<Overlay title="Adjust" close="Done">
	<!-- The value map, edge to edge, updating as you adjust. -->
	<div class="picture">
		<Picture height="36dvh" toggle={false} enlarge={false} brush />
	</div>
	<TuneControls />
</Overlay>

<style>
	/* Out to the panel's edges on phones; inside its card on wide windows. */
	.picture {
		margin: 0 calc(-1 * max(24px, env(safe-area-inset-right))) 0
			calc(-1 * max(24px, env(safe-area-inset-left)));
	}

	.picture :global(canvas) {
		border-radius: 0;
		background: none;
	}

	@media (min-width: 900px), (min-width: 640px) and (orientation: landscape) {
		.picture {
			margin: 0;
		}

		.picture :global(canvas) {
			border-radius: 12px;
		}
	}
</style>
