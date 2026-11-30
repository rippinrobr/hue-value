<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { studio } from '#lib/studio.svelte.ts';
	import { account } from '#lib/account.svelte.ts';
	import Overlay from '#lib/components/Overlay.svelte';
	import Choice from '#lib/components/Choice.svelte';

	let cameFromApp = $state(false);

	afterNavigate(({ type }) => {
		cameFromApp = type !== 'enter';
	});

	// Opened directly from a link there is nothing to go back to.
	function close() {
		if (cameFromApp) history.back();
		else goto(resolve('/'));
	}
</script>

<svelte:head>
	<title>Settings · Hue &amp; Value</title>
</svelte:head>

<svelte:window onkeydown={(event) => event.key === 'Escape' && close()} />

<Overlay title="Settings" close="done" onclose={close}>
	<a class="card account" href={resolve('/account')}>
		{#if account.user}
			<span class="words">
				<span class="name">{account.user.displayName || account.user.email}</span>
				<span class="muted small"
					>Signed in{account.user.displayName ? ` as ${account.user.email}` : ''}</span
				>
			</span>
			<span class="hand-link">account</span>
		{:else}
			<span class="words">
				<span class="name">Sign in</span>
				<span class="muted small">Optional. Keeps your settings on every device you use.</span>
			</span>
			<span class="hand-link">sign in</span>
		{/if}
	</a>
	<div class="card group">
		<Choice
			label="Your paint"
			options={[
				{ id: 'oil', label: 'Water-mixable oil' },
				{ id: 'acrylic', label: 'Acrylic' }
			]}
			value={studio.settings.med}
			onchange={(medium) => studio.setMedium(medium)}
		/>
		<p class="hand-note">
			{studio.settings.med === 'acrylic'
				? 'dries a little darker, so wet mixes are set slightly lighter than the target'
				: 'dries close to its wet color, so mixes match the target directly'}
		</p>
	</div>
	<div class="card group">
		<Choice
			label="Your brand"
			options={[
				{ id: 'artisan', label: 'W&N Artisan' },
				{ id: 'cobra', label: 'Cobra' }
			]}
			value={studio.defaultBrand}
			onchange={(brand) => studio.setBrand(brand)}
		/>
		<p class="muted small">
			Opens with this brand every time. Both are water-mixable oils and can be mixed together.
		</p>
	</div>
	<div class="card group">
		<Choice
			label="Appearance"
			options={[
				{ id: 'system', label: 'Match device' },
				{ id: 'light', label: 'Light' },
				{ id: 'dark', label: 'Dark' }
			]}
			value={studio.appearance}
			onchange={(appearance) => studio.setAppearance(appearance)}
		/>
	</div>
	<button
		type="button"
		role="switch"
		class="remember card"
		aria-checked={studio.remember}
		onclick={() => studio.setRemember(!studio.remember)}
	>
		<span class="words">
			<span class="name">Remember my palette</span>
			<span class="muted small">Skip the paints step and go straight to your values.</span>
		</span>
		<span class="tick"
			><svg
				width="18"
				height="18"
				viewBox="0 0 16 16"
				fill="none"
				stroke="currentColor"
				stroke-width="2.4"
				stroke-linecap="round"
				aria-hidden="true"><path d="M2 9l4 4 8-10"></path></svg
			></span
		>
	</button>
	<p class="saved">
		<svg
			width="30"
			height="26"
			viewBox="0 0 36 30"
			fill="none"
			stroke="currentColor"
			stroke-width="1.8"
			stroke-linecap="round"
			aria-hidden="true"><path d="M4 4C10 18 18 24 32 26M32 26l-7 1M32 26l-5-5"></path></svg
		>
		saved on this device, and so are your photos
	</p>
</Overlay>

<style>
	.group {
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 12px 14px;
	}

	.small {
		font-size: 13px;
		line-height: 1.4;
	}

	.account {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 64px;
		padding: 12px 14px;
		color: var(--text);
		text-decoration: none;
	}

	.remember {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 64px;
		padding: 12px 14px;
		border: 0;
		color: var(--text);
		text-align: left;
	}

	.words {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.name {
		font-size: 15px;
		font-weight: 600;
	}

	.saved {
		display: flex;
		align-items: flex-start;
		gap: 6px;
		margin-top: auto;
		padding: 0 4px;
		font-family: var(--font-hand);
		font-size: 16px;
		line-height: 1.3;
		color: var(--text-secondary);
	}

	.saved svg {
		flex: none;
	}
</style>
