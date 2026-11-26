<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import DateFilter from '#lib/components/DateFilter.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, duration, energy, money } from '#lib/units.js';
	import House from '@lucide/svelte/icons/house';
	import Zap from '@lucide/svelte/icons/zap';
	import PlugZap from '@lucide/svelte/icons/plug-zap';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let { data } = $props();
	const p = $derived(data.prefs);
	const carQ = $derived(page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '');

	const kinds = {
		home: { label: 'Home', color: 'var(--green)', icon: House },
		supercharger: { label: 'Supercharger', color: 'var(--red)', icon: Zap },
		other: { label: 'Other', color: 'var(--blue)', icon: PlugZap }
	} as const;
	type Kind = keyof typeof kinds;

	const months = $derived.by(() => {
		const by = new Map<string, { month: string; total: number; cost: number | null; parts: Record<Kind, { kwh: number; cost: number | null; n: number }> }>();
		for (const m of data.months) {
			let row = by.get(m.month);
			if (!row) {
				row = { month: m.month, total: 0, cost: null, parts: { home: { kwh: 0, cost: null, n: 0 }, supercharger: { kwh: 0, cost: null, n: 0 }, other: { kwh: 0, cost: null, n: 0 } } };
				by.set(m.month, row);
			}
			row.parts[m.kind] = { kwh: m.kwh, cost: m.cost, n: m.sessions };
			row.total += m.kwh;
			if (m.cost != null) row.cost = (row.cost ?? 0) + m.cost;
		}
		return [...by.values()];
	});
	const maxKwh = $derived(Math.max(1, ...months.map((m) => m.total)));
	const totals = $derived({
		kwh: data.sessions.reduce((s, x) => s + (x.kwh ?? 0), 0),
		cost: data.sessions.reduce((s, x) => s + (x.cost ?? 0), 0)
	});
	const monthName = (ym: string) => {
		const [y, m] = ym.split('-').map(Number);
		return new Intl.DateTimeFormat(p.locale, { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(Date.UTC(y, m - 1, 1));
	};
</script>

<PageHeader title="Charging" subtitle="{data.sessions.length} sessions · {energy(totals.kwh, p, 0)} · {money(totals.cost, p)}" />

<h3 class="group-title">Last 12 months</h3>
<section class="card months">
	<div class="legend">
		{#each Object.entries(kinds) as [, k] (k.label)}<span><i style:background={k.color}></i>{k.label}</span>{/each}
	</div>
	{#each months as m (m.month)}
		<div class="month">
			<span class="mname">{monthName(m.month)}</span>
			<div class="stack" title="{energy(m.total, p, 0)}">
				{#each Object.entries(kinds) as [key, k] (key)}
					{@const part = m.parts[key as Kind]}
					{#if part.kwh > 0}
						<span style:width="{(part.kwh / maxKwh) * 100}%" style:background={k.color} title="{k.label}: {energy(part.kwh, p, 0)} · {money(part.cost, p)}"></span>
					{/if}
				{/each}
			</div>
			<span class="mval num">{energy(m.total, p, 0)}<small>{money(m.cost, p)}</small></span>
		</div>
	{:else}
		<p class="none">No charging in the last 12 months.</p>
	{/each}
</section>
{#if months.length}
	<ul class="group split">
		{#each Object.entries(kinds) as [key, k] (key)}
			{@const sum = months.reduce((a, m) => ({ kwh: a.kwh + m.parts[key as Kind].kwh, cost: a.cost + (m.parts[key as Kind].cost ?? 0), n: a.n + m.parts[key as Kind].n }), { kwh: 0, cost: 0, n: 0 })}
			<li>
				<span class="icon-tile" style:background={k.color}><k.icon size={17} /></span>
				<span class="label">{k.label} <small class="sub">{sum.n} sessions</small></span>
				<span class="value">{energy(sum.kwh, p, 0)} · {money(sum.cost, p)}</span>
			</li>
		{/each}
	</ul>
	<p class="group-foot">Home is a geofence with “home” in its name. Supercharger is Tesla DC charging.</p>
{/if}

<h3 class="group-title">Sessions</h3>
<DateFilter from={data.filters.from} to={data.filters.to} />

<ul class="group sessions">
	{#each data.sessions as s (s.id)}
		{@const k = kinds[s.kind]}
		<li>
			<a href={resolve('/charging/[id]', { id: String(s.id) }) + carQ}>
				<span class="icon-tile" style:background={k.color}><k.icon size={17} /></span>
				<span class="main">
					<span class="place">{s.place ?? 'Unknown place'}</span>
					<span class="meta num">{dateTime(s.start, p, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · {s.fast ? 'DC' : 'AC'} · {duration(s.minutes)} · {s.startLevel ?? '–'}→{s.endLevel ?? '–'}%</span>
				</span>
				<span class="right num">
					<span>{energy(s.kwh, p)}</span>
					<small>{money(s.cost, p)}</small>
				</span>
				<ChevronRight size={18} class="chev" />
			</a>
		</li>
	{:else}
		<li class="none">No charging sessions in this range.</li>
	{/each}
</ul>

<style>
	.months {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 18px;
	}

	.legend {
		display: flex;
		gap: 14px;
		font-size: 12px;
		color: var(--label-2);
		margin-bottom: 4px;
	}

	.legend i {
		display: inline-block;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-right: 5px;
	}

	.month {
		display: grid;
		grid-template-columns: 52px 1fr auto;
		align-items: center;
		gap: 10px;
		font-size: 14px;
	}

	.mname {
		color: var(--label-2);
	}

	.stack {
		display: flex;
		height: 12px;
		border-radius: 999px;
		overflow: hidden;
		background: var(--fill);
	}

	.stack span {
		height: 100%;
	}

	.stack span + span {
		box-shadow: inset 1.5px 0 0 var(--card);
	}

	.mval {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		min-width: 74px;
		font-weight: 500;
		line-height: 1.15;
	}

	.mval small,
	.right small,
	.sub {
		display: block;
		color: var(--label-2);
		font-size: 12px;
		font-weight: 400;
	}

	.split {
		margin-top: 12px;
	}

	.sessions {
		margin-top: 12px;
	}

	.sessions li {
		padding: 0;
	}

	.sessions a {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 11px 12px 11px 16px;
		color: var(--label);
	}

	.sessions a:active {
		background: var(--fill);
	}

	@media (hover: hover) {
		.sessions a:hover {
			background: var(--fill);
		}
	}

	.main {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.place {
		font-weight: 500;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.meta {
		font-size: 13px;
		color: var(--label-2);
	}

	.right {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		font-size: 15px;
		font-weight: 500;
	}

	.sessions :global(.chev) {
		color: var(--label-3);
		flex: none;
	}

	.none {
		color: var(--label-2);
		justify-content: center;
		padding: 16px !important;
	}
</style>
