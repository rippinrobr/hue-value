<script lang="ts">
	// A study's name, typed in: used on first saving a study and to rename one. Escape cancels.
	interface Props {
		value: string;
		/** The button's words: "Save" or "Rename". */
		action: string;
		/** Saves the name; a message back is shown as what went wrong. */
		onsave: (name: string) => Promise<string | void> | string | void;
		oncancel: () => void;
	}
	let { value, action, onsave, oncancel }: Props = $props();

	const MAX = 120;
	// The form starts from the name it was given, then is the person's to change.
	// svelte-ignore state_referenced_locally
	let name = $state(value);
	let busy = $state(false);
	let message = $state('');

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		if (!name.trim()) {
			message = 'Give the study a name.';
			return;
		}
		busy = true;
		message = (await onsave(name.trim())) ?? '';
		busy = false;
	}

	function focus(input: HTMLInputElement) {
		input.focus();
		input.select();
	}
</script>

<form class="name-form" onsubmit={submit}>
	<label class="field">
		<span>Study name</span>
		<input
			use:focus
			bind:value={name}
			maxlength={MAX}
			autocomplete="off"
			enterkeyhint="done"
			onkeydown={(e) => e.key === 'Escape' && oncancel()}
		/>
	</label>
	<div class="buttons">
		<button type="button" class="hand-link" onclick={oncancel}>Cancel</button>
		<button type="submit" class="button small" disabled={busy}>{action}</button>
	</div>
	{#if message}<p class="hand-note" role="alert">{message}</p>{/if}
</form>

<style>
	.name-form {
		display: flex;
		flex-direction: column;
		gap: 10px;
		width: 100%;
	}

	.buttons {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 20px;
	}
</style>
