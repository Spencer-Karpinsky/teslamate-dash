// The Now screen's state under messy real-world data: sessions or drives TeslaMate left open,
// and streaming positions with no range. Needs the demo database plus an admin login to stage rows
// (ADMIN_DATABASE_URL); skipped otherwise.
import { afterAll, afterEach, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import type { Prefs } from '../src/lib/units';

process.env.DATABASE_HOST ??= '127.0.0.1';
process.env.DATABASE_PORT ??= '5433';
process.env.DATABASE_USER ??= 'teslamate_dash';
process.env.DATABASE_PASS ??= 'change-me';

const adminUrl = process.env.ADMIN_DATABASE_URL ?? 'postgres://teslamate@127.0.0.1:5433/teslamate';
const admin = postgres(adminUrl, { max: 1, connect_timeout: 2, onnotice: () => {} });
const reachable = await admin`SELECT count(*)::int AS n FROM cars`.then((r) => r[0].n > 0).catch(() => false);

const { db } = await import('../src/lib/server/db');
const { now } = await import('../src/lib/server/queries/now');

const p: Prefs = { length: 'mi', temp: 'F', range: 'rated', tz: 'America/Denver', locale: 'en-US', currency: 'USD' };
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString().replace('T', ' ').replace('Z', '');
const staged: { table: string; id: number }[] = [];

async function add(table: string, row: Record<string, unknown>) {
	const [{ id }] = await admin`INSERT INTO ${admin(table)} ${admin(row)} RETURNING id`;
	staged.push({ table, id });
	return id as number;
}

describe.skipIf(!reachable)('Now state with real-world TeslaMate data', () => {
	afterEach(async () => {
		// Undo in reverse so foreign keys are happy.
		for (const { table, id } of staged.reverse()) await admin`DELETE FROM ${admin(table)} WHERE id = ${id}`;
		staged.length = 0;
	});
	afterAll(async () => {
		await admin.end();
		await db().end();
	});

	async function openSession(startedMin: number, samples: { min: number; level: number; kw: number }[]) {
		const posId = await add('positions', { car_id: 1, date: ago(startedMin), latitude: 39.7366, longitude: -104.9886, battery_level: samples[0]?.level ?? 50, ideal_battery_range_km: 200, rated_battery_range_km: 190 });
		const cpId = await add('charging_processes', { car_id: 1, position_id: posId, start_date: ago(startedMin), geofence_id: 1, address_id: 1 });
		for (const s of samples)
			await add('charges', { charging_process_id: cpId, date: ago(s.min), battery_level: s.level, charger_power: s.kw, charge_energy_added: 0.1, ideal_battery_range_km: 200 });
		return cpId;
	}

	it('shows driving, not charging, when an old session was left open', async () => {
		await openSession(180, [{ min: 179, level: 60, kw: 7 }, { min: 150, level: 70, kw: 7 }]);
		const driveId = await add('drives', { car_id: 1, start_date: ago(12) });
		// Streaming positions: speed and place, but no range.
		await add('positions', { car_id: 1, date: ago(2), latitude: 39.75, longitude: -104.98, speed: 64, drive_id: driveId });
		await add('positions', { car_id: 1, date: ago(1), latitude: 39.751, longitude: -104.981, speed: 72, drive_id: driveId });

		const n = await now(1, p);
		expect(n.state).toBe('driving');
		expect(n.charging).toBeNull();
		expect(n.speedKmh).toBe(72);
		expect(n.lat).toBeCloseTo(39.751, 3); // newest position, not the last one with a range
		expect(new Date(n.lastSeen!).getTime()).toBeGreaterThan(Date.now() - 2 * 60_000);
		expect(n.battery).toBeGreaterThan(0); // still from the newest reading that has one
	});

	it('shows a live charge, with the start % from its first sample', async () => {
		await openSession(20, [{ min: 19, level: 41, kw: 2 }, { min: 10, level: 45, kw: 7 }, { min: 1, level: 49, kw: 7 }]);
		const n = await now(1, p);
		expect(n.state).toBe('charging');
		expect(n.charging?.startLevel).toBe(41);
		expect(n.charging?.level).toBe(49);
		expect(n.charging?.powerKw).toBe(7);
		expect(n.battery).toBe(49);
	});

	it('ignores a session with no recent samples', async () => {
		await openSession(600, [{ min: 590, level: 50, kw: 7 }]);
		const n = await now(1, p);
		expect(n.state).not.toBe('charging');
		expect(n.charging).toBeNull();
	});
});
