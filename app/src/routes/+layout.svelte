<script lang="ts">
	// Field notebook type: Work Sans for everything read or tapped, Kalam for the handwriting.
	// Only Kalam's Latin letters are bundled, which keeps the offline cache small.
	import '@fontsource-variable/work-sans';
	import '@fontsource/kalam/latin-400.css';
	import '@fontsource/kalam/latin-700.css';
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
