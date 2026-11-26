import { error } from '@sveltejs/kit';
import { now } from '#lib/server/queries/now.js';
import { batteryHealth } from '#lib/server/queries/battery.js';

export async function load({ parent, depends }) {
	depends('app:now');
	const { car, prefs, health } = await parent();
	if (!health.ok || !car) return { now: null, battery: null };
	try {
		const [n, battery] = await Promise.all([now(car.id, prefs), batteryHealth(car.id, prefs.range, prefs.tz)]);
		return { now: n, battery: battery.healthPct == null ? null : { pct: battery.healthPct, kwh: battery.current?.kwh ?? null } };
	} catch (e) {
		console.error('[teslamate-dash] Now query failed:', e);
		error(500, 'Could not load the car’s current state');
	}
}
