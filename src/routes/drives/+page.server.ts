import { error } from '@sveltejs/kit';
import { listDrives } from '#lib/server/queries/drives.js';
import { addDays, localDay, startOfLocalDay } from '#lib/units.js';

const ymd = (s: string | null) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);

export async function load({ parent, url }) {
	const { car, prefs, health } = await parent();
	const today = localDay(new Date(), prefs);
	const to = ymd(url.searchParams.get('to')) ?? today;
	const from = ymd(url.searchParams.get('from')) ?? addDays(to, -30);
	const minDistance = Math.max(0, Number(url.searchParams.get('min')) || 0); // in the user's unit
	const filters = { from, to, min: minDistance };
	if (!health.ok || !car) return { drives: [] as Awaited<ReturnType<typeof listDrives>>, filters, total: { km: 0 } };

	const minKm = prefs.length === 'mi' ? minDistance * 1.609344 : minDistance;
	try {
		const drives = await listDrives(car.id, prefs, {
			from: startOfLocalDay(from, prefs.tz),
			to: startOfLocalDay(addDays(to, 1), prefs.tz),
			minKm
		});
		return { drives, filters, total: { km: drives.reduce((s, d) => s + (d.km ?? 0), 0) } };
	} catch (e) {
		console.error('[teslamate-dash] Drives query failed:', e);
		error(500, 'Could not load drives');
	}
}
