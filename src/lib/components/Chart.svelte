<script lang="ts">
	// Thin-line uPlot chart with a soft gradient fill; colours come from the design tokens.
	import 'uplot/dist/uPlot.min.css';
	import type uPlotT from 'uplot';

	type Series = { label: string; color?: string; unit?: string; bars?: boolean; fill?: boolean };
	let {
		x,
		ys,
		series,
		height = 180,
		xKind = 'time',
		xLabel = '',
		tz = 'UTC',
		yMin,
		xNames,
		tipX
	}: {
		x: number[];
		ys: (number | null)[][];
		series: Series[];
		height?: number;
		xKind?: 'time' | 'number' | 'category';
		xLabel?: string;
		tz?: string;
		yMin?: number;
		/** Labels for whole-number x values, e.g. month names for 1–12. */
		xNames?: Record<number, string>;
		/** How the tooltip names an x value; defaults to the time, or the number with xLabel. */
		tipX?: (x: number) => string;
	} = $props();

	let el: HTMLDivElement;

	// Tooltip for the point under the cursor or finger.
	type Tip = { left: number; top: number; flip: boolean; title: string; rows: { label: string; color: string; value: string }[] };
	let tip = $state<Tip | null>(null);

	$effect(() => {
		const data = [x, ...ys] as [number[], ...(number | null)[][]];
		const s = series;
		let plot: uPlotT | undefined;
		let ro: ResizeObserver | undefined;
		let cancelled = false;

		import('uplot').then(({ default: uPlot }) => {
			if (cancelled) return;
			const css = getComputedStyle(el);
			const v = (name: string, fb: string) => css.getPropertyValue(name).trim() || fb;
			const label2 = v('--label-2', '#888');
			const grid = v('--separator', 'rgba(128,128,128,.2)');
			const accent = v('--accent', '#007aff');
			const font = `11px ${v('--font', 'system-ui')}`;

			const fmtTime = new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit' });
			const xValues =
				xKind === 'time'
					? (_u: unknown, vals: number[]) => vals.map((t) => fmtTime.format(new Date(t * 1000)))
					: (_u: unknown, vals: number[]) =>
							vals.map((n) => (xNames ? (Number.isInteger(n) ? (xNames[n] ?? '') : '') : `${Math.round(n)}${xLabel}`));

			const fmtTip = new Intl.DateTimeFormat(undefined, { timeZone: tz, hour: 'numeric', minute: '2-digit', second: '2-digit' });
			const tipTitle = (xv: number) =>
				tipX ? tipX(xv) : xKind === 'time' ? fmtTip.format(new Date(xv * 1000)) : `${Math.round(xv * 10) / 10}${xLabel}`;
			const fmtVal = (val: number | null | undefined, unit?: string) =>
				val == null ? '–' : `${new Intl.NumberFormat(undefined, { maximumFractionDigits: Math.abs(val) < 10 ? 1 : 0 }).format(val)}${unit ? ` ${unit}` : ''}`;

			const gradient = (color: string) => (u: uPlotT) => {
				const g = u.ctx.createLinearGradient(0, u.bbox.top, 0, u.bbox.top + u.bbox.height);
				g.addColorStop(0, color + '55');
				g.addColorStop(1, color + '00');
				return g;
			};

			const opts: uPlotT.Options = {
				width: el.clientWidth,
				height,
				padding: [8, 18, 0, 0],
				legend: { show: false },
				cursor: { drag: { x: false, y: false }, points: { size: 8, width: 2 } },
				hooks: {
					setCursor: [
						(u: uPlotT) => {
							const i = u.cursor.idx;
							if (i == null || u.cursor.left == null || u.cursor.left < 0) {
								tip = null;
								return;
							}
							const xv = u.data[0][i];
							const firstY = (u.data[1] as (number | null)[])[i];
							const top = firstY == null ? u.bbox.top / devicePixelRatio : u.valToPos(firstY, 'y');
							tip = {
								left: u.cursor.left + u.over.offsetLeft,
								top: Math.max(0, top + u.over.offsetTop),
								flip: u.cursor.left > u.over.clientWidth * 0.6,
								title: tipTitle(xv),
								rows: s.map((ser, k) => ({
									label: ser.label,
									color: ser.color ?? accent,
									value: fmtVal((u.data[k + 1] as (number | null)[])[i], ser.unit)
								}))
							};
						}
					]
				},
				scales: { x: xKind === 'time' ? { time: true } : { time: false, range: (_u: uPlotT, min: number, max: number) => (s.some((x) => x.bars) ? [min - 0.6, max + 0.6] : [min, max]) }, y: yMin != null ? { range: (_u: uPlotT, _min: number, max: number) => [yMin, max * 1.08 || 1] } : {} },
				axes: [
					{ stroke: label2, font, grid: { show: false }, ticks: { show: false }, values: xValues as never, gap: 6 },
					{ stroke: label2, font, grid: { stroke: grid, width: 0.5 }, ticks: { show: false }, size: 44, gap: 6 }
				],
				series: [
					{},
					...s.map((ser) => {
						const color = ser.color ?? accent;
						return {
							label: ser.label,
							stroke: color,
							width: ser.bars ? 0 : 2,
							fill: ser.bars ? color : ser.fill === false ? undefined : gradient(color),
							points: { show: false },
							spanGaps: true,
							value: (_u: unknown, val: number | null) => (val == null ? '–' : `${Math.round(val * 10) / 10}${ser.unit ? ` ${ser.unit}` : ''}`),
							...(ser.bars ? { paths: uPlot.paths.bars!({ size: [0.6, 28], radius: 0.25 }) } : {})
						};
					})
				]
			};
			plot = new uPlot(opts, data as never, el);
			ro = new ResizeObserver(() => plot?.setSize({ width: el.clientWidth, height }));
			ro.observe(el);
		});

		return () => {
			cancelled = true;
			ro?.disconnect();
			plot?.destroy();
		};
	});
</script>

<div class="chart-wrap">
	<div class="chart" bind:this={el}></div>
	{#if tip}
		<div class="tip" class:flip={tip.flip} style:left="{tip.left}px" style:top="{tip.top}px" role="status">
			<div class="tip-title">{tip.title}</div>
			{#each tip.rows as r (r.label)}
				<div class="tip-row"><i style:background={r.color}></i><span>{r.label}</span><b class="num">{r.value}</b></div>
			{/each}
		</div>
	{/if}
</div>

<style>
	.chart-wrap {
		position: relative;
	}

	.tip {
		position: absolute;
		z-index: 5;
		transform: translate(12px, -50%);
		pointer-events: none;
		min-width: 110px;
		padding: 7px 10px;
		border-radius: 10px;
		background: var(--bar);
		backdrop-filter: saturate(180%) blur(20px);
		-webkit-backdrop-filter: saturate(180%) blur(20px);
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.14), 0 0 0 0.5px var(--separator);
		font-size: 12px;
		white-space: nowrap;
	}

	.tip.flip {
		transform: translate(calc(-100% - 12px), -50%);
	}

	.tip-title {
		color: var(--label-2);
		margin-bottom: 2px;
	}

	.tip-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.tip-row i {
		width: 7px;
		height: 7px;
		border-radius: 50%;
	}

	.tip-row b {
		margin-left: auto;
		padding-left: 10px;
		font-size: 14px;
		font-weight: 600;
		color: var(--label);
	}

	.chart {
		width: 100%;
	}

	.chart :global(.u-legend) {
		font-size: 12px;
		color: var(--label-2);
	}

	.chart :global(.u-legend .u-marker) {
		border-radius: 50%;
	}
</style>
