import { error } from '@sveltejs/kit';
import { highlights, series, totals } from '#lib/server/queries/recap.js';
import { addMonths, localDay, periodBounds } from '#lib/units.js';

export async function load({ parent, url }) {
	const { car, prefs, health } = await parent();
	const today = localDay(new Date(), prefs);
	const view = url.searchParams.get('view') === 'year' ? 'year' : 'month';
	const asked = url.searchParams.get('period') ?? '';
	const period =
		view === 'year'
			? /^\d{4}$/.test(asked) ? asked : today.slice(0, 4)
			: /^\d{4}-\d{2}$/.test(asked) ? asked : today.slice(0, 7);
	const previous = view === 'year' ? String(+period - 1) : addMonths(period, -1);
	const next = view === 'year' ? String(+period + 1) : addMonths(period, 1);
	const hasNext = view === 'year' ? +next <= +today.slice(0, 4) : next <= today.slice(0, 7);
	const nav = { view, period, previous, next: hasNext ? next : null };
	if (!health.ok || !car) return { nav, current: null, prior: null, hl: null, bars: [] };

	try {
		const cur = periodBounds(period, prefs.tz);
		const prev = periodBounds(previous, prefs.tz);
		const [current, prior, hl, bars] = await Promise.all([
			totals(car.id, prefs, cur.from, cur.to),
			totals(car.id, prefs, prev.from, prev.to),
			highlights(car.id, prefs, cur.from, cur.to),
			series(car.id, prefs.tz, cur.from, cur.to, view === 'year' ? 'month' : 'day')
		]);
		return { nav, current, prior, hl, bars };
	} catch (e) {
		console.error('[teslamate-dash] Recap query failed:', e);
		error(500, 'Could not load the recap');
	}
}
