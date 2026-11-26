// Battery health the way TeslaMate's Battery Health dashboard estimates it: after each charge,
// the range at 100% is end range ÷ end battery %, and capacity is that range × the car's efficiency.
import { db } from '../db.js';
import type { RangeType } from '#lib/units.js';

export interface BatteryPoint {
	month: string;
	rangeAt100: number;
	kwh: number;
	sessions: number;
}

export interface BatteryHealth {
	/** Median of the latest sessions. */
	current: { rangeAt100: number; kwh: number } | null;
	/** Best early reading: the 90th percentile of the first sessions recorded. */
	original: { rangeAt100: number; kwh: number } | null;
	healthPct: number | null;
	months: BatteryPoint[];
	sessions: number;
	since: Date | null;
}

// Tables: charging_processes via charging_processes_car_id_index, cars by primary key.
// Only sessions that ended at 40%+ after adding at least 10 points, so rounding doesn't dominate.
export async function batteryHealth(carId: number, range: RangeType, tz: string): Promise<BatteryHealth> {
	const sql = db();
	const endRange = sql(`cp.end_${range}_range_km`);
	const readings = sql`
		SELECT cp.start_date,
			(${endRange} * 100.0 / cp.end_battery_level)::float8 AS r100,
			(${endRange} * 100.0 / cp.end_battery_level * c.efficiency)::float8 AS kwh,
			row_number() OVER (ORDER BY cp.start_date) AS first_n,
			row_number() OVER (ORDER BY cp.start_date DESC) AS last_n
		FROM charging_processes cp JOIN cars c ON c.id = cp.car_id
		WHERE cp.car_id = ${carId} AND cp.end_date IS NOT NULL AND ${endRange} IS NOT NULL
			AND cp.end_battery_level >= 40 AND cp.end_battery_level - cp.start_battery_level >= 10`;

	const [[summary], months] = await Promise.all([
		sql<{ cur_r: number | null; cur_k: number | null; orig_r: number | null; orig_k: number | null; n: number; since: Date | null }[]>`
			WITH r AS (${readings})
			SELECT
				percentile_cont(0.5) WITHIN GROUP (ORDER BY r100) FILTER (WHERE last_n <= 10) AS cur_r,
				percentile_cont(0.5) WITHIN GROUP (ORDER BY kwh) FILTER (WHERE last_n <= 10) AS cur_k,
				percentile_cont(0.9) WITHIN GROUP (ORDER BY r100) FILTER (WHERE first_n <= 10) AS orig_r,
				percentile_cont(0.9) WITHIN GROUP (ORDER BY kwh) FILTER (WHERE first_n <= 10) AS orig_k,
				count(*)::int AS n, min(start_date) AS since
			FROM r`,
		sql<BatteryPoint[]>`
			WITH r AS (${readings})
			SELECT to_char((start_date AT TIME ZONE 'UTC') AT TIME ZONE ${tz}, 'YYYY-MM') AS month,
				percentile_cont(0.5) WITHIN GROUP (ORDER BY r100)::float8 AS "rangeAt100",
				percentile_cont(0.5) WITHIN GROUP (ORDER BY kwh)::float8 AS kwh,
				count(*)::int AS sessions
			FROM r GROUP BY 1 ORDER BY 1`
	]);

	const current = summary?.cur_r != null ? { rangeAt100: summary.cur_r, kwh: summary.cur_k ?? 0 } : null;
	const original = summary?.orig_r != null ? { rangeAt100: summary.orig_r, kwh: summary.orig_k ?? 0 } : null;
	return {
		current,
		original,
		healthPct: current && original ? Math.min(100, (current.rangeAt100 / original.rangeAt100) * 100) : null,
		months,
		sessions: summary?.n ?? 0,
		since: summary?.since ?? null
	};
}
