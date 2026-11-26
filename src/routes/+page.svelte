<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import { invalidate } from '$app/navigation';
	import { age, distance, duration, energy, temperature, efficiency, percent, toLength } from '#lib/units.js';
	import Zap from '@lucide/svelte/icons/zap';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Gauge from '@lucide/svelte/icons/gauge';
	import Thermometer from '@lucide/svelte/icons/thermometer';
	import Cpu from '@lucide/svelte/icons/cpu';
	import Route from '@lucide/svelte/icons/route';
	import BatteryFull from '@lucide/svelte/icons/battery-full';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	let { data } = $props();
	const p = $derived(data.prefs);
	const n = $derived(data.now);

	const stateInfo = {
		driving: { label: 'Driving', color: 'var(--blue)' },
		charging: { label: 'Charging', color: 'var(--green)' },
		online: { label: 'Parked', color: 'var(--accent)' },
		asleep: { label: 'Asleep', color: 'var(--grey)' },
		offline: { label: 'Offline', color: 'var(--orange)' },
		unknown: { label: 'Unknown', color: 'var(--grey)' }
	} as const;

	// Refresh every minute, more often while the car is doing something.
	$effect(() => {
		const busy = n?.state === 'driving' || n?.state === 'charging';
		const t = setInterval(() => invalidate('app:now'), busy ? 15_000 : 60_000);
		return () => clearInterval(t);
	});

	let tick = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (tick = Date.now()), 30_000);
		return () => clearInterval(t);
	});

	const sinceMin = $derived(n?.since ? (tick - new Date(n.since).getTime()) / 60_000 : null);
	const battery = $derived(n?.battery ?? null);
	const batteryColor = $derived(
		n?.state === 'charging' ? 'var(--green)' : battery == null ? 'var(--grey)' : battery <= 20 ? 'var(--red)' : battery <= 35 ? 'var(--orange)' : 'var(--green)'
	);
</script>

<PageHeader title="Now" subtitle={data.car?.name} />

