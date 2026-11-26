// Each screen's queries against the demo database (npm run db:start). Skipped when it isn't reachable.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import postgres from 'postgres';
import type { Prefs } from '../src/lib/units';

process.env.DATABASE_HOST ??= '127.0.0.1';
process.env.DATABASE_PORT ??= '5433';
process.env.DATABASE_USER ??= 'teslamate_dash';
process.env.DATABASE_PASS ??= 'change-me';
process.env.TZ ??= 'America/Denver';

const url = `postgres://${process.env.DATABASE_USER}:${process.env.DATABASE_PASS}@${process.env.DATABASE_HOST}:${process.env.DATABASE_PORT}/teslamate`;
const probe = postgres(url, { max: 1, connect_timeout: 2, onnotice: () => {} });
const reachable = await probe`SELECT count(*)::int AS n FROM cars`.then((r) => r[0].n > 0).catch(() => false);
await probe.end();

const { db } = await import('../src/lib/server/db');
const { checkSchema } = await import('../src/lib/server/queries/schema');
const { now } = await import('../src/lib/server/queries/now');
const { listDrives, getDrive } = await import('../src/lib/server/queries/drives');
const { listSessions, monthlyTotals, getSession } = await import('../src/lib/server/queries/charging');
const { totals, highlights, series } = await import('../src/lib/server/queries/recap');
const { batteryHealth } = await import('../src/lib/server/queries/battery');
const { periodBounds, localDay, addMonths } = await import('../src/lib/units');

const p: Prefs = { length: 'mi', temp: 'F', range: 'rated', tz: 'America/Denver', locale: 'en-US', currency: 'USD' };
const year = { from: new Date(Date.now() - 400 * 86400_000), to: new Date(Date.now() + 86400_000) };

describe.skipIf(!reachable)('queries against the demo database', () => {
	let sql: ReturnType<typeof db>;
	beforeAll(() => {
		sql = db();
	});
	afterAll(async () => {
		await sql.end();
	});

	it('finds the schema it expects and no access to Tesla tokens', async () => {
		const r = await checkSchema();
		expect(r.ok).toBe(true);
		expect(r.tokensReadable).toBe(false);
	});

	it('runs read-only', async () => {
		await expect(sql`DELETE FROM drives WHERE id = -1`).rejects.toThrow(/read-only|permission denied/);
	});

	it('reads timestamps as UTC', async () => {
		const [{ date }] = await sql<{ date: Date }[]>`SELECT '2026-01-01 12:00:00'::timestamp AS date`;
		expect(date.toISOString()).toBe('2026-01-01T12:00:00.000Z');
	});

	it('Now: battery, state and place', async () => {
		const n = await now(1, p);
		expect(n.battery).toBeGreaterThan(0);
		expect(n.battery).toBeLessThanOrEqual(100);
		expect(['driving', 'charging', 'online', 'asleep', 'offline']).toContain(n.state);
		expect(n.rangeKm).toBeGreaterThan(0);
		expect(n.place).toBeTruthy();
		expect(n.version).toMatch(/^\d{4}\.\d+/);
	});

	it('Drives: energy matches the Grafana formula, range used × efficiency', async () => {
		const drives = await listDrives(1, p, { ...year, minKm: 0 });
		expect(drives.length).toBeGreaterThan(100);
		const [raw] = await sql<{ id: number; kwh: number }[]>`
			SELECT d.id, ((d.start_rated_range_km - d.end_rated_range_km) * c.efficiency)::float8 AS kwh
			FROM drives d JOIN cars c ON c.id = d.car_id WHERE d.id = ${drives[0].id}`;
		expect(drives[0].kwh).toBeCloseTo(raw.kwh, 6);
		// Newest first, and the distance filter works.
		expect(drives[0].start.getTime()).toBeGreaterThanOrEqual(drives[1].start.getTime());
		const long = await listDrives(1, p, { ...year, minKm: 50 });
		expect(long.every((d) => (d.km ?? 0) >= 50)).toBe(true);
	});

	it('Drives: detail with a thinned route', async () => {
		const [{ id }] = await sql<{ id: number }[]>`SELECT id FROM drives ORDER BY distance DESC LIMIT 1`;
		const r = await getDrive(1, id, p);
		expect(r).not.toBeNull();
		expect(r!.route.length).toBeGreaterThan(10);
		expect(r!.route.length).toBeLessThanOrEqual(1300);
		expect(r!.route[0].t).toBeLessThan(r!.route.at(-1)!.t);
		expect(await getDrive(2, id, p)).toBeNull(); // another car's drive is not shown
	});

	it('Charging: sessions, kinds and monthly totals agree', async () => {
		const sessions = await listSessions(1, year.from, year.to);
		expect(sessions.some((s) => s.kind === 'home' && !s.fast)).toBe(true);
		expect(sessions.some((s) => s.kind === 'supercharger' && s.fast)).toBe(true);
		const months = await monthlyTotals(1, year.from, year.to, p.tz);
		const sum = (xs: { kwh: number | null }[]) => xs.reduce((a, x) => a + (x.kwh ?? 0), 0);
		expect(sum(months)).toBeCloseTo(sum(sessions), 1);
		const detail = await getSession(1, sessions[0].id);
		expect(detail!.curve.length).toBeGreaterThan(2);
	});

	it('Recap: month totals match the drives in that month, by local time', async () => {
		const month = addMonths(localDay(new Date(), p).slice(0, 7), -1);
		const b = periodBounds(month, p.tz);
		const t = await totals(1, p, b.from, b.to);
		const drives = await listDrives(1, p, { ...b, minKm: 0 });
		expect(t.drives).toBe(drives.length);
		expect(t.km).toBeCloseTo(drives.reduce((a, d) => a + (d.km ?? 0), 0), 3);
		const days = await series(1, p.tz, b.from, b.to, 'day');
		expect(days.every((d) => d.bucket.startsWith(month))).toBe(true);
		expect(days.reduce((a, d) => a + d.km, 0)).toBeCloseTo(t.km, 3);
		const h = await highlights(1, p, b.from, b.to);
		expect(h.longest?.km).toBe(Math.max(...drives.map((d) => d.km ?? 0)));
		expect(h.places.length).toBeGreaterThan(0);
	});

	it('Battery: health from range at 100%, falling with the demo car’s ageing', async () => {
		const b = await batteryHealth(1, 'rated', p.tz);
		expect(b.sessions).toBeGreaterThan(20);
		expect(b.healthPct).toBeGreaterThan(95);
		expect(b.healthPct).toBeLessThan(100);
		expect(b.months[0].rangeAt100).toBeGreaterThan(b.months.at(-1)!.rangeAt100);
		expect(b.current!.kwh).toBeGreaterThan(60);
	});
});
