<script lang="ts">
	// iOS-style large title that hands off to a compact, blurred top bar as you scroll.
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Activity from '@lucide/svelte/icons/activity';

	let { title, subtitle, trailing }: { title: string; subtitle?: string; trailing?: Snippet } = $props();

	let sentinel: HTMLElement;
	let compact = $state(false);

	$effect(() => {
		const io = new IntersectionObserver(([e]) => (compact = !e.isIntersecting), { rootMargin: '-52px 0px 0px 0px' });
		io.observe(sentinel);
		return () => io.disconnect();
	});
</script>

<div class="bar" class:compact aria-hidden={!compact}>
	<span class="bar-title">{title}</span>
	{#if trailing}<span class="bar-trailing">{@render trailing()}</span>{/if}
</div>

<header>
	<div class="large">
		<h1 bind:this={sentinel}>{title}</h1>
		<div class="trailing">
			{#if trailing}{@render trailing()}{/if}
			{#if !page.url.pathname.endsWith('/status')}
				<a class="status-btn" href={resolve('/status') + page.url.search} aria-label="Status"><Activity size={20} /></a>
			{/if}
		</div>
	</div>
	{#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
</header>

<style>
	.bar {
		position: fixed;
		top: 0;
		left: var(--sidebar-w, 0px);
		right: 0;
		z-index: 20;
		height: calc(44px + env(safe-area-inset-top));
		padding: env(safe-area-inset-top) 16px 0;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--bar);
		backdrop-filter: saturate(180%) blur(20px);
		-webkit-backdrop-filter: saturate(180%) blur(20px);
		border-bottom: 0.5px solid var(--separator);
		opacity: 0;
		pointer-events: none;
		transition: opacity var(--dur) var(--ease-spring);
	}

	.bar.compact {
		opacity: 1;
		pointer-events: auto;
	}

	.bar-title {
		font-weight: 600;
		font-size: 17px;
	}

	.bar-trailing {
		position: absolute;
		right: 16px;
		bottom: 0;
		height: 44px;
		display: flex;
		align-items: center;
	}

	header {
		padding: calc(12px + env(safe-area-inset-top)) 20px 4px;
	}

	.large {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 12px;
		min-height: 52px;
	}

	h1 {
		font-size: 34px;
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.15;
	}

	.trailing {
		display: flex;
		align-items: center;
		gap: 8px;
		padding-bottom: 6px;
	}

	.status-btn {
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		background: var(--fill);
		color: var(--accent);
	}

	@media (min-width: 900px) {
		.status-btn {
			display: none;
		}
	}

	.subtitle {
		margin: 4px 0 0;
		color: var(--label-2);
		font-size: 15px;
	}
</style>
