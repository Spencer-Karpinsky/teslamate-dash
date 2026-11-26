// Pieces shared by the screen queries. Every query is a parameterised tagged template;
// identifiers come only from the fixed choices below, never from user input.
import { db } from '../db.js';
import type { RangeType } from '#lib/units.js';

/** A Date as TeslaMate's UTC `timestamp without time zone` text, for comparisons. */
export const utc = (d: Date) => d.toISOString().replace('T', ' ').replace('Z', '');

/** Place label the way TeslaMate's dashboards build it: geofence name, else address. */
export function place(geofence: string, address: string) {
	const sql = db();
	return sql`COALESCE(
		${sql(geofence + '.name')},
		NULLIF(CONCAT_WS(', ',
			COALESCE(${sql(address + '.name')}, NULLIF(CONCAT_WS(' ', ${sql(address + '.road')}, ${sql(address + '.house_number')}), '')),
			${sql(address + '.city')}), ''))`;
}

/** Range column for the user's preferred range type, e.g. d.start_rated_range_km. */
export function rangeCol(alias: string, which: 'start' | 'end' | 'battery', range: RangeType) {
	const sql = db();
	const name = which === 'battery' ? `${range}_battery_range_km` : `${which}_${range}_range_km`;
	return sql(`${alias}.${name}`);
}

/**
 * A drive's energy in kWh, estimated as TeslaMate's Grafana does it:
 * range lost × the car's efficiency (kWh per km of range). Needs `drives d` and `cars c`.
 */
export function driveEnergy(range: RangeType) {
	const sql = db();
	return sql`((${rangeCol('d', 'start', range)} - ${rangeCol('d', 'end', range)}) * c.efficiency)::float8`;
}

/** Average price per kWh added over the last 12 months of costed sessions, for drive cost estimates. */
export async function pricePerKwh(carId: number): Promise<number | null> {
	const sql = db();
	// Tables: charging_processes via charging_processes_car_id_index.
	const [row] = await sql<{ p: number | null }[]>`
		SELECT (sum(cost) / NULLIF(sum(charge_energy_added) FILTER (WHERE cost IS NOT NULL), 0))::float8 AS p
		FROM charging_processes
		WHERE car_id = ${carId} AND cost IS NOT NULL AND charge_energy_added > 0
			AND start_date > now() AT TIME ZONE 'UTC' - interval '12 months'`;
	return row?.p ?? null;
}
