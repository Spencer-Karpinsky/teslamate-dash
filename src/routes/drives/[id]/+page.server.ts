import { error } from '@sveltejs/kit';
import { getDrive } from '#lib/server/queries/drives.js';
import { pricePerKwh } from '#lib/server/queries/common.js';

export async function load({ parent, params }) {
	const { car, prefs, health } = await parent();
	if (!health.ok) error(503, 'Database unavailable');
	if (!car) error(404, 'Not found');
	const id = Number(params.id);
	if (!Number.isInteger(id)) error(404, 'Not found');
	const [result, price] = await Promise.all([getDrive(car.id, id, prefs), pricePerKwh(car.id)]);
	if (!result) error(404, 'Not found');
	return { ...result, price };
}
