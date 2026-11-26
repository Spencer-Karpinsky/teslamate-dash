<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import Gauge from '@lucide/svelte/icons/gauge';
	import Route from '@lucide/svelte/icons/route';
	import BatteryCharging from '@lucide/svelte/icons/battery-charging';
	import ChartColumn from '@lucide/svelte/icons/chart-column';
	import Activity from '@lucide/svelte/icons/activity';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import BatteryFull from '@lucide/svelte/icons/battery-full';

	let { data, children } = $props();

	const tabs = [
		{ href: '/', label: 'Now', icon: Gauge },
		{ href: '/drives', label: 'Drives', icon: Route },
		{ href: '/charging', label: 'Charging', icon: BatteryCharging },
		{ href: '/recap', label: 'Recap', icon: ChartColumn }
	] as const;

	// Keep the chosen car when moving between tabs.
	const carQuery = $derived(data.cars.length > 1 && data.car ? `?car=${data.car.id}` : '');
	// Route ids ignore BASE_PATH, so this works under a sub-path too.
	const route = $derived(page.route.id ?? '');
	const isActive = (href: string) => (href === '/' ? route === '/' : route.startsWith(href));
	const href = (to: '/' | '/drives' | '/charging' | '/recap' | '/status' | '/battery') => resolve(to) + carQuery;
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>{data.car?.name ?? 'TeslaMate'} · Dash</title>
</svelte:head>

