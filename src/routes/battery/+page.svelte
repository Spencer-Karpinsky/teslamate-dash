<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import BackLink from '#lib/components/BackLink.svelte';
	import Chart from '#lib/components/Chart.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, distance, energy, toLength } from '#lib/units.js';

	let { data } = $props();
	const p = $derived(data.prefs);
	const b = $derived(data.battery);
	const carQ = $derived(page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '');

	const pct = $derived(b?.healthPct ?? null);
	const color = $derived(pct == null ? 'var(--grey)' : pct >= 90 ? 'var(--green)' : pct >= 80 ? 'var(--orange)' : 'var(--red)');

	// One point per month, as range at 100% in the user's unit.
	const chart = $derived.by(() => {
		const months = b?.months ?? [];
		const label = (m: string, month: 'short' | 'long') =>
			new Intl.DateTimeFormat(p.locale, { month, year: month === 'long' ? 'numeric' : '2-digit', timeZone: 'UTC' }).format(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 1, 1));
		return {
			x: months.map((_, i) => i),
			y: months.map((m) => Math.round(toLength(m.rangeAt100, p) * 10) / 10),
			names: Object.fromEntries(months.map((m, i) => [i, label(m.month, 'short')])),
			tip: (i: number) => (months[Math.round(i)] ? `${label(months[Math.round(i)].month, 'long')} · ${months[Math.round(i)].sessions} sessions` : '')
		};
	});
</script>

<BackLink href={resolve('/') + carQ} label="Now" />
<PageHeader title="Battery health" subtitle="Estimated from your charging sessions" />

{#if b && b.current}
	<section class="card hero">
		<div class="ring" style:--pct={pct ?? 0} style:--c={color}>
			<span class="num">{pct == null ? '–' : Math.round(pct)}<small>%</small></span>
		</div>
		<div class="facts">
			<div><span class="k">Range at 100% now</span><span class="v num">{distance(b.current.rangeAt100, p)}</span></div>
			<div><span class="k">When new</span><span class="v num">{b.original ? distance(b.original.rangeAt100, p) : '–'}</span></div>
			<div><span class="k">Usable capacity</span><span class="v num">{energy(b.current.kwh, p)}</span></div>
			<div><span class="k">Lost</span><span class="v num">{b.original ? energy(Math.max(0, b.original.kwh - b.current.kwh), p) : '–'}</span></div>
		</div>
	</section>

	{#if chart.x.length > 1}
		<h3 class="group-title">{p.range === 'rated' ? 'Rated' : 'Ideal'} range at 100%, by month</h3>
		<section class="card chart">
			<Chart x={chart.x} ys={[chart.y]} tipX={chart.tip} xKind="number" xNames={chart.names} series={[{ label: 'At 100%', unit: p.length, color: '#30d158' }]} height={190} />
		</section>
	{/if}

	<p class="group-foot">
		From {b.sessions} charging sessions since {dateTime(b.since, p, { month: 'short', year: 'numeric' })}. “When new” is the best of the first
		sessions TeslaMate recorded, so a car bought used starts from its age then. Readings vary with temperature and battery balancing;
		watch the trend, not one month.
	</p>
{:else}
	<section class="card empty">Not enough charging sessions yet. It needs sessions that end at 40% or more.</section>
{/if}

<style>
	.hero {
		margin-top: 16px;
		display: flex;
		align-items: center;
		gap: 22px;
		flex-wrap: wrap;
	}

	.ring {
		--size: 120px;
		width: var(--size);
		height: var(--size);
		border-radius: 50%;
		display: grid;
		place-items: center;
		flex: none;
		background:
			radial-gradient(closest-side, var(--card) 79%, transparent 80% 100%),
			conic-gradient(var(--c) calc(var(--pct) * 1%), var(--fill) 0);
	}

	.ring span {
		font: 700 36px var(--font-display);
		letter-spacing: -0.03em;
	}

	.ring small {
		font-size: 18px;
		color: var(--label-2);
		font-weight: 600;
	}

	.facts {
		flex: 1;
		min-width: 200px;
		display: grid;
		grid-template-columns: repeat(2, 1fr);
		gap: 14px 12px;
	}

	.facts div {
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
		padding: 14px 12px 8px;
	}

	.empty {
		margin-top: 16px;
		color: var(--label-2);
		text-align: center;
	}
</style>
