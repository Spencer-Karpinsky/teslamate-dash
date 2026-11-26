import { config } from '#lib/server/config.js';
import { health } from '#lib/server/health.js';
import { cars, teslaMateSettings, type Car } from '#lib/server/queries/status.js';
import { resolvePrefs, type Prefs } from '#lib/units.js';

const signedOut = { health: { ok: true as const }, prefs: { length: 'km', temp: 'C', range: 'rated', tz: 'UTC', locale: 'en-US', currency: 'USD' } as Prefs, map: { tileUrl: '', attribution: '' }, cars: [] as Car[], car: null };

export async function load({ url, route }) {
	// The sign-in page shows nothing about the car or the server.
	if (route.id === '/login') return signedOut;
	const h = await health();
	let prefs: Prefs = { length: 'km', temp: 'C', range: 'rated', tz: 'UTC', locale: 'en-US', currency: 'USD' };
	let carList: Car[] = [];
	let map = { tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; OpenStreetMap contributors' };
	if (h.ok) {
		const c = config();
		map = { tileUrl: c.mapTileUrl, attribution: c.mapAttribution };
		const [tm, list] = await Promise.all([teslaMateSettings(), cars()]);
		prefs = resolvePrefs(c.units, tm, { tz: c.tz, locale: c.locale, currency: c.currency });
		carList = list;
	}
	const wanted = Number(url.searchParams.get('car'));
	const car = carList.find((c) => c.id === wanted) ?? carList[0] ?? null;
	return {
		health: h.ok ? { ok: true as const } : { ok: false as const, problem: h.problem, detail: h.detail },
		prefs,
		map,
		cars: carList,
		car
	};
}
