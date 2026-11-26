import { db } from '../db.js';
import { place, utc } from './common.js';

export type ChargeKind = 'home' | 'supercharger' | 'other';

/**
 * Per-session facts from its samples: DC or AC, and who ran the fast charger.
 * Reads charges through charges_charging_process_id_index, one session at a time.
 */
function sessionFacts() {
	const sql = db();
	return sql`LEFT JOIN LATERAL (
		SELECT bool_or(fast_charger_present) AS fast, max(fast_charger_brand) AS brand, max(fast_charger_type) AS ftype,
			max(charger_power) AS max_power
		FROM charges WHERE charging_process_id = cp.id
	) f ON true`;
}

/** Home = a geofence whose name contains "home"; Supercharger = Tesla DC. */
function kind() {
	const sql = db();
	return sql`CASE
		WHEN coalesce(f.fast, false) AND (f.brand = 'Tesla' OR f.ftype ILIKE '%supercharger%' OR g.name ILIKE '%supercharger%') THEN 'supercharger'
		WHEN g.name ILIKE '%home%' AND NOT coalesce(f.fast, false) THEN 'home'
		ELSE 'other' END`;
}

export interface SessionRow {
	id: number;
	start: Date;
	end: Date | null;
	place: string | null;
	kind: ChargeKind;
	fast: boolean;
	kwh: number | null;
	cost: number | null;
	minutes: number | null;
	startLevel: number | null;
	endLevel: number | null;
	maxPower: number | null;
}

// Tables: charging_processes (charging_processes_car_id_index), geofences, addresses, charges (per session).
export async function listSessions(carId: number, from: Date, to: Date): Promise<SessionRow[]> {
	const sql = db();
	return sql<SessionRow[]>`
		SELECT cp.id, cp.start_date AS start, cp.end_date AS end, ${place('g', 'a')} AS place, ${kind()} AS kind,
			coalesce(f.fast, false) AS fast, cp.charge_energy_added::float8 AS kwh, cp.cost::float8 AS cost,
			cp.duration_min AS minutes, cp.start_battery_level AS "startLevel", cp.end_battery_level AS "endLevel",
			f.max_power AS "maxPower"
		FROM charging_processes cp
		LEFT JOIN geofences g ON g.id = cp.geofence_id
		LEFT JOIN addresses a ON a.id = cp.address_id
		${sessionFacts()}
		WHERE cp.car_id = ${carId} AND cp.start_date >= ${utc(from)} AND cp.start_date < ${utc(to)}
		ORDER BY cp.start_date DESC
		LIMIT 1000`;
}

export interface MonthTotal {
	month: string;
	kind: ChargeKind;
	sessions: number;
	kwh: number;
	cost: number | null;
}

/** kWh and cost per local month and kind. */
export async function monthlyTotals(carId: number, from: Date, to: Date, tz: string): Promise<MonthTotal[]> {
	const sql = db();
	return sql<MonthTotal[]>`
		SELECT to_char((cp.start_date AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM') AS month, ${kind()} AS kind,
			count(*)::int AS sessions, coalesce(sum(cp.charge_energy_added), 0)::float8 AS kwh, sum(cp.cost)::float8 AS cost
		FROM charging_processes cp
		LEFT JOIN geofences g ON g.id = cp.geofence_id
		${sessionFacts()}
		WHERE cp.car_id = ${carId} AND cp.start_date >= ${utc(from)} AND cp.start_date < ${utc(to)}
		GROUP BY 1, 2
		ORDER BY 1 DESC, 2`;
}

export interface CurvePoint {
	t: number;
	level: number | null;
	power: number;
	kwh: number;
}

export async function getSession(carId: number, id: number) {
	const sql = db();
	const [session] = await sql<(SessionRow & { lat: number | null; lon: number | null; usedKwh: number | null; outsideTemp: number | null })[]>`
		SELECT cp.id, cp.start_date AS start, cp.end_date AS end, ${place('g', 'a')} AS place, ${kind()} AS kind,
			coalesce(f.fast, false) AS fast, cp.charge_energy_added::float8 AS kwh, cp.charge_energy_used::float8 AS "usedKwh",
			cp.cost::float8 AS cost, cp.duration_min AS minutes, cp.start_battery_level AS "startLevel",
			cp.end_battery_level AS "endLevel", f.max_power AS "maxPower", cp.outside_temp_avg::float8 AS "outsideTemp",
			p.latitude::float8 AS lat, p.longitude::float8 AS lon
		FROM charging_processes cp
		LEFT JOIN geofences g ON g.id = cp.geofence_id
		LEFT JOIN addresses a ON a.id = cp.address_id
		LEFT JOIN positions p ON p.id = cp.position_id
		${sessionFacts()}
		WHERE cp.id = ${id} AND cp.car_id = ${carId}`;
	if (!session) return null;

	// Samples thinned to about 600 points: charges_charging_process_id_index.
	const curve = await sql<CurvePoint[]>`
		SELECT extract(epoch FROM date)::float8 AS t, battery_level AS level, charger_power AS power,
			charge_energy_added::float8 AS kwh
		FROM (
			SELECT *, row_number() OVER (ORDER BY date) AS rn, count(*) OVER () AS n
			FROM charges WHERE charging_process_id = ${id}
		) x
		WHERE rn = 1 OR rn = n OR rn % greatest(1, n / 600) = 0
		ORDER BY date`;
	return { session, curve };
}
