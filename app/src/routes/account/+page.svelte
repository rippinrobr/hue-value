<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';

	type Mode = 'signin' | 'signup' | 'reset';
	let mode = $state<Mode>('signin');
	let email = $state('');
	let password = $state('');
	let name = $state('');
	let busy = $state(false);
	let message = $state('');
	let sent = $state(false);
	let renaming = $state(false);
	let newName = $state('');
	let cameFromApp = $state(false);

	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});

	// Opening the account checks the sign-in is still good.
	onMount(() => {
		if (account.signedIn) account.check();
	});

	/** Signs out, after a warning when palette changes haven't been sent, and takes the
	 * account's palettes off the device. */
	async function signOut() {
		const n = palettes.pending;
		if (
			n &&
			!confirm(
				`${n} palette ${n === 1 ? 'change hasn’t' : 'changes haven’t'} been sent yet and will be lost. Sign out anyway?`
			)
		) {
			return;
		}
		await palettes.forget();
		await account.signOut();
	}

	function startRename() {
		newName = account.user?.displayName ?? '';
		message = '';
		renaming = true;
	}

	async function rename(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		const result = await account.rename(newName);
		busy = false;
		if (!result.ok) message = result.message ?? 'That didn’t save. Try again.';
		else renaming = false;
	}

	function close() {
		if (cameFromApp) history.back();
		else goto(resolve('/'));
	}

	function switchTo(next: Mode) {
		mode = next;
		message = '';
		sent = false;
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		message = '';
		const result =
			mode === 'signup'
				? await account.signUp(email, password, name)
				: mode === 'signin'
					? await account.signIn(email, password)
					: await account.requestReset(email);
		busy = false;
		if (!result.ok) {
			message = result.message ?? 'That didn’t work. Try again.';
			return;
		}
		if (mode === 'reset') {
			sent = true;
			return;
		}
		// Signed in: on to the start, which says so.
		password = '';
		account.welcome = mode;
		goto(resolve('/'));
	}

	const titles: Record<Mode, string> = {
		signin: 'Sign in',
		signup: 'Create an account',
		reset: 'Forgot your password?'
	};
</script>

<svelte:head>
	<title>Account · Hue &amp; Value</title>
</svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && close()} />

{#if account.user}
	<Overlay title="Your account" close="done" onclose={close}>
		{#if renaming}
			<form class="card form" onsubmit={rename}>
				<label class="field">
					<span>your name</span>
					<input type="text" bind:value={newName} autocomplete="name" maxlength="60" />
				</label>
				<span class="muted small"
					>Shown on the palettes you share. Leave it empty to show none.</span
				>
				{#if message}<p class="message" role="alert">{message}</p>{/if}
				<div class="buttons">
					<button type="button" class="button soft" onclick={() => (renaming = false)}>
						Cancel
					</button>
					<button type="submit" class="button grow" disabled={busy}>
						{busy ? 'Saving…' : 'Save name'}
					</button>
				</div>
			</form>
		{:else}
			<div class="card who">
				<span class="name">{account.user.displayName || 'Signed in'}</span>
				<span class="muted">{account.user.email}</span>
			</div>
			<button type="button" class="hand-link left" onclick={startRename}>
				{account.user.displayName ? 'change your name' : 'add your name'}
			</button>
		{/if}
		<p class="hand-note">your settings follow you to every device you sign in on</p>
		<a class="hand-link left" href={resolve('/palettes')}>my palettes →</a>
		<button type="button" class="button soft" onclick={signOut}>Sign out</button>
	</Overlay>
{:else}
	<Overlay title={titles[mode]} close="close" onclose={close}>
		{#if mode !== 'reset'}
			<p class="hand-note">
				an account is optional: it keeps your settings on every device you use
			</p>
		{/if}
		{#if sent}
			<div class="card note">
				<p>
					If an account uses <strong>{email}</strong>, a link to choose a new password is on its
					way. It works once, for an hour.
				</p>
			</div>
			<button type="button" class="hand-link left" onclick={() => switchTo('signin')}>
				back to sign in
			</button>
		{:else}
			<form class="card form" onsubmit={submit}>
				{#if mode === 'signup'}
					<label class="field">
						<span>your name <span class="optional">(optional)</span></span>
						<input type="text" bind:value={name} autocomplete="name" maxlength="60" />
					</label>
				{/if}
				<label class="field">
					<span>email</span>
					<input
						type="email"
						bind:value={email}
						autocomplete="email"
						required
						inputmode="email"
						autocapitalize="off"
					/>
				</label>
				{#if mode !== 'reset'}
					<label class="field">
						<span>password</span>
						<input
							type="password"
							bind:value={password}
							autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
							required
							minlength={mode === 'signup' ? 8 : undefined}
							maxlength="128"
						/>
					</label>
					{#if mode === 'signup'}<span class="muted small">At least 8 characters.</span>{/if}
				{/if}
				{#if message}<p class="message" role="alert">{message}</p>{/if}
				<button type="submit" class="button" disabled={busy}>
					{busy
						? 'One moment…'
						: mode === 'signup'
							? 'Create my account'
							: mode === 'signin'
								? 'Sign in'
								: 'Email me a link'}
				</button>
			</form>
			<div class="switch">
				{#if mode === 'signin'}
					<button type="button" class="hand-link" onclick={() => switchTo('signup')}>
						new here? create an account
					</button>
					<button type="button" class="hand-link" onclick={() => switchTo('reset')}>
						forgot your password?
					</button>
				{:else}
					<button type="button" class="hand-link" onclick={() => switchTo('signin')}>
						I have an account: sign in
					</button>
				{/if}
			</div>
		{/if}
	</Overlay>
{/if}

<style>
	.who,
	.note,
	.form {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 14px 16px;
	}

	.who {
		gap: 2px;
	}

	.name {
		font-size: 17px;
		font-weight: 600;
	}

	.optional,
	.small {
		font-size: 13px;
	}

	.form .message {
		box-shadow: none;
		padding: 0;
	}

	.switch {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
	}

	.left {
		align-self: flex-start;
	}

	.buttons {
		display: flex;
		gap: 10px;
	}

	.buttons .grow {
		flex: 1;
	}
</style>
