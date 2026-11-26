<script lang="ts">
	import { enhance } from '$app/forms';
	import Lock from '@lucide/svelte/icons/lock';

	let { data, form } = $props();
	let busy = $state(false);
</script>

<svelte:head><title>Sign in · Dash</title></svelte:head>

<div class="wrap">
	<form
		class="card"
		method="POST"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update();
				busy = false;
			};
		}}
	>
		<span class="glyph"><Lock size={26} /></span>
		<h1>TeslaMate Dash</h1>
		<p>Enter the password to continue.</p>
		<input type="hidden" name="next" value={data.next} />
		<input
			type="password"
			name="password"
			placeholder="Password"
			autocomplete="current-password"
			required
			aria-invalid={form?.wrong ? 'true' : undefined}
		/>
		{#if form?.wrong}<p class="err" role="alert">That password isn’t right.</p>{/if}
		<button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
	</form>
</div>

<style>
	.wrap {
		min-height: 80dvh;
		display: grid;
		place-items: center;
	}

	form {
		width: min(360px, 100%);
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 32px 24px 24px;
		text-align: center;
	}

	.glyph {
		display: grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: 16px;
		background: var(--accent-tint);
		color: var(--accent);
	}

	h1 {
		font-size: 22px;
		font-weight: 600;
		margin-top: 6px;
	}

	p {
		margin: 0 0 8px;
		color: var(--label-2);
		font-size: 15px;
	}

	input[type='password'] {
		width: 100%;
		font: inherit;
		padding: 12px 14px;
		border-radius: 12px;
		border: none;
		background: var(--fill);
		color: var(--label);
	}

	input:focus-visible {
		outline: 2px solid var(--accent);
	}

	.err {
		color: var(--red);
		margin: 0;
	}

	button {
		width: 100%;
		margin-top: 6px;
		padding: 12px;
		border: none;
		border-radius: 12px;
		background: var(--accent);
		color: #fff;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}

	button:disabled {
		opacity: 0.6;
	}
</style>
