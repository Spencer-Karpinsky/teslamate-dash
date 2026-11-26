<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { age, dateTime } from '#lib/units.js';
	import Database from '@lucide/svelte/icons/database';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import Clock from '@lucide/svelte/icons/clock';
	import Ruler from '@lucide/svelte/icons/ruler';
	import Thermometer from '@lucide/svelte/icons/thermometer';
	import Gauge from '@lucide/svelte/icons/gauge';
	import Info from '@lucide/svelte/icons/info';

	let { data } = $props();
	const p = $derived(data.prefs);
	const ok = $derived(data.check.ok);
	const newest = $derived(data.db?.car?.newestPosition ?? null);
</script>

<PageHeader title="Status" subtitle="Is everything connected and set up?" />

<section class="hero card" class:bad={!ok}>
	<div class="hero-icon">
		{#if ok}<CircleCheck size={34} strokeWidth={2} />{:else}<TriangleAlert size={34} strokeWidth={2} />{/if}
	</div>
	<div>
		<h2>{ok ? 'All good' : `${data.check.problem} problem`}</h2>
		<p>{ok ? 'Connected to TeslaMate’s database with a read-only login.' : data.check.detail}</p>
	</div>
</section>

<h3 class="group-title">Database</h3>
<ul class="group">
	<li>
		<span class="icon-tile" style:background="var(--blue)"><Database size={17} /></span>
		<span class="label">Connection</span>
		<span class="value">{ok ? 'Connected' : data.check.problem === 'Database schema' ? 'Connected, schema mismatch' : 'Not connected'}</span>
	</li>
	{#if data.settings}
		<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Server</span><span class="value">{data.settings.host}</span></li>
		<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Database · login</span><span class="value">{data.settings.database} · {data.settings.user}</span></li>
	{/if}
	{#if data.db}
		<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Postgres</span><span class="value">{data.db.postgres}</span></li>
	{/if}
	<li>
		<span class="icon-tile" style:background={data.check.tokensReadable ? 'var(--red)' : 'var(--green)'}><ShieldCheck size={17} /></span>
		<span class="label">Tesla tokens</span>
		<span class="value">{data.check.tokensReadable ? 'Readable: restrict this login' : 'Out of reach'}</span>
	</li>
</ul>
{#if data.check.tokensReadable}
	<p class="group-foot">This login can read TeslaMate’s stored Tesla tokens. Use the read-only role from the README instead.</p>
{/if}

{#if data.db}
	<h3 class="group-title">TeslaMate settings</h3>
	<ul class="group">
		<li><span class="icon-tile" style:background="var(--orange)"><Ruler size={17} /></span><span class="label">Distance</span><span class="value">{p.length === 'mi' ? 'Miles' : 'Kilometres'}{data.settings?.units !== 'auto' ? ' (override)' : ''}</span></li>
		<li><span class="icon-tile" style:background="var(--red)"><Thermometer size={17} /></span><span class="label">Temperature</span><span class="value">°{p.temp}{data.settings?.units !== 'auto' ? ' (override)' : ''}</span></li>
		<li><span class="icon-tile" style:background="var(--green)"><Gauge size={17} /></span><span class="label">Range type</span><span class="value">{p.range === 'rated' ? 'Rated' : 'Ideal'}</span></li>
	</ul>
	<p class="group-foot">Detected from TeslaMate. Set <code>UNITS</code> to override distance and temperature.</p>

	<h3 class="group-title">Data</h3>
	<ul class="group">
		<li>
			<span class="icon-tile" style:background="var(--blue)"><Clock size={17} /></span>
			<span class="label">Newest data point</span>
			<span class="value">{newest ? `${age(newest)} · ${dateTime(newest, p)}` : 'None yet'}</span>
		</li>
		{#if data.db.car?.version}
			<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Car software</span><span class="value">{data.db.car.version}</span></li>
		{/if}
	</ul>
{/if}

<h3 class="group-title">This app</h3>
<ul class="group">
	<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Version</span><span class="value">{data.appVersion}</span></li>
	{#if data.settings}
		<li><span class="icon-tile" style:background="var(--grey)"><Clock size={17} /></span><span class="label">Time zone</span><span class="value">{data.settings.tz}</span></li>
		<li><span class="icon-tile" style:background="var(--grey)"><Info size={17} /></span><span class="label">Currency · format</span><span class="value">{data.settings.currency} · {data.settings.locale}</span></li>
	{/if}
	<li><span class="icon-tile" style:background="var(--grey)"><Clock size={17} /></span><span class="label">Last checked</span><span class="value">{dateTime(data.check.checkedAt, p, { timeStyle: 'medium' })}</span></li>
</ul>

<style>
	.hero {
		display: flex;
		gap: 16px;
		align-items: center;
		margin-top: 16px;
	}

	.hero-icon {
		color: var(--green);
		flex: none;
	}

	.hero.bad .hero-icon {
		color: var(--orange);
	}

	.hero h2 {
		font-size: 22px;
		font-weight: 600;
	}

	.hero p {
		margin: 2px 0 0;
		color: var(--label-2);
		font-size: 15px;
	}

	code {
		font-size: 12px;
		padding: 1px 4px;
		border-radius: 4px;
		background: var(--fill);
	}
</style>
