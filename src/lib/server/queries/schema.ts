// Startup check: is every table and column the app reads there, and readable?
// Tables: information_schema.columns, has_table_privilege(). No index needed (catalog only).
import { db } from '../db';

/** Columns each screen relies on. Keep in step with the queries in this folder. */
export const EXPECTED: Record<string, string[]> = {
	cars: ['id', 'name', 'model', 'trim_badging', 'efficiency'],
	settings: ['unit_of_length', 'unit_of_temperature', 'preferred_range', 'language'],
	car_settings: ['id'],
	positions: [
		'id', 'date', 'car_id', 'drive_id', 'latitude', 'longitude', 'speed', 'power', 'odometer', 'battery_level',
		'usable_battery_level', 'rated_battery_range_km', 'ideal_battery_range_km', 'outside_temp', 'inside_temp', 'elevation'
	],
	states: ['id', 'car_id', 'state', 'start_date', 'end_date'],
	drives: [
		'id', 'car_id', 'start_date', 'end_date', 'distance', 'duration_min', 'start_km', 'end_km', 'speed_max',
		'start_rated_range_km', 'end_rated_range_km', 'start_ideal_range_km', 'end_ideal_range_km', 'outside_temp_avg',
		'start_address_id', 'end_address_id', 'start_geofence_id', 'end_geofence_id', 'start_position_id', 'end_position_id'
	],
	charging_processes: [
		'id', 'car_id', 'start_date', 'end_date', 'charge_energy_added', 'charge_energy_used', 'cost', 'duration_min',
		'start_battery_level', 'end_battery_level', 'address_id', 'geofence_id', 'position_id'
	],
	charges: ['charging_process_id', 'date', 'charger_power', 'battery_level', 'charge_energy_added', 'fast_charger_present'],
	addresses: ['id', 'display_name', 'name', 'road', 'house_number', 'city'],
	geofences: ['id', 'name', 'latitude', 'longitude'],
	updates: ['car_id', 'version', 'start_date']
};

export interface SchemaReport {
	ok: boolean;
	missingTables: string[];
	unreadableTables: string[];
	missingColumns: { table: string; column: string }[];
	/** True when this login could read Tesla tokens: it should not. */
	tokensReadable: boolean;
}

export async function checkSchema(): Promise<SchemaReport> {
	const sql = db();
	const tables = Object.keys(EXPECTED);
	const cols = await sql<{ table_name: string; column_name: string }[]>`
		SELECT table_name, column_name FROM information_schema.columns
		WHERE table_schema = 'public' AND table_name IN ${sql(tables)}`;
	const have = new Map<string, Set<string>>();
	for (const c of cols) (have.get(c.table_name) ?? have.set(c.table_name, new Set()).get(c.table_name)!).add(c.column_name);

	// information_schema only lists columns the role can see, so ask the catalog what exists.
	const existing = await sql<{ relname: string; readable: boolean }[]>`
		SELECT c.relname, has_table_privilege(c.oid, 'SELECT') AS readable
		FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
		WHERE n.nspname = 'public' AND c.relname IN ${sql(tables)}`;
	const exists = new Map(existing.map((r) => [r.relname, r.readable]));

	const [{ tokens }] = await sql<{ tokens: boolean }[]>`
		SELECT coalesce((SELECT has_table_privilege(c.oid, 'SELECT') AND has_schema_privilege(n.oid, 'USAGE')
			FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
			WHERE n.nspname = 'private' AND c.relname = 'tokens'), false) AS tokens`;

	const missingTables = tables.filter((t) => !exists.has(t));
	const unreadableTables = tables.filter((t) => exists.get(t) === false);
	const missingColumns = tables
		.filter((t) => exists.get(t))
		.flatMap((t) => EXPECTED[t].filter((c) => !have.get(t)?.has(c)).map((column) => ({ table: t, column })));

	return {
		ok: !missingTables.length && !unreadableTables.length && !missingColumns.length,
		missingTables,
		unreadableTables,
		missingColumns,
		tokensReadable: tokens
	};
}
