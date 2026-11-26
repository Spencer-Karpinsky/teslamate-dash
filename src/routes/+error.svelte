<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
</script>

<section class="card err">
	<span class="glyph"><TriangleAlert size={28} /></span>
	<h1>{page.status === 404 ? 'Page not found' : 'Something went wrong'}</h1>
	<p>
		{page.status === 404
			? 'There’s nothing at this address.'
			: 'The page couldn’t load its data. The Status page shows whether the database is reachable.'}
	</p>
	<a class="btn" href={page.status === 404 ? resolve('/') : resolve('/status')}>{page.status === 404 ? 'Go to Now' : 'Open Status'}</a>
</section>

<style>
	.err {
		margin-top: calc(32px + env(safe-area-inset-top));
		text-align: center;
		padding: 40px 24px;
	}

	.glyph {
		display: inline-grid;
		place-items: center;
		width: 56px;
		height: 56px;
		border-radius: 16px;
		background: color-mix(in srgb, var(--orange) 16%, transparent);
		color: var(--orange);
	}

	h1 {
		margin-top: 14px;
		font-size: 22px;
		font-weight: 600;
	}

	p {
		color: var(--label-2);
		margin: 6px auto 20px;
		max-width: 36ch;
	}

	.btn {
		display: inline-block;
		padding: 11px 22px;
		border-radius: 999px;
		background: var(--accent);
		color: #fff;
		font-weight: 600;
	}

	.btn:active {
		opacity: 0.7;
	}
</style>
