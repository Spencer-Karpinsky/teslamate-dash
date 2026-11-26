<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, duration, energy, money, temperature } from '#lib/units.js';

	let { data } = $props();
	const p = $derived(data.prefs);
	const s = $derived(data.session);
	const carQ = $derived(page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '');

	// Charge curve: power against battery %. Samples arrive in time order; keep the peak per percent.
	const curve = $derived.by(() => {
		const byLevel = new Map<number, number>();
		for (const c of data.curve) if (c.level != null) byLevel.set(c.level, Math.max(byLevel.get(c.level) ?? 0, c.power));
		const levels = [...byLevel.keys()].sort((a, b) => a - b);
		return { x: levels, y: levels.map((l) => byLevel.get(l)!) };
	});
	const kindLabel = $derived(s.kind === 'supercharger' ? 'Supercharger' : s.kind === 'home' ? 'Home' : s.fast ? 'DC fast charger' : 'AC charger');
	const efficiencyPct = $derived(s.kwh && s.usedKwh ? Math.round((s.kwh / s.usedKwh) * 100) : null);
</script>

<BackLink href={resolve('/charging') + carQ} label="Charging" />
<PageHeader title={s.place ?? 'Charging session'} subtitle="{dateTime(s.start, p)} · {kindLabel}" />

<section class="card">
	<div class="tiles">
		<div><span class="k">Added</span><span class="v num">{energy(s.kwh, p)}</span></div>
		<div><span class="k">Cost</span><span class="v num">{money(s.cost, p)}</span></div>
		<div><span class="k">Duration</span><span class="v num">{duration(s.minutes)}</span></div>
		<div><span class="k">Battery</span><span class="v num">{s.startLevel ?? '–'}→{s.endLevel ?? '–'}%</span></div>
	</div>
</section>

{#if curve.x.length > 2}
	<h3 class="group-title">Charge curve</h3>
	<section class="card chart">
		<Chart x={curve.x} ys={[curve.y]} xKind="number" xLabel="%" series={[{ label: 'Power', unit: 'kW', color: '#30d158' }]} yMin={0} />
	</section>
{/if}

{#if s.lat != null && s.lon != null}
	<h3 class="group-title">Location</h3>
	<MapView marker={[s.lat, s.lon]} height={200} />
{/if}

<h3 class="group-title">Details</h3>
<ul class="group">
	<li><span class="label">Type</span><span class="value">{s.fast ? 'DC' : 'AC'} · {kindLabel}</span></li>
	<li><span class="label">Peak power</span><span class="value">{s.maxPower == null ? '–' : `${s.maxPower} kW`}</span></li>
	<li><span class="label">Energy used</span><span class="value">{energy(s.usedKwh, p)}{efficiencyPct ? ` · ${efficiencyPct}% efficient` : ''}</span></li>
	<li><span class="label">Price per kWh</span><span class="value">{s.cost != null && s.kwh ? money(s.cost / s.kwh, p) : '–'}</span></li>
	<li><span class="label">Outside temperature</span><span class="value">{temperature(s.outsideTemp, p)}</span></li>
	<li><span class="label">Ended</span><span class="value">{s.end ? dateTime(s.end, p) : 'Still charging'}</span></li>
</ul>

<style>
	.card {
		margin-top: 16px;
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

	.tiles div {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.k {
		font-size: 13px;
		color: var(--label-2);
	}

	.v {
		font: 600 20px var(--font-display);
		letter-spacing: -0.02em;
	}

	.chart {
		margin-top: 0;
		padding: 14px 12px 8px;
	}
</style>
