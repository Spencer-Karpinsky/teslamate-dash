import { db } from '../db.js';
import { driveEnergy, place, utc } from './common.js';
import type { Prefs } from '#lib/units.js';

export interface Totals {
	km: number;
	drives: number;
	kwh: number;
	minutes: number;
	chargeCost: number | null;
	chargeKwh: number;
	sessions: number;
}

// Tables: drives (trips_car_id_index) and charging_processes (charging_processes_car_id_index).
export async function totals(carId: number, p: Prefs, from: Date, to: Date): Promise<Totals> {
	const sql = db();
	const [[d], [c]] = await Promise.all([
		sql<{ km: number; drives: number; kwh: number; minutes: number }[]>`
			SELECT coalesce(sum(d.distance), 0)::float8 AS km, count(*)::int AS drives,
				coalesce(sum(${driveEnergy(p.range)}), 0)::float8 AS kwh, coalesce(sum(d.duration_min), 0)::int AS minutes
			FROM drives d JOIN cars c ON c.id = d.car_id
			WHERE d.car_id = ${carId} AND d.start_date >= ${utc(from)} AND d.start_date < ${utc(to)}`,
		sql<{ cost: number | null; kwh: number; sessions: number }[]>`
			SELECT sum(cost)::float8 AS cost, coalesce(sum(charge_energy_added), 0)::float8 AS kwh, count(*)::int AS sessions
			FROM charging_processes
			WHERE car_id = ${carId} AND start_date >= ${utc(from)} AND start_date < ${utc(to)}`
	]);
	return { km: d.km, drives: d.drives, kwh: d.kwh, minutes: d.minutes, chargeCost: c.cost, chargeKwh: c.kwh, sessions: c.sessions };
}

export interface Highlights {
	longest: { id: number; km: number; start: Date; from: string | null; to: string | null } | null;
	efficient: { id: number; km: number; kwh: number; start: Date; from: string | null; to: string | null } | null;
	places: { name: string; visits: number }[];
	chargeSpot: { name: string; sessions: number; kwh: number } | null;
}

export async function highlights(carId: number, p: Prefs, from: Date, to: Date): Promise<Highlights> {
	const sql = db();
	const range = sql`d.car_id = ${carId} AND d.start_date >= ${utc(from)} AND d.start_date < ${utc(to)}`;
	const ends = sql`
		LEFT JOIN geofences sg ON sg.id = d.start_geofence_id LEFT JOIN addresses sa ON sa.id = d.start_address_id
		LEFT JOIN geofences eg ON eg.id = d.end_geofence_id LEFT JOIN addresses ea ON ea.id = d.end_address_id`;
	const [[longest], [efficient], places, [spot]] = await Promise.all([
		sql<NonNullable<Highlights['longest']>[]>`
			SELECT d.id, d.distance::float8 AS km, d.start_date AS start, ${place('sg', 'sa')} AS from, ${place('eg', 'ea')} AS to
			FROM drives d ${ends}
			WHERE ${range} AND d.distance IS NOT NULL
			ORDER BY d.distance DESC LIMIT 1`,
		// Most efficient among drives long enough to mean something (5 km+).
		sql<NonNullable<Highlights['efficient']>[]>`
			SELECT d.id, d.distance::float8 AS km, ${driveEnergy(p.range)} AS kwh, d.start_date AS start,
				${place('sg', 'sa')} AS from, ${place('eg', 'ea')} AS to
			FROM drives d JOIN cars c ON c.id = d.car_id ${ends}
			WHERE ${range} AND d.distance >= 5 AND ${driveEnergy(p.range)} > 0
			ORDER BY ${driveEnergy(p.range)} / d.distance ASC LIMIT 1`,
		sql<Highlights['places']>`
			SELECT ${place('eg', 'ea')} AS name, count(*)::int AS visits
			FROM drives d ${ends}
			WHERE ${range}
			GROUP BY 1 HAVING ${place('eg', 'ea')} IS NOT NULL
			ORDER BY 2 DESC, 1 LIMIT 3`,
		sql<NonNullable<Highlights['chargeSpot']>[]>`
			SELECT ${place('g', 'a')} AS name, count(*)::int AS sessions, coalesce(sum(cp.charge_energy_added), 0)::float8 AS kwh
			FROM charging_processes cp
			LEFT JOIN geofences g ON g.id = cp.geofence_id LEFT JOIN addresses a ON a.id = cp.address_id
			WHERE cp.car_id = ${carId} AND cp.start_date >= ${utc(from)} AND cp.start_date < ${utc(to)}
			GROUP BY 1 HAVING ${place('g', 'a')} IS NOT NULL
			ORDER BY 2 DESC, 3 DESC LIMIT 1`
	]);
	return { longest: longest ?? null, efficient: efficient ?? null, places, chargeSpot: spot ?? null };
}

/** Distance per local day (month view) or month (year view), for the bar chart. */
export async function series(carId: number, tz: string, from: Date, to: Date, by: 'day' | 'month') {
	const sql = db();
	const fmt = by === 'day' ? 'YYYY-MM-DD' : 'YYYY-MM';
	return sql<{ bucket: string; km: number }[]>`
		SELECT to_char((d.start_date AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, ${fmt}) AS bucket, sum(d.distance)::float8 AS km
		FROM drives d
		WHERE d.car_id = ${carId} AND d.start_date >= ${utc(from)} AND d.start_date < ${utc(to)}
		GROUP BY 1 ORDER BY 1`;
}