{#if page.route.id === '/login'}
	<main class="bare">{@render children()}</main>
{:else}
<div class="shell">
	<nav class="sidebar" aria-label="Main">
		<div class="brand">
			<span class="brand-name">{data.car?.name ?? 'TeslaMate Dash'}</span>
			{#if data.car?.trim || data.car?.model}
				<span class="brand-sub">Model {data.car.model}{data.car.trim ? ` · ${data.car.trim}` : ''}</span>
			{/if}
		</div>
		{#if data.cars.length > 1}
			<div class="cars" role="group" aria-label="Car">
				{#each data.cars as c (c.id)}
					<a href={`${page.url.pathname}?car=${c.id}`} class:on={c.id === data.car?.id} aria-current={c.id === data.car?.id}>{c.name}</a>
				{/each}
			</div>
		{/if}
		<ul>
			{#each tabs as t (t.href)}
				<li>
					<a href={href(t.href)} class:on={isActive(t.href)} aria-current={isActive(t.href) ? 'page' : undefined}>
						<t.icon size={18} strokeWidth={2} />{t.label}
					</a>
				</li>
			{/each}
		</ul>
		<ul class="foot">
			<li>
				<a href={href('/battery')} class:on={isActive('/battery')}><BatteryFull size={18} strokeWidth={2} />Battery health</a>
			</li>
			<li>
				<a href={href('/status')} class:on={isActive('/status')}>
					<Activity size={18} strokeWidth={2} />Status
					{#if !data.health.ok}<span class="dot" title="Needs attention"></span>{/if}
				</a>
			</li>
		</ul>
	</nav>

	<main>
		<div class="content">
		{#if data.cars.length > 1}
			<div class="cars cars-mobile" role="group" aria-label="Car">
				{#each data.cars as c (c.id)}
					<a href={`${page.url.pathname}?car=${c.id}`} class:on={c.id === data.car?.id}>{c.name}</a>
				{/each}
			</div>
		{/if}
		{#if !data.health.ok && !isActive('/status')}
			<a class="banner" href={href('/status')}>
				<TriangleAlert size={18} />
				<span><strong>{data.health.problem} problem.</strong> {data.health.detail}</span>
			</a>
		{/if}
		{@render children()}
		</div>
	</main>

	<nav class="tabbar" aria-label="Tabs">
		{#each tabs as t (t.href)}
			<a href={href(t.href)} class:on={isActive(t.href)} aria-current={isActive(t.href) ? 'page' : undefined}>
				<t.icon size={24} strokeWidth={isActive(t.href) ? 2.25 : 1.75} />
				<span>{t.label}</span>
			</a>
		{/each}
	</nav>
</div>
{/if}

<style>
	.bare {
		margin: 0 auto;
	}

	.shell {
		min-height: 100dvh;
	}

	main {
		max-width: 760px;
		margin: 0 auto;
		padding: 0 16px calc(96px + env(safe-area-inset-bottom));
	}

	/* Phone: blurred bottom tab bar. */
	.sidebar {
		display: none;
	}

	.tabbar {
		position: fixed;
		inset: auto 0 0 0;
		z-index: 30;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
		background: var(--bar);
		backdrop-filter: saturate(180%) blur(20px);
		-webkit-backdrop-filter: saturate(180%) blur(20px);
		border-top: 0.5px solid var(--separator);
	}

	.tabbar a {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
		min-height: var(--tap);
		padding-top: 2px;
		font-size: 10px;
		font-weight: 500;
		color: var(--grey);
		transition: transform 160ms var(--ease-spring), color var(--dur);
	}

	.tabbar a:active {
		transform: scale(0.92);
	}

	.tabbar a.on {
		color: var(--accent);
	}

	.cars {
		display: flex;
		gap: 2px;
		padding: 2px;
		border-radius: 9px;
		background: var(--fill);
	}

	.cars a {
		flex: 1;
		text-align: center;
		padding: 6px 10px;
		border-radius: 7px;
		font-size: 13px;
		font-weight: 500;
		color: var(--label);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.cars a.on {
		background: var(--card-raised);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
	}

	.cars-mobile {
		margin: calc(10px + env(safe-area-inset-top)) 4px -4px;
	}

	.banner {
		display: flex;
		gap: 10px;
		align-items: flex-start;
		margin: 16px 0 0;
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--orange) 14%, var(--card));
		color: var(--label);
		font-size: 15px;
	}

	.banner :global(svg) {
		color: var(--orange);
		flex: none;
		margin-top: 1px;
	}

	/* Desktop: translucent sidebar like a Mac app. */
	@media (min-width: 900px) {
		.shell {
			--sidebar-w: 248px;
		}

		.tabbar,
		.cars-mobile {
			display: none;
		}

		main {
			margin-left: var(--sidebar-w);
			margin-right: 0;
			max-width: none;
			padding: 8px 40px 48px;
		}

		/* A readable column, centred in the space beside the sidebar. */
		.content {
			max-width: 860px;
			margin: 0 auto;
		}

		.sidebar {
			position: fixed;
			inset: 0 auto 0 0;
			width: var(--sidebar-w);
			display: flex;
			flex-direction: column;
			gap: 16px;
			padding: 28px 12px 16px;
			background: var(--sidebar);
			backdrop-filter: saturate(180%) blur(30px);
			-webkit-backdrop-filter: saturate(180%) blur(30px);
			border-right: 0.5px solid var(--separator);
		}

		.brand {
			display: flex;
			flex-direction: column;
			padding: 0 10px;
		}

		.brand-name {
			font: 600 17px var(--font-display);
		}

		.brand-sub {
			font-size: 13px;
			color: var(--label-2);
		}

		.sidebar ul {
			list-style: none;
			margin: 0;
			padding: 0;
			display: flex;
			flex-direction: column;
			gap: 2px;
		}

		.sidebar .foot {
			margin-top: auto;
		}

		.sidebar ul a {
			display: flex;
			align-items: center;
			gap: 10px;
			padding: 7px 10px;
			border-radius: 8px;
			color: var(--label);
			font-size: 15px;
			transition: background var(--dur);
		}

		.sidebar ul a :global(svg) {
			color: var(--accent);
		}

		.sidebar ul a:hover {
			background: var(--fill);
		}

		.sidebar ul a.on {
			background: var(--fill-strong);
			font-weight: 500;
		}

		.dot {
			width: 8px;
			height: 8px;
			border-radius: 50%;
			background: var(--orange);
			margin-left: auto;
		}
	}
</style>
