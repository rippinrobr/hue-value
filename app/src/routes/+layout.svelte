<script lang="ts">
	// Inter for everything, on screen and on the painting sheet.
	import '@fontsource-variable/inter';
	import '../app.css';
	import UpdatePrompt from '#lib/components/UpdatePrompt.svelte';
	import { onMount } from 'svelte';
	import { startSync } from '#lib/sync.svelte.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Signed in, the settings follow the account; signed out, this does nothing.
	onMount(startSync);
</script>

{@render children()}
<UpdatePrompt />
