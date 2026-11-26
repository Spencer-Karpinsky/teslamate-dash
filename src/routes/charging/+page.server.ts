import { error } from '@sveltejs/kit';
import { listSessions, monthlyTotals, type MonthTotal, type SessionRow } from '#lib/server/queries/charging.js';
import { addDays, addMonths, localDay, startOfLocalDay } from '#lib/units.js';

const ymd = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

export async function load({ parent, url }) {
	const { car, prefs, health } = await parent();
	const today = localDay(new Date(), prefs);
	const to = ymd(url.searchParams.get('to')) ?? today;
	const from = ymd(url.searchParams.get('from')) ?? addDays(to, -90);
	const filters = { from, to };
	if (!health.ok || !car) return { sessions: [] as SessionRow[], months: [] as MonthTotal[], filters };

	try {
		// Monthly totals cover the last 12 months, whatever the list shows.
		const firstMonth = addMonths(today.slice(0, 7), -11);
		const [sessions, months] = await Promise.all([
			listSessions(car.id, startOfLocalDay(from, prefs.tz), startOfLocalDay(addDays(to, 1), prefs.tz)),
			monthlyTotals(car.id, startOfLocalDay(`${firstMonth}-01`, prefs.tz), startOfLocalDay(addDays(today, 1), prefs.tz), prefs.tz)
		]);
		return { sessions, months, filters };
	} catch (e) {
		console.error('[teslamate-dash] Charging query failed:', e);
		error(500, 'Could not load charging sessions');
	}
}
