import { db } from '../db.js';
import { driveEnergy, place, rangeCol, utc } from './common.js';
import { localDay, startOfLocalDay, type Prefs } from '#lib/units.js';

export type CarState = 'driving' | 'charging' | 'online' | 'asleep' | 'offline' | 'unknown';

export interface NowData {
	state: CarState;
	since: Date | null;
	lastSeen: Date | null;
	battery: number | null;
	rangeKm: number | null;
	odometerKm: number | null;
	outsideTemp: number | null;
	insideTemp: number | null;
	lat: number | null;
	lon: number | null;
	place: string | null;
	version: string | null;
	charging: null | {
		powerKw: number | null;
		addedKwh: number | null;
		startLevel: number | null;
		level: number | null;
		start: Date;
		fast: boolean;
	};
	today: { km: number; kwh: number; drives: number };
}

export async function now(carId: number, p: Prefs): Promise<NowData> {
	const sql = db();
	const midnight = utc(startOfLocalDay(localDay(new Date(), p), p.tz));

	const [[pos], [st], [openDrive], [openCharge], [upd], [lastDrive], [today], geofences] = await Promise.all([
		// Newest position: partial index (car_id, date) WHERE ideal_battery_range_km IS NOT NULL.
		sql<{ date: Date; battery_level: number | null; range: number | null; odometer: number | null; outside_temp: number | null; inside_temp: number | null; latitude: number; longitude: number }[]>`
			SELECT date, battery_level, ${rangeCol('p', 'battery', p.range)}::float8 AS range, odometer::float8,
				outside_temp::float8, inside_temp::float8, latitude::float8, longitude::float8
			FROM positions p
			WHERE car_id = ${carId} AND ideal_battery_range_km IS NOT NULL
			ORDER BY date DESC LIMIT 1`,
		// Current state: unique partial index (car_id, end_date IS NULL).
		sql<{ state: string; start_date: Date }[]>`
			SELECT state::text, start_date FROM states WHERE car_id = ${carId} AND end_date IS NULL LIMIT 1`,
		// Drive in progress: trips_car_id_index.
		sql<{ start_date: Date }[]>`
			SELECT start_date FROM drives WHERE car_id = ${carId} AND end_date IS NULL ORDER BY start_date DESC LIMIT 1`,
		// Charge in progress: charging_processes_car_id_index, then its newest sample via charges_charging_process_id_index.
		sql<{ id: number; start_date: Date; start_battery_level: number | null; place: string | null; power: number | null; added: number | null; level: number | null; fast: boolean | null }[]>`
			SELECT cp.id, cp.start_date, cp.start_battery_level, ${place('g', 'a')} AS place,
				ch.charger_power AS power, ch.charge_energy_added::float8 AS added, ch.battery_level AS level, ch.fast_charger_present AS fast
			FROM charging_processes cp
			LEFT JOIN geofences g ON g.id = cp.geofence_id
			LEFT JOIN addresses a ON a.id = cp.address_id
			LEFT JOIN LATERAL (
				SELECT charger_power, charge_energy_added, battery_level, fast_charger_present FROM charges
				WHERE charging_process_id = cp.id ORDER BY date DESC LIMIT 1
			) ch ON true
			WHERE cp.car_id = ${carId} AND cp.end_date IS NULL
			ORDER BY cp.start_date DESC LIMIT 1`,
		// Software version: updates_car_id_index.
		sql<{ version: string }[]>`
			SELECT split_part(version, ' ', 1) AS version FROM updates WHERE car_id = ${carId} ORDER BY start_date DESC LIMIT 1`,
		// Where it was parked: the last finished drive's end.
		sql<{ place: string | null }[]>`
			SELECT ${place('g', 'a')} AS place FROM drives d
			LEFT JOIN geofences g ON g.id = d.end_geofence_id
			LEFT JOIN addresses a ON a.id = d.end_address_id
			WHERE d.car_id = ${carId} AND d.end_date IS NOT NULL
			ORDER BY d.end_date DESC LIMIT 1`,
		// Today so far, local midnight onward.
		sql<{ km: number; kwh: number; n: number }[]>`
			SELECT coalesce(sum(d.distance), 0)::float8 AS km, coalesce(sum(${driveEnergy(p.range)}), 0)::float8 AS kwh, count(*)::int AS n
			FROM drives d JOIN cars c ON c.id = d.car_id
			WHERE d.car_id = ${carId} AND d.start_date >= ${midnight}`,
		sql<{ name: string; latitude: number; longitude: number; radius: number }[]>`
			SELECT name, latitude::float8, longitude::float8, radius FROM geofences`
	]);

	let state: CarState = 'unknown';
	let since: Date | null = st?.start_date ?? null;
	if (openDrive) {
		state = 'driving';
		since = openDrive.start_date;
	} else if (openCharge) {
		state = 'charging';
		since = openCharge.start_date;
	} else if (st) {
		state = st.state as CarState;
	}

	// Place: the charger's, else a geofence the car is inside, else where the last drive ended.
	let where: string | null = openCharge?.place ?? null;
	if (!where && pos && !openDrive) {
		const inside = geofences.find((g) => distanceM(pos.latitude, pos.longitude, g.latitude, g.longitude) <= g.radius);
		where = inside?.name ?? lastDrive?.place ?? null;
	}

	return {
		state,
		since,
		lastSeen: pos?.date ?? null,
		battery: openCharge?.level ?? pos?.battery_level ?? null,
		rangeKm: pos?.range ?? null,
		odometerKm: pos?.odometer ?? null,
		outsideTemp: pos?.outside_temp ?? null,
		insideTemp: pos?.inside_temp ?? null,
		lat: pos?.latitude ?? null,
		lon: pos?.longitude ?? null,
		place: where,
		version: upd?.version ?? null,
		charging: openCharge
			? {
					powerKw: openCharge.power,
					addedKwh: openCharge.added,
					startLevel: openCharge.start_battery_level,
					level: openCharge.level,
					start: openCharge.start_date,
					fast: !!openCharge.fast
				}
			: null,
		today: { km: today?.km ?? 0, kwh: today?.kwh ?? 0, drives: today?.n ?? 0 }
	};
}

function distanceM(lat1: number, lon1: number, lat2: number, lon2: number) {
	const R = 6_371_000, r = Math.PI / 180;
	const h = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
	return 2 * R * Math.asin(Math.sqrt(h));
}
