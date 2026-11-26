// The one place units, time zones and money are converted and formatted.
// TeslaMate stores km, °C, kWh and UTC. Pages never convert on their own.

export type LengthUnit = 'km' | 'mi';
export type TempUnit = 'C' | 'F';
export type RangeType = 'rated' | 'ideal';

export interface Prefs {
	length: LengthUnit;
	temp: TempUnit;
	range: RangeType;
	tz: string;
	locale: string;
	currency: string;
}

export interface TeslaMateSettings {
	unit_of_length: LengthUnit;
	unit_of_temperature: TempUnit;
	preferred_range: RangeType;
}

/** UNITS=auto follows TeslaMate; imperial/metric override both length and temperature. */
export function resolvePrefs(
	units: 'auto' | 'imperial' | 'metric',
	tm: TeslaMateSettings | undefined,
	rest: Pick<Prefs, 'tz' | 'locale' | 'currency'>
): Prefs {
	const auto = { length: tm?.unit_of_length ?? 'km', temp: tm?.unit_of_temperature ?? 'C' } as const;
	const chosen =
		units === 'imperial' ? { length: 'mi', temp: 'F' } as const
		: units === 'metric' ? { length: 'km', temp: 'C' } as const
		: auto;
	return { ...chosen, range: tm?.preferred_range ?? 'rated', ...rest };
}

const KM_PER_MI = 1.609344;
const DASH = '–';

export const toLength = (km: number, p: Prefs) => (p.length === 'mi' ? km / KM_PER_MI : km);
export const toTemp = (c: number, p: Prefs) => (p.temp === 'F' ? (c * 9) / 5 + 32 : c);

function num(x: number, p: Prefs, digits = 0) {
	return new Intl.NumberFormat(p.locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(x);
}

export function distance(km: number | null | undefined, p: Prefs, digits = 0) {
	return km == null ? DASH : `${num(toLength(km, p), p, digits)} ${p.length}`;
}

export function temperature(c: number | null | undefined, p: Prefs) {
	return c == null ? DASH : `${num(toTemp(c, p), p)}°${p.temp}`;
}

export function energy(kwh: number | null | undefined, p: Prefs, digits = 1) {
	return kwh == null ? DASH : `${num(kwh, p, digits)} kWh`;
}

/** Wh per mile or per km. */
export function efficiency(kwh: number | null | undefined, km: number | null | undefined, p: Prefs) {
	if (kwh == null || !km) return DASH;
	return `${num((kwh * 1000) / toLength(km, p), p)} Wh/${p.length}`;
}

export function money(amount: number | null | undefined, p: Prefs) {
	return amount == null ? DASH : new Intl.NumberFormat(p.locale, { style: 'currency', currency: p.currency }).format(amount);
}

export function dateTime(d: Date | string | null | undefined, p: Prefs, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }) {
	if (d == null) return DASH;
	return new Intl.DateTimeFormat(p.locale, { timeZone: p.tz, ...opts }).format(new Date(d));
}

/** Calendar day in the configured time zone, as YYYY-MM-DD, for grouping. */
export function localDay(d: Date | string, p: Pick<Prefs, 'tz'>) {
	// formatToParts, not a locale's date pattern, so this works with any ICU data set.
	const parts = new Intl.DateTimeFormat('en-US', { timeZone: p.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(d));
	const get = (t: string) => parts.find((x) => x.type === t)!.value;
	return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Calendar month in the configured time zone, as YYYY-MM. */
export const localMonth = (d: Date | string, p: Pick<Prefs, 'tz'>) => localDay(d, p).slice(0, 7);

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function age(d: Date | string | null | undefined, now = Date.now()) {
	if (d == null) return DASH;
	const s = Math.max(0, (now - new Date(d).getTime()) / 1000);
	if (s < 60) return 'just now';
	if (s < 3600) return `${Math.floor(s / 60)} min ago`;
	if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
	const days = Math.floor(s / 86400);
	return `${days} day${days === 1 ? '' : 's'} ago`;
}

/** 95 → "1 h 35 min". */
export function duration(minutes: number | null | undefined) {
	if (minutes == null) return DASH;
	const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
	return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

// ---------- time-zone boundaries ----------

const offsetFmt = new Map<string, Intl.DateTimeFormat>();
function tzOffsetMs(ms: number, tz: string) {
	let f = offsetFmt.get(tz);
	if (!f) {
		f = new Intl.DateTimeFormat('en-US', {
			timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
			hour: '2-digit', minute: '2-digit', second: '2-digit'
		});
		offsetFmt.set(tz, f);
	}
	const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
	return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(ms / 1000) * 1000;
}

/** Midnight at the start of a local calendar day (YYYY-MM-DD) in tz, as a UTC Date. */
export function startOfLocalDay(ymd: string, tz: string): Date {
	const [y, m, d] = ymd.split('-').map(Number);
	const guess = Date.UTC(y, m - 1, d);
	return new Date(guess - tzOffsetMs(guess - tzOffsetMs(guess, tz), tz));
}

/** Add days to a YYYY-MM-DD string. */
export function addDays(ymd: string, days: number): string {
	const [y, m, d] = ymd.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Add months to a YYYY-MM string. */
export function addMonths(ym: string, months: number): string {
	const [y, m] = ym.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7);
}

/** UTC bounds [from, to) of a local period: a day (YYYY-MM-DD), month (YYYY-MM) or year (YYYY). */
export function periodBounds(period: string, tz: string): { from: Date; to: Date } {
	if (/^\d{4}$/.test(period)) return { from: startOfLocalDay(`${period}-01-01`, tz), to: startOfLocalDay(`${+period + 1}-01-01`, tz) };
	if (/^\d{4}-\d{2}$/.test(period)) return { from: startOfLocalDay(`${period}-01`, tz), to: startOfLocalDay(`${addMonths(period, 1)}-01`, tz) };
	return { from: startOfLocalDay(period, tz), to: startOfLocalDay(addDays(period, 1), tz) };
}

/** Wh per km from kWh and km; null when it can't be known. */
export function whPerKm(kwh: number | null | undefined, km: number | null | undefined) {
	return kwh == null || !km ? null : (kwh * 1000) / km;
}

/** Efficiency in the user's unit (Wh/mi or Wh/km), as a number. */
export function whPerUnit(kwh: number | null | undefined, km: number | null | undefined, p: Prefs) {
	return kwh == null || !km ? null : (kwh * 1000) / toLength(km, p);
}

/** Cost per mile or km, formatted. */
export function moneyPerDistance(amount: number | null | undefined, km: number | null | undefined, p: Prefs) {
	if (amount == null || !km) return DASH;
	return `${new Intl.NumberFormat(p.locale, { style: 'currency', currency: p.currency, minimumFractionDigits: 2, maximumFractionDigits: 3 }).format(amount / toLength(km, p))}/${p.length}`;
}

/** 99.43 → "99.4" (no % sign), in the user's number format. */
export function percent(x: number | null | undefined, p: Pick<Prefs, 'locale'>, digits = 1) {
	return x == null ? DASH : new Intl.NumberFormat(p.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(x);
}
