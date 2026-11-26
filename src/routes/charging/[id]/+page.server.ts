import { error } from '@sveltejs/kit';
import { getSession } from '#lib/server/queries/charging.js';

export async function load({ parent, params }) {
	const { car, health } = await parent();
	if (!health.ok || !car) error(503, 'Database unavailable');
	const id = Number(params.id);
	if (!Number.isInteger(id)) error(404, 'Not found');
	const result = await getSession(car.id, id);
	if (!result) error(404, 'Not found');
	return result;
}
