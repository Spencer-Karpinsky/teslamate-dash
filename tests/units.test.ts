import { describe, expect, it } from 'vitest';
import {
	addDays, addMonths, distance, efficiency, localDay, localMonth, money, periodBounds, resolvePrefs,
	startOfLocalDay, temperature, toLength, toTemp, duration, age, type Prefs
} from '../src/lib/units';

const us: Prefs = { length: 'mi', temp: 'F', range: 'rated', tz: 'America/New_York', locale: 'en-US', currency: 'USD' };
const eu: Prefs = { length: 'km', temp: 'C', range: 'ideal', tz: 'Europe/Berlin', locale: 'de-DE', currency: 'EUR' };

describe('unit conversion', () => {
	it('converts km to miles and °C to °F', () => {
		expect(toLength(1.609344, us)).toBeCloseTo(1, 6);
		expect(toLength(10, eu)).toBe(10);
		expect(toTemp(0, us)).toBe(32);
		expect(toTemp(100, us)).toBe(212);
		expect(toTemp(21, eu)).toBe(21);
	});

	it('formats with units and a dash for missing values', () => {
		expect(distance(16.09344, us, 1)).toBe('10.0 mi');
		expect(distance(null, us)).toBe('–');
		expect(temperature(20, us)).toBe('68°F');
		expect(money(12.5, us)).toBe('$12.50');
		expect(money(null, us)).toBe('–');
		expect(money(3, eu)).toMatch(/3,00\s€/);
	});

	it('gives efficiency per the user’s distance unit', () => {
		// 3 kWh over 16.09 km (10 mi) = 300 Wh/mi = 186 Wh/km
		expect(efficiency(3, 16.09344, us)).toBe('300 Wh/mi');
		expect(efficiency(3, 16.09344, { ...us, length: 'km' })).toBe('186 Wh/km');
		expect(efficiency(3, 0, us)).toBe('–');
	});

	it('formats durations and ages', () => {
		expect(duration(95)).toBe('1 h 35 min');
		expect(duration(60)).toBe('1 h');
		expect(duration(7)).toBe('7 min');
		expect(age(new Date(Date.now() - 3 * 3600_000))).toBe('3 h ago');
	});
});

describe('TeslaMate settings', () => {
	const rest = { tz: 'UTC', locale: 'en-US', currency: 'USD' };
	it('follows TeslaMate when UNITS=auto', () => {
		const p = resolvePrefs('auto', { unit_of_length: 'mi', unit_of_temperature: 'F', preferred_range: 'ideal' }, rest);
		expect([p.length, p.temp, p.range]).toEqual(['mi', 'F', 'ideal']);
	});
	it('lets UNITS override length and temperature, never the range type', () => {
		const p = resolvePrefs('metric', { unit_of_length: 'mi', unit_of_temperature: 'F', preferred_range: 'ideal' }, rest);
		expect([p.length, p.temp, p.range]).toEqual(['km', 'C', 'ideal']);
	});
	it('falls back to metric and rated with no settings row', () => {
		const p = resolvePrefs('auto', undefined, rest);
		expect([p.length, p.temp, p.range]).toEqual(['km', 'C', 'rated']);
	});
});

describe('time-zone grouping', () => {
	it('puts a late-evening UTC time on the right local day', () => {
		// 03:30 UTC on 1 March is still 29 February in New York (2028 is a leap year).
		expect(localDay(new Date('2028-03-01T03:30:00Z'), us)).toBe('2028-02-29');
		expect(localMonth(new Date('2026-12-01T04:59:00Z'), us)).toBe('2026-11');
		expect(localMonth(new Date('2026-12-01T05:00:00Z'), us)).toBe('2026-12');
	});

	it('finds local midnight, including across daylight-saving changes', () => {
		expect(startOfLocalDay('2026-01-15', 'America/New_York').toISOString()).toBe('2026-01-15T05:00:00.000Z');
		expect(startOfLocalDay('2026-07-15', 'America/New_York').toISOString()).toBe('2026-07-15T04:00:00.000Z');
		// DST starts 8 March 2026 at 2am, after midnight: that midnight is still EST.
		expect(startOfLocalDay('2026-03-08', 'America/New_York').toISOString()).toBe('2026-03-08T05:00:00.000Z');
		expect(startOfLocalDay('2026-03-09', 'America/New_York').toISOString()).toBe('2026-03-09T04:00:00.000Z');
		expect(startOfLocalDay('2026-06-01', 'Europe/Berlin').toISOString()).toBe('2026-05-31T22:00:00.000Z');
		expect(startOfLocalDay('2026-06-01', 'UTC').toISOString()).toBe('2026-06-01T00:00:00.000Z');
	});

	it('makes month and year bounds that meet with no gap', () => {
		const oct = periodBounds('2026-10', 'America/New_York');
		const nov = periodBounds('2026-11', 'America/New_York');
		expect(oct.to.getTime()).toBe(nov.from.getTime());
		// November loses an hour to the DST change: 30 days + 1 hour.
		expect((nov.to.getTime() - nov.from.getTime()) / 3600_000).toBe(30 * 24 + 1);
		const y = periodBounds('2026', 'America/New_York');
		expect(y.from.toISOString()).toBe('2026-01-01T05:00:00.000Z');
		expect(y.to.toISOString()).toBe('2027-01-01T05:00:00.000Z');
	});

	it('steps days and months across boundaries', () => {
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
		expect(addMonths('2026-01', -1)).toBe('2025-12');
		expect(addMonths('2026-11', 2)).toBe('2027-01');
	});
});