{#if n}
	{@const s = stateInfo[n.state]}
	<section class="hero card">
		<div class="state">
			<span class="pill" style:--c={s.color}><span class="pulse" class:live={n.state === 'driving' || n.state === 'charging'}></span>{s.label}</span>
			{#if sinceMin != null}<span class="since">for {duration(Math.max(0, sinceMin))}</span>{/if}
		</div>

		<div class="big">
			<div class="pct num">{battery ?? '–'}<span>%</span></div>
			<div class="range">
				<span class="range-num num">{distance(n.rangeKm, p)}</span>
				<span class="range-label">{p.range === 'rated' ? 'Rated' : 'Ideal'} range</span>
			</div>
		</div>

		<div class="bar" aria-hidden="true">
			<div class="fill" style:width="{battery ?? 0}%" style:background={batteryColor}></div>
		</div>

		<p class="fresh" class:stale={n.lastSeen && tick - new Date(n.lastSeen).getTime() > 6 * 3600_000}>
			Last heard from {age(n.lastSeen, tick)}
		</p>
	</section>

	{#if n.charging}
		{@const c = n.charging}
		<h3 class="group-title">Charging session</h3>
		<section class="card charge">
			<div class="tiles">
				<div><span class="k">Power</span><span class="v num">{c.powerKw ?? '–'} <small>kW</small></span></div>
				<div><span class="k">Added</span><span class="v num">{energy(c.addedKwh, p)}</span></div>
				<div><span class="k">Elapsed</span><span class="v num">{duration((tick - new Date(c.start).getTime()) / 60_000)}</span></div>
				<div><span class="k">Battery</span><span class="v num">{c.startLevel ?? '–'}% → {c.level ?? '–'}%</span></div>
			</div>
			<p class="note"><Zap size={14} /> {c.fast ? 'DC fast charging' : 'AC charging'}</p>
		</section>
	{/if}

	<h3 class="group-title">Location</h3>
	<section class="loc">
		{#if n.lat != null && n.lon != null}
			<MapView marker={[n.lat, n.lon]} height={200} />
		{/if}
		<ul class="group">
			<li>
				<span class="icon-tile" style:background="var(--red)"><MapPin size={17} /></span>
				<span class="label">{n.state === 'driving' ? 'On the road' : (n.place ?? 'Unknown place')}</span>
				{#if n.state === 'driving' && n.speedKmh != null}
					<span class="value">{Math.round(toLength(n.speedKmh, p))} {p.length === 'mi' ? 'mph' : 'km/h'}</span>
				{/if}
			</li>
		</ul>
	</section>

	<h3 class="group-title">Today</h3>
	<section class="card today">
		<div class="tiles">
			<div><span class="k">Driven</span><span class="v num">{distance(n.today.km, p, 1)}</span></div>
			<div><span class="k">Energy</span><span class="v num">{energy(n.today.kwh, p)}</span></div>
			<div><span class="k">Drives</span><span class="v num">{n.today.drives}</span></div>
			<div><span class="k">Efficiency</span><span class="v num">{efficiency(n.today.kwh, n.today.km, p)}</span></div>
		</div>
	</section>

	<h3 class="group-title">Car</h3>
	<ul class="group">
		<li><span class="icon-tile" style:background="var(--blue)"><Gauge size={17} /></span><span class="label">Odometer</span><span class="value">{distance(n.odometerKm, p)}</span></li>
		<li><span class="icon-tile" style:background="var(--orange)"><Thermometer size={17} /></span><span class="label">Outside · inside</span><span class="value">{temperature(n.outsideTemp, p)} · {temperature(n.insideTemp, p)}</span></li>
		{#if data.battery}
			<li class="link">
				<a href={resolve('/battery') + page.url.search}>
					<span class="icon-tile" style:background="var(--green)"><BatteryFull size={17} /></span>
					<span class="label">Battery health</span>
					<span class="value">{percent(data.battery.pct, p)}% · {energy(data.battery.kwh, p, 0)}</span>
					<ChevronRight size={18} class="chev" />
				</a>
			</li>
		{/if}
		<li><span class="icon-tile" style:background="var(--grey)"><Cpu size={17} /></span><span class="label">Software</span><span class="value">{n.version ?? '–'}</span></li>
		<li><span class="icon-tile" style:background="var(--green)"><Route size={17} /></span><span class="label">Range type</span><span class="value">{p.range === 'rated' ? 'Rated' : 'Ideal'}</span></li>
	</ul>
{:else if data.health.ok}
	<section class="card empty">No car found in TeslaMate’s database yet.</section>
{/if}

<style>
	.hero {
		margin-top: 16px;
		padding: 22px;
	}

	.state {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.pill {
		display: inline-flex;
		align-items: center;
		gap: 7px;
		padding: 4px 11px 4px 9px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--c) 15%, transparent);
		color: var(--c);
		font-size: 14px;
		font-weight: 600;
	}

	.pulse {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c);
	}

	.pulse.live {
		animation: pulse 1.6s ease-in-out infinite;
	}

	@keyframes pulse {
		50% {
			opacity: 0.35;
			transform: scale(0.8);
		}
	}

	.since {
		color: var(--label-2);
		font-size: 14px;
	}

	.big {
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: 16px;
		margin: 18px 0 14px;
	}

	.pct {
		font: 700 72px/0.9 var(--font-display);
		letter-spacing: -0.04em;
	}

	.pct span {
		font-size: 34px;
		font-weight: 600;
		color: var(--label-2);
		margin-left: 2px;
	}

	.range {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		padding-bottom: 4px;
	}

	.range-num {
		font: 600 26px var(--font-display);
		letter-spacing: -0.02em;
	}

	.range-label {
		color: var(--label-2);
		font-size: 13px;
	}

	.bar {
		height: 10px;
		border-radius: 999px;
		background: var(--fill);
		overflow: hidden;
	}

	.fill {
		height: 100%;
		border-radius: 999px;
		transition: width 600ms var(--ease-spring);
	}

	.fresh {
		margin: 12px 0 0;
		font-size: 13px;
		color: var(--label-2);
	}

	.fresh.stale {
		color: var(--orange);
	}

	.tiles {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 16px 12px;
	}

	@media (min-width: 600px) {
		.tiles {
			grid-template-columns: repeat(4, 1fr);
		}
	}

	.tiles > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.k {
		font-size: 13px;
		color: var(--label-2);
	}

	.v {
		font: 600 22px var(--font-display);
		letter-spacing: -0.02em;
	}

	.v small {
		font-size: 14px;
		color: var(--label-2);
		font-weight: 500;
	}

	.note {
		display: flex;
		align-items: center;
		gap: 6px;
		margin: 14px 0 0;
		font-size: 13px;
		color: var(--green);
	}

	.loc {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.link {
		padding: 0 !important;
	}

	.link a {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: var(--tap);
		padding: 11px 12px 11px 16px;
		color: var(--label);
	}

	.link a:active {
		background: var(--fill);
	}

	.link :global(.chev) {
		color: var(--label-3);
		flex: none;
	}

	.empty {
		margin-top: 16px;
		color: var(--label-2);
		text-align: center;
	}
</style>
