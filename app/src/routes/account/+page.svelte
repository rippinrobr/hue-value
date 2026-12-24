<script lang="ts">
	import { onMount } from 'svelte';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { account } from '#lib/account.svelte.ts';
	import { palettes } from '#lib/palettes.svelte.ts';
	import { savedStudies } from '#lib/saved-studies.svelte.ts';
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
		if (account.signedIn && !palettes.loaded) palettes.load();
	});

	const user = $derived(account.user);
	const initial = $derived(
		(user?.displayName || user?.email || '?').trim().charAt(0).toUpperCase()
	);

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
		await savedStudies.forget();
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
		signup: 'Create account',
		reset: 'Forgot your password?'
	};
</script>

<svelte:head>
	<title>Account · Hue &amp; Value</title>
</svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && close()} />

{#if user}
	<Overlay title="Account" close="Done" onclose={close}>
		<div class="who">
			<span class="initial" aria-hidden="true">{initial}</span>
			<span class="names">
				<span class="name">{user.displayName || user.email}</span>
				{#if user.displayName}<span class="muted small">{user.email}</span>{/if}
			</span>
		</div>
		{#if renaming}
			<form class="form" onsubmit={rename}>
				<label class="field">
					<span class="visually-hidden">Your name</span>
					<input
						type="text"
						bind:value={newName}
						placeholder="Your name"
						autocomplete="name"
						maxlength="60"
					/>
				</label>
				<span class="muted small">Leave it empty to show no name.</span>
				{#if message}<p class="message" role="alert">{message}</p>{/if}
				<button type="submit" class="button" disabled={busy}>
					{busy ? 'Saving…' : 'Save name'}
				</button>
				<button type="button" class="hand-link center" onclick={() => (renaming = false)}>
					Cancel
				</button>
			</form>
		{:else}
			<div class="rows">
				<a class="row" href={resolve('/palettes')}>
					My palettes
					{#if palettes.loaded}<span class="muted small">{palettes.list.length}</span>{/if}
				</a>
				<a class="row" href={resolve('/palettes/public')}>
					Public palettes<span class="muted small" aria-hidden="true">›</span>
				</a>
				<button type="button" class="row" onclick={startRename}>
					{user.displayName ? 'Change your name' : 'Add your name'}
				</button>
			</div>
		{/if}
		<p class="muted small">
			Your name shows on the palettes you share. Your settings follow you to every device you sign
			in on.
		</p>
		<button type="button" class="hand-link center end" onclick={signOut}>Sign out</button>
	</Overlay>
{:else}
	<Overlay title={titles[mode]} close="Close" onclose={close}>
		{#if mode !== 'reset'}
			<p class="muted small intro">
				Optional. It keeps your settings and palettes on every device. Photos are never uploaded.
			</p>
		{/if}
		{#if sent}
			<p>
				If an account uses <strong>{email}</strong>, a link to choose a new password is on its way.
				It works once, for an hour.
			</p>
			<button type="button" class="hand-link center" onclick={() => switchTo('signin')}>
				Back to sign in
			</button>
		{:else}
			<form class="form" onsubmit={submit}>
				<div class="fields">
					{#if mode === 'signup'}
						<label class="field">
							<span class="visually-hidden">Your name, optional</span>
							<input
								type="text"
								bind:value={name}
								placeholder="Your name (optional)"
								autocomplete="name"
								maxlength="60"
							/>
						</label>
					{/if}
					<label class="field">
						<span class="visually-hidden">Email</span>
						<input
							type="email"
							bind:value={email}
							placeholder="Email"
							autocomplete="email"
							required
							inputmode="email"
							autocapitalize="off"
						/>
					</label>
					{#if mode !== 'reset'}
						<label class="field">
							<span class="visually-hidden">Password</span>
							<input
								type="password"
								bind:value={password}
								placeholder={mode === 'signup' ? 'Password, 8 characters or more' : 'Password'}
								autocomplete={mode === 'signup' ? 'new-password' : 'current-password'}
								required
								minlength={mode === 'signup' ? 8 : undefined}
								maxlength="128"
							/>
						</label>
					{/if}
				</div>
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
						Create an account
					</button>
					<button type="button" class="hand-link quiet" onclick={() => switchTo('reset')}>
						Forgot your password?
					</button>
				{:else}
					<button type="button" class="hand-link" onclick={() => switchTo('signin')}>
						I have an account
					</button>
				{/if}
			</div>
		{/if}
	</Overlay>
{/if}

<style>
	.intro {
		margin-top: -8px;
	}

	.small {
		font-size: 0.875rem;
		line-height: 1.5;
	}

	.form,
	.fields {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.form {
		gap: 20px;
	}

	.form .message {
		box-shadow: none;
		padding: 0;
	}

	.switch {
		display: flex;
		flex-direction: column;
		align-items: center;
		margin-top: -8px;
	}

	.quiet {
		color: var(--text-secondary);
		font-weight: 400;
	}

	.center {
		align-self: center;
	}

	.end {
		margin-top: auto;
		color: var(--text-secondary);
	}

	.who {
		display: flex;
		align-items: center;
		gap: 16px;
		margin-top: 8px;
	}

	.initial {
		flex: none;
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: 50%;
		background: var(--control);
		font-size: 1.375rem;
		font-weight: 600;
	}

	.names {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.name {
		font-size: 1.25rem;
		font-weight: 600;
		overflow-wrap: anywhere;
	}

	.rows {
		display: flex;
		flex-direction: column;
	}

	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		min-height: 56px;
		padding: 0;
		border: 0;
		border-bottom: 1px solid var(--line);
		background: transparent;
		color: var(--text);
		font-size: 1.0625rem;
		text-align: left;
		text-decoration: none;
	}

	.row:hover {
		color: var(--text-secondary);
	}
</style>
