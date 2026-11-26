<script lang="ts">
	// From/to date filter (plus optional extra fields) that submits as a GET form, so URLs are shareable.
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';

	let { from, to, extra }: { from: string; to: string; extra?: Snippet } = $props();
	const car = $derived(page.url.searchParams.get('car'));
</script>

<form class="filters" method="GET" data-sveltekit-keepfocus data-sveltekit-noscroll>
	{#if car}<input type="hidden" name="car" value={car} />{/if}
	<label><span>From</span><input type="date" name="from" value={from} onchange={(e) => e.currentTarget.form?.requestSubmit()} /></label>
	<label><span>To</span><input type="date" name="to" value={to} onchange={(e) => e.currentTarget.form?.requestSubmit()} /></label>
	{@render extra?.()}
	<noscript><button>Apply</button></noscript>
</form>

<style>
	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 14px 0 0;
	}

	.filters :global(label) {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 4px 4px 4px 12px;
		border-radius: 10px;
		background: var(--card);
		box-shadow: var(--shadow);
		font-size: 14px;
	}

	.filters :global(label > span) {
		color: var(--label-2);
	}

	.filters :global(input),
	.filters :global(select) {
		font: inherit;
		font-size: 15px;
		color: var(--accent);
		background: transparent;
		border: none;
		padding: 6px 6px;
		min-height: 32px;
		border-radius: 8px;
	}

	.filters :global(input:focus-visible),
	.filters :global(select:focus-visible) {
		outline: 2px solid var(--accent);
	}
</style>
