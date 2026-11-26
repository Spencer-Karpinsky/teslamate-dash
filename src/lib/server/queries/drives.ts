import { db } from '../db.js';
import { driveEnergy, place, rangeCol, utc } from './common.js';
import type { Prefs } from '#lib/units.js';

export interface DriveRow {
	id: number;
	start: Date;
	end: Date | null;
	from: string | null;
	to: string | null;
	km: number | null;
	minutes: number | null;
	kwh: number | null;
	speedMax: number | null;
	outsideTemp: number | null;
}

// Tables: drives (trips_car_id_index), cars, geofences, addresses (primary keys).
export async function listDrives(carId: number, p: Prefs, opts: { from: Date; to: Date; minKm: number }): Promise<DriveRow[]> {
	const sql = db();
	return sql<DriveRow[]>`
		SELECT d.id, d.start_date AS start, d.end_date AS end,
			${place('sg', 'sa')} AS from, ${place('eg', 'ea')} AS to,
			d.distance::float8 AS km, d.duration_min AS minutes, ${driveEnergy(p.range)} AS kwh,
			d.speed_max AS "speedMax", d.outside_temp_avg::float8 AS "outsideTemp"
		FROM drives d
		JOIN cars c ON c.id = d.car_id
		LEFT JOIN geofences sg ON sg.id = d.start_geofence_id
		LEFT JOIN addresses sa ON sa.id = d.start_address_id
		LEFT JOIN geofences eg ON eg.id = d.end_geofence_id
		LEFT JOIN addresses ea ON ea.id = d.end_address_id
		WHERE d.car_id = ${carId}
			AND d.start_date >= ${utc(opts.from)} AND d.start_date < ${utc(opts.to)}
			AND coalesce(d.distance, 0) >= ${opts.minKm}
		ORDER BY d.start_date DESC
		LIMIT 1000`;
}

export interface DriveDetail extends DriveRow {
	startRange: number | null;
	endRange: number | null;
	startLevel: number | null;
	endLevel: number | null;
	insideTemp: number | null;
	ascent: number | null;
	descent: number | null;
	powerMax: number | null;
	carId: number;
}

export interface RoutePoint {
	t: number;
	lat: number;
	lon: number;
	speed: number | null;
	power: number | null;
	elevation: number | null;
	level: number | null;
}

export async function getDrive(carId: number, id: number, p: Prefs): Promise<{ drive: DriveDetail; route: RoutePoint[] } | null> {
	const sql = db();
	const [drive] = await sql<DriveDetail[]>`
		SELECT d.id, d.car_id AS "carId", d.start_date AS start, d.end_date AS end,
			${place('sg', 'sa')} AS from, ${place('eg', 'ea')} AS to,
			d.distance::float8 AS km, d.duration_min AS minutes, ${driveEnergy(p.range)} AS kwh,
			d.speed_max AS "speedMax", d.power_max AS "powerMax", d.outside_temp_avg::float8 AS "outsideTemp",
			d.inside_temp_avg::float8 AS "insideTemp", d.ascent, d.descent,
			${rangeCol('d', 'start', p.range)}::float8 AS "startRange", ${rangeCol('d', 'end', p.range)}::float8 AS "endRange",
			sp.battery_level AS "startLevel", ep.battery_level AS "endLevel"
		FROM drives d
		JOIN cars c ON c.id = d.car_id
		LEFT JOIN geofences sg ON sg.id = d.start_geofence_id
		LEFT JOIN addresses sa ON sa.id = d.start_address_id
		LEFT JOIN geofences eg ON eg.id = d.end_geofence_id
		LEFT JOIN addresses ea ON ea.id = d.end_address_id
		LEFT JOIN positions sp ON sp.id = d.start_position_id
		LEFT JOIN positions ep ON ep.id = d.end_position_id
		WHERE d.id = ${id} AND d.car_id = ${carId}`;
	if (!drive) return null;

	// Route: positions by the BRIN index (drive_id, date), thinned to about 600 points in SQL
	// so a long drive never ships tens of thousands of rows.
	const route = await sql<RoutePoint[]>`
		SELECT extract(epoch FROM date)::float8 AS t, latitude::float8 AS lat, longitude::float8 AS lon,
			speed, power, elevation, battery_level AS level
		FROM (
			SELECT *, row_number() OVER (ORDER BY date) AS rn, count(*) OVER () AS n
			FROM positions WHERE drive_id = ${id} AND car_id = ${carId}
		) x
		WHERE rn = 1 OR rn = n OR rn % greatest(1, n / 600) = 0
		ORDER BY date`;
	return { drive, route };
}
