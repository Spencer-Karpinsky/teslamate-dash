<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, distance, duration, efficiency, energy, money, moneyPerDistance, toLength, whPerUnit } from '#lib/units.js';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Trophy from '@lucide/svelte/icons/trophy';
	import Leaf from '@lucide/svelte/icons/leaf';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Zap from '@lucide/svelte/icons/zap';

	let { data } = $props();
	const p = $derived(data.prefs);
	const nav = $derived(data.nav);
	const c = $derived(data.current);
	const prior = $derived(data.prior);

	const link = (params: Record<string, string>) => {
		const q = new URLSearchParams(params);
		const car = page.url.searchParams.get('car');
		if (car) q.set('car', car);
		return `${resolve('/recap')}?${q}`;
	};

	const title = $derived.by(() => {
		if (nav.view === 'year') return nav.period;
		const [y, m] = nav.period.split('-').map(Number);
		return new Intl.DateTimeFormat(p.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1));
	});
	const prevName = $derived(nav.view === 'year' ? 'last year' : 'last month');

	/** Percent change, or null when there's nothing to compare with. */
	const delta = (now: number | null | undefined, before: number | null | undefined) =>
		now == null || before == null || before === 0 ? null : ((now - before) / Math.abs(before)) * 100;

	const stats = $derived.by(() => {
		if (!c || !prior) return [];
		const eff = whPerUnit(c.kwh, c.km, p), effPrior = whPerUnit(prior.kwh, prior.km, p);
		const cpd = c.chargeCost != null && c.km ? c.chargeCost / c.km : null;
		const cpdPrior = prior.chargeCost != null && prior.km ? prior.chargeCost / prior.km : null;
		return [
			{ k: 'Distance', v: distance(c.km, p), d: delta(c.km, prior.km), goodUp: null },
			{ k: 'Drives', v: String(c.drives), d: delta(c.drives, prior.drives), goodUp: null },
			{ k: 'Energy used', v: energy(c.kwh, p, 0), d: delta(c.kwh, prior.kwh), goodUp: null },
			{ k: 'Charging cost', v: money(c.chargeCost, p), d: delta(c.chargeCost, prior.chargeCost), goodUp: false },
			{ k: `Cost per ${p.length}`, v: moneyPerDistance(c.chargeCost, c.km, p), d: delta(cpd, cpdPrior), goodUp: false },
			{ k: 'Efficiency', v: efficiency(c.kwh, c.km, p), d: delta(eff, effPrior), goodUp: false },
			{ k: 'Time driving', v: duration(c.minutes), d: delta(c.minutes, prior.minutes), goodUp: null },
			{ k: 'Energy charged', v: energy(c.chargeKwh, p, 0), d: delta(c.chargeKwh, prior.chargeKwh), goodUp: null }
		];
	});

	const chart = $derived.by(() => {
		const bars = data.bars;
		if (nav.view === 'year') {
			const byMonth = new Map(bars.map((b) => [Number(b.bucket.slice(5, 7)), b.km]));
			const x = Array.from({ length: 12 }, (_, i) => i + 1);
			const names = Object.fromEntries(x.map((m) => [m, new Intl.DateTimeFormat(p.locale, { month: 'narrow', timeZone: 'UTC' }).format(Date.UTC(2000, m - 1, 1))]));
			const tip = (m: number) => new Intl.DateTimeFormat(p.locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(+nav.period, m - 1, 1));
			return { x, y: x.map((m) => toLength(byMonth.get(m) ?? 0, p)), names, tip };
		}
		const [y, m] = nav.period.split('-').map(Number);
		const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
		const byDay = new Map(bars.map((b) => [Number(b.bucket.slice(8, 10)), b.km]));
		const x = Array.from({ length: days }, (_, i) => i + 1);
		const names = Object.fromEntries(x.filter((d) => d === 1 || d % 5 === 0).map((d) => [d, String(d)]));
		const tip = (d: number) => new Intl.DateTimeFormat(p.locale, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, d));
		return { x, y: x.map((d) => toLength(byDay.get(d) ?? 0, p)), names, tip };
	});
</script>

<PageHeader {title} subtitle={nav.view === 'year' ? 'Year in review' : 'Month in review'} />

