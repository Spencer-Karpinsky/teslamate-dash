import { db } from '../db';
import type { TeslaMateSettings } from '#lib/units.js';

export interface Car {
	id: number;
	name: string;
	model: string | null;
	trim: string | null;
}

// Tables: settings (one row).
export async function teslaMateSettings(): Promise<TeslaMateSettings | undefined> {
	const [row] = await db()<TeslaMateSettings[]>`
		SELECT unit_of_length::text, unit_of_temperature::text, preferred_range::text
		FROM settings ORDER BY id LIMIT 1`;
	return row;
}

// Tables: cars (a handful of rows).
export async function cars(): Promise<Car[]> {
	return db()<Car[]>`
		SELECT id::int, coalesce(name, 'Model ' || model, 'Car ' || id) AS name, model, trim_badging AS trim
		FROM cars ORDER BY id`;
}

export interface CarStatus {
	carId: number;
	newestPosition: Date | null;
	version: string | null;
}

// Tables: positions via the partial index (car_id, date) WHERE ideal_battery_range_km IS NOT NULL,
// so this reads one index entry instead of scanning millions of rows; updates via updates_car_id_index.
export async function carStatus(carId: number): Promise<CarStatus> {
	const sql = db();
	const [[pos], [upd]] = await Promise.all([
		sql<{ date: Date }[]>`
			SELECT date FROM positions
			WHERE car_id = ${carId} AND ideal_battery_range_km IS NOT NULL
			ORDER BY date DESC LIMIT 1`,
		sql<{ version: string }[]>`
			SELECT split_part(version, ' ', 1) AS version FROM updates
			WHERE car_id = ${carId} ORDER BY start_date DESC LIMIT 1`
	]);
	return { carId, newestPosition: pos?.date ?? null, version: upd?.version ?? null };
}

export async function serverVersion(): Promise<string> {
	const [{ v }] = await db()<{ v: string }[]>`SELECT current_setting('server_version') AS v`;
	return v;
}
