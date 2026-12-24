<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/account.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';

	// The emailed link carries the token after #, so it never reaches a server's logs.
	let token = $state('');
	let password = $state('');
	let busy = $state(false);
	let message = $state('');
	let done = $state(false);

	onMount(() => {
		token = new URLSearchParams(location.hash.slice(1)).get('token') ?? '';
		// Take the token out of the address bar and history once it's read.
		if (token) history.replaceState(history.state, '', location.pathname);
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		const result = await account.confirmReset(token, password);
		busy = false;
		if (result.ok) done = true;
		else message = result.message ?? 'That didn’t work. Try again.';
	}
</script>

<svelte:head>
	<title>New password · Hue &amp; Value</title>
</svelte:head>

<Overlay title="Choose a new password" close="Close" onclose={() => goto(resolve('/'))}>
	{#if done}
		<div class="card note">
			<p>Your password is changed. Every device was signed out, so sign in with the new one.</p>
		</div>
		<a class="button" href={resolve('/account')}>Sign in</a>
	{:else if !token}
		<div class="card note">
			<p>
				This page needs the link from your password reset email. Open the link from the email again.
			</p>
		</div>
		<a class="hand-link left" href={resolve('/account')}>ask for a new link</a>
	{:else}
		<form class="card form" onsubmit={submit}>
			<label class="field">
				<span>new password</span>
				<input
					type="password"
					bind:value={password}
					autocomplete="new-password"
					required
					minlength="8"
					maxlength="128"
				/>
			</label>
			<span class="muted small">At least 8 characters.</span>
			{#if message}<p class="message" role="alert">{message}</p>{/if}
			<button type="submit" class="button" disabled={busy}>
				{busy ? 'One moment…' : 'Save my new password'}
			</button>
		</form>
		{#if message}
			<a class="hand-link left" href={resolve('/account')}>ask for a new link</a>
		{/if}
	{/if}
</Overlay>

<style>
	.note,
	.form {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px 16px;
	}

	.small {
		font-size: 0.8125rem;
	}

	.form .message {
		box-shadow: none;
		padding: 0;
	}

	.left {
		align-self: flex-start;
	}
</style>
