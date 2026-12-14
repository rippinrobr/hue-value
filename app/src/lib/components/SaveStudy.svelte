<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import { savedStudies } from '#lib/saved-studies.svelte.ts';

	// Saves the study on this device, photo and all, and signed in, its mixes to the account.
	// Saved again after a change, it's updated.
	let saving = $state(false);
	let failed = $state(false);
	const sent = $derived(!!studio.savedStudyId && savedStudies.isSent(studio.savedStudyId));

	async function save() {
		saving = true;
		failed = !(await studio.saveStudy());
		saving = false;
	}
</script>

<button
	type="button"
	class="hand-link"
	disabled={saving || studio.studySaved}
	aria-describedby="save-study-status"
	onclick={save}
>
	{studio.studySaved
		? sent
			? 'Saved'
			: 'Saved on this device'
		: studio.savedStudyId
			? 'Save changes'
			: 'Save study'}
</button>
<span id="save-study-status" class="visually-hidden" aria-live="polite">
	{#if failed}This browser could not save the study.{:else if studio.studySaved}{sent
			? 'Study saved, and its mixes to your account.'
			: 'Study saved on this device.'}{/if}
</span>
{#if failed}
	<p class="hand-note" role="alert">
		This browser could not save the study. Private windows often can't.
	</p>
{/if}