<div class="controls">
	<div class="seg" role="group" aria-label="View">
		<a href={link({ view: 'month' })} class:on={nav.view === 'month'}>Month</a>
		<a href={link({ view: 'year' })} class:on={nav.view === 'year'}>Year</a>
	</div>
	<div class="steps">
		<a href={link({ view: nav.view, period: nav.previous })} aria-label="Previous"><ChevronLeft size={20} /></a>
		{#if nav.next}
			<a href={link({ view: nav.view, period: nav.next })} aria-label="Next"><ChevronRight size={20} /></a>
		{:else}
			<span class="disabled"><ChevronRight size={20} /></span>
		{/if}
	</div>
</div>

{#if c}
	<section class="card stats">
		{#each stats as s (s.k)}
			<div>
				<span class="k">{s.k}</span>
				<span class="v num">{s.v}</span>
				{#if s.d != null && Math.abs(s.d) >= 0.5}
					<span class="d num" class:good={s.goodUp !== null && (s.d > 0) === s.goodUp} class:bad={s.goodUp !== null && (s.d > 0) !== s.goodUp}>
						{s.d > 0 ? '▲' : '▼'} {Math.abs(Math.round(s.d))}% vs {prevName}
					</span>
				{:else}
					<span class="d muted">– vs {prevName}</span>
				{/if}
			</div>
		{/each}
	</section>

	<h3 class="group-title">Distance by {nav.view === 'year' ? 'month' : 'day'}</h3>
	<section class="card chart">
		{#key `${nav.view}-${nav.period}-${p.length}`}
			<Chart x={chart.x} ys={[chart.y]} xKind="number" xNames={chart.names} tipX={chart.tip} series={[{ label: 'Distance', unit: p.length, bars: true, color: '#0a84ff' }]} yMin={0} height={170} />
		{/key}
	</section>

	{#if data.hl}
		{@const h = data.hl}
		<h3 class="group-title">Highlights</h3>
		<ul class="group">
			{#if h.longest}
				<li>
					<span class="icon-tile" style:background="var(--orange)"><Trophy size={17} /></span>
					<a class="label" href={resolve('/drives/[id]', { id: String(h.longest.id) }) + (page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '')}>
						Longest drive<small>{h.longest.from ?? '?'} → {h.longest.to ?? '?'} · {dateTime(h.longest.start, p, { month: 'short', day: 'numeric' })}</small>
					</a>
					<span class="value">{distance(h.longest.km, p, 1)}</span>
				</li>
			{/if}
			{#if h.efficient}
				<li>
					<span class="icon-tile" style:background="var(--green)"><Leaf size={17} /></span>
					<a class="label" href={resolve('/drives/[id]', { id: String(h.efficient.id) }) + (page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '')}>
						Most efficient drive<small>{h.efficient.from ?? '?'} → {h.efficient.to ?? '?'} · {distance(h.efficient.km, p, 1)}</small>
					</a>
					<span class="value">{efficiency(h.efficient.kwh, h.efficient.km, p)}</span>
				</li>
			{/if}
			{#each h.places as pl, i (pl.name)}
				<li>
					<span class="icon-tile" style:background="var(--red)"><MapPin size={17} /></span>
					<span class="label">{i === 0 ? 'Most visited' : `#${i + 1} visited`}<small>{pl.name}</small></span>
					<span class="value">{pl.visits} visits</span>
				</li>
			{/each}
			{#if h.chargeSpot}
				<li>
					<span class="icon-tile" style:background="var(--blue)"><Zap size={17} /></span>
					<span class="label">Busiest charging spot<small>{h.chargeSpot.name}</small></span>
					<span class="value">{h.chargeSpot.sessions} · {energy(h.chargeSpot.kwh, p, 0)}</span>
				</li>
			{/if}
			{#if !h.longest && !h.chargeSpot}
				<li class="muted">No drives or charging in this period.</li>
			{/if}
		</ul>
	{/if}
{/if}

<style>
	.controls {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin: 14px 0 16px;
	}

	.seg {
		display: flex;
		padding: 2px;
		border-radius: 9px;
		background: var(--fill);
	}

	.seg a {
		padding: 6px 18px;
		border-radius: 7px;
		font-size: 13px;
		font-weight: 500;
		color: var(--label);
	}

	.seg a.on {
		background: var(--card-raised);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
	}

	.steps {
		display: flex;
		gap: 8px;
	}

	.steps a,
	.steps .disabled {
		display: grid;
		place-items: center;
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: var(--fill);
		color: var(--accent);
	}

	.steps .disabled {
		color: var(--label-3);
	}

	.stats {
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 18px 12px;
	}

	@media (min-width: 640px) {
		.stats {
			grid-template-columns: repeat(4, 1fr);
		}
	}

	.stats > div {
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-width: 0;
	}

	.k {
		font-size: 13px;
		color: var(--label-2);
	}

	.v {
		font: 600 21px var(--font-display);
		letter-spacing: -0.02em;
	}

	.d {
		font-size: 12px;
		color: var(--label-2);
	}

	.d.good {
		color: var(--green);
	}

	.d.bad {
		color: var(--orange);
	}

	.muted {
		color: var(--label-3);
	}

	.chart {
		padding: 14px 12px 8px;
	}

	.group .label {
		display: flex;
		flex-direction: column;
		color: var(--label);
	}

	.group .label small {
		color: var(--label-2);
		font-size: 13px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
