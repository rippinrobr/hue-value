<script lang="ts">
	import { studio } from '#lib/studio.svelte.ts';
	import { savedStudies } from '#lib/saved-studies.svelte.ts';
	import NameForm from '#lib/components/NameForm.svelte';

	// Saves the study on this device, photo and all, and signed in, its mixes to the account.
	// The first save asks for a name, starting from the photo's; saving again after a change
	// updates the study and keeps its name.
	let saving = $state(false);
	let naming = $state(false);
	let failed = $state(false);
	const sent = $derived(!!studio.savedStudyId && savedStudies.isSent(studio.savedStudyId));

	async function save(name?: string) {
		saving = true;
		failed = !(await studio.saveStudy(name));
		saving = false;
		naming = false;
	}
</script>

{#if naming}
	<NameForm
		value={studio.studyName}
		action="Save"
		onsave={(name) => save(name)}
		oncancel={() => (naming = false)}
	/>
{:else}
	<button
		type="button"
		class="hand-link"
		disabled={saving || studio.studySaved}
		aria-describedby="save-study-status"
		onclick={() => (studio.savedStudyId ? save() : (naming = true))}
	>
		{studio.studySaved
			? sent
				? 'Saved'
				: 'Saved on this device'
			: studio.savedStudyId
				? 'Save changes'
				: 'Save study'}
	</button>
{/if}
<span id="save-study-status" class="visually-hidden" aria-live="polite">
	{#if failed}This browser could not save the study.{:else if studio.studySaved}{sent
			? `Saved “${studio.studyName}”, and its mixes to your account.`
			: `Saved “${studio.studyName}” on this device.`}{/if}
</span>
{#if failed}
	<p class="hand-note" role="alert">
		This browser could not save the study. Private windows often can't.
	</p>
{/if}
