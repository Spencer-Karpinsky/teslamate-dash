<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import MapView from '#lib/components/MapView.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, distance, duration, efficiency, energy, money, temperature, toLength } from '#lib/units.js';

	let { data } = $props();
	const p = $derived(data.prefs);
	const d = $derived(data.drive);
	const carQ = $derived(page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '');

	const route = $derived(data.route.map((r) => [r.lat, r.lon] as [number, number]));
	const t = $derived(data.route.map((r) => r.t));
	const speed = $derived(data.route.map((r) => (r.speed == null ? null : toLength(r.speed, p))));
	const power = $derived(data.route.map((r) => r.power));
	const elevation = $derived(data.route.map((r) => (r.elevation == null ? null : p.length === 'mi' ? r.elevation * 3.28084 : r.elevation)));
	const cost = $derived(d.kwh != null && data.price != null ? d.kwh * data.price : null);
	const title = $derived(dateTime(d.start, p, { weekday: 'short', month: 'short', day: 'numeric' }));
</script>

<BackLink href={resolve('/drives') + carQ} label="Drives" />
<PageHeader {title} subtitle="{dateTime(d.start, p, { timeStyle: 'short' })} – {dateTime(d.end, p, { timeStyle: 'short' })}" />

<section class="trip card">
	<div class="ends">
		<div><span class="dot start"></span><span>{d.from ?? 'Unknown'}</span></div>
		<div><span class="dot end"></span><span>{d.to ?? 'Unknown'}</span></div>
	</div>
	<div class="tiles">
		<div><span class="k">Distance</span><span class="v num">{distance(d.km, p, 1)}</span></div>
		<div><span class="k">Duration</span><span class="v num">{duration(d.minutes)}</span></div>
		<div><span class="k">Energy</span><span class="v num">{energy(d.kwh, p)}</span></div>
		<div><span class="k">Efficiency</span><span class="v num">{efficiency(d.kwh, d.km, p)}</span></div>
	</div>
</section>

{#if route.length > 1}
	<div class="map"><MapView {route} height={280} /></div>
{/if}

{#if t.length > 2}
	<h3 class="group-title">Speed</h3>
	<section class="card chart"><Chart x={t} ys={[speed]} series={[{ label: 'Speed', unit: p.length === 'mi' ? 'mph' : 'km/h', color: '#0a84ff' }]} tz={p.tz} yMin={0} /></section>

	<h3 class="group-title">Power</h3>
	<section class="card chart"><Chart x={t} ys={[power]} series={[{ label: 'Power', unit: 'kW', color: '#ff9f0a' }]} tz={p.tz} /></section>

	{#if elevation.some((e) => e != null)}
		<h3 class="group-title">Elevation</h3>
		<section class="card chart"><Chart x={t} ys={[elevation]} series={[{ label: 'Elevation', unit: p.length === 'mi' ? 'ft' : 'm', color: '#30d158' }]} tz={p.tz} /></section>
	{/if}
{/if}

<h3 class="group-title">Details</h3>
<ul class="group">
	<li><span class="label">Max speed</span><span class="value">{d.speedMax == null ? '–' : `${Math.round(toLength(d.speedMax, p))} ${p.length === 'mi' ? 'mph' : 'km/h'}`}</span></li>
	<li><span class="label">Max power</span><span class="value">{d.powerMax == null ? '–' : `${d.powerMax} kW`}</span></li>
	<li><span class="label">Battery</span><span class="value">{d.startLevel ?? '–'}% → {d.endLevel ?? '–'}%</span></li>
	<li><span class="label">Range used</span><span class="value">{d.startRange != null && d.endRange != null ? distance(d.startRange - d.endRange, p) : '–'}</span></li>
	<li><span class="label">Outside · inside</span><span class="value">{temperature(d.outsideTemp, p)} · {temperature(d.insideTemp, p)}</span></li>
	{#if d.ascent != null}<li><span class="label">Climb · descent</span><span class="value">{p.length === 'mi' ? `${Math.round(d.ascent * 3.28084)} · ${Math.round((d.descent ?? 0) * 3.28084)} ft` : `${d.ascent} · ${d.descent ?? 0} m`}</span></li>{/if}
	<li><span class="label">Estimated cost</span><span class="value">{money(cost, p)}</span></li>
</ul>
<p class="group-foot">Energy is estimated from range used, as TeslaMate does. Cost uses your average price per kWh over the last 12 months.</p>

<style>
	.trip {
		margin-top: 16px;
	}

	.ends {
		display: flex;
		flex-direction: column;
		gap: 8px;
		margin-bottom: 18px;
		font-weight: 500;
	}

	.ends div {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		flex: none;
	}

	.dot.start {
		background: var(--green);
	}

	.dot.end {
		background: var(--red);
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

	.map {
		margin-top: 16px;
	}

	.chart {
		padding: 14px 12px 8px;
	}
</style>
