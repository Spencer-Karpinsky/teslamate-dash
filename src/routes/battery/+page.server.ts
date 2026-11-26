import { error } from '@sveltejs/kit';
import { batteryHealth } from '#lib/server/queries/battery.js';

export async function load({ parent }) {
	const { car, prefs, health } = await parent();
	if (!health.ok || !car) return { battery: null };
	try {
		return { battery: await batteryHealth(car.id, prefs.range, prefs.tz) };
	} catch (e) {
		console.error('[teslamate-dash] Battery query failed:', e);
		error(500, 'Could not load battery health');
	}
}
