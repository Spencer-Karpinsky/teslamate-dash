<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import DateFilter from '#lib/components/DateFilter.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { dateTime, distance, duration, efficiency, energy, localDay, addDays } from '#lib/units.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	let { data } = $props();
	const p = $derived(data.prefs);

	type Drive = (typeof data.drives)[number];
	const groups = $derived.by(() => {
		const out: { day: string; drives: Drive[]; km: number; kwh: number }[] = [];
		for (const d of data.drives) {
			const day = localDay(d.start, p);
			let g = out.at(-1);
			if (!g || g.day !== day) out.push((g = { day, drives: [], km: 0, kwh: 0 }));
			g.drives.push(d);
			g.km += d.km ?? 0;
			g.kwh += d.kwh ?? 0;
		}
		return out;
	});

	const today = $derived(localDay(new Date(), p));
	function dayLabel(day: string) {
		if (day === today) return 'Today';
		if (day === addDays(today, -1)) return 'Yesterday';
		const [y, m, d] = day.split('-').map(Number);
		return new Intl.DateTimeFormat(p.locale, { weekday: 'long', month: 'short', day: 'numeric', timeZone: 'UTC', year: y === +today.slice(0, 4) ? undefined : 'numeric' }).format(Date.UTC(y, m - 1, d));
	}
	const carQ = $derived(page.url.searchParams.get('car') ? `?car=${page.url.searchParams.get('car')}` : '');
	const mins = [0, 1, 5, 10, 25, 50];
</script>

<PageHeader title="Drives" subtitle="{data.drives.length} drives · {distance(data.total?.km ?? 0, p)}" />

<DateFilter from={data.filters.from} to={data.filters.to}>
	{#snippet extra()}
		<label>
			<span>At least</span>
			<select name="min" value={String(data.filters.min)} onchange={(e) => e.currentTarget.form?.requestSubmit()}>
				{#each mins as m (m)}<option value={String(m)}>{m === 0 ? 'any' : `${m} ${p.length}`}</option>{/each}
			</select>
		</label>
	{/snippet}
</DateFilter>

{#each groups as g (g.day)}
	<h3 class="group-title day">
		<span>{dayLabel(g.day)}</span>
		<span class="num">{distance(g.km, p, 1)} · {energy(g.kwh, p)}</span>
	</h3>
	<ul class="group">
		{#each g.drives as d (d.id)}
			<li class="drive">
				<a href={resolve('/drives/[id]', { id: String(d.id) }) + carQ}>
					<span class="time num">{dateTime(d.start, p, { timeStyle: 'short' })}</span>
					<span class="main">
						<span class="route">{d.from ?? 'Unknown'} <span class="arrow">→</span> {d.to ?? 'Unknown'}</span>
						<span class="meta num">{distance(d.km, p, 1)} · {duration(d.minutes)} · {energy(d.kwh, p)} · {efficiency(d.kwh, d.km, p)}</span>
					</span>
					<ChevronRight size={18} class="chev" />
				</a>
			</li>
		{/each}
	</ul>
{:else}
	<section class="card empty">No drives in this range.</section>
{/each}

<style>
	.day {
		display: flex;
		justify-content: space-between;
		gap: 12px;
	}

	.day span:last-child {
		text-transform: none;
	}

	.drive {
		padding: 0 !important;
	}

	.drive a {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		padding: 12px 12px 12px 16px;
		color: var(--label);
		transition: background 120ms;
	}

	.drive a:active {
		background: var(--fill);
	}

	@media (hover: hover) {
		.drive a:hover {
			background: var(--fill);
		}
	}

	.time {
		width: 64px;
		flex: none;
		font-size: 15px;
		color: var(--label-2);
	}

	.main {
		display: flex;
		flex-direction: column;
		min-width: 0;
		flex: 1;
		gap: 2px;
	}

	.route {
		font-weight: 500;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.arrow {
		color: var(--label-3);
	}

	.meta {
		font-size: 13px;
		color: var(--label-2);
	}

	.drive :global(.chev) {
		color: var(--label-3);
		flex: none;
	}

	.empty {
		margin-top: 16px;
		text-align: center;
		color: var(--label-2);
	}
</style>
