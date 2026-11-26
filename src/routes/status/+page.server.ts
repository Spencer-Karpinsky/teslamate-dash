import { config } from '#lib/server/config.js';
import { health } from '#lib/server/health.js';
import { carStatus, serverVersion } from '#lib/server/queries/status.js';
import { teslaMateSettings } from '#lib/server/queries/status.js';
import pkg from '../../../package.json' with { type: 'json' };

export async function load({ parent }) {
	const { car } = await parent();
	const h = await health();
	let db: { postgres: string; car: Awaited<ReturnType<typeof carStatus>> | null; tm: Awaited<ReturnType<typeof teslaMateSettings>> } | null = null;
	if (h.ok) {
		const [postgres, cs, tm] = await Promise.all([serverVersion(), car ? carStatus(car.id) : null, teslaMateSettings()]);
		db = { postgres, car: cs, tm };
	}
	let settings: { host: string; database: string; user: string; units: string; tz: string; currency: string; locale: string; auth: boolean } | null = null;
	try {
		const c = config();
		settings = {
			host: `${c.database.host}:${c.database.port}`,
			database: c.database.name,
			user: c.database.user,
			units: c.units,
			tz: c.tz,
			currency: c.currency,
			locale: c.locale,
			auth: !!c.authPassword
		};
	} catch {
		// Shown as the health problem instead.
	}
	return {
		appVersion: pkg.version,
		check: {
			ok: h.ok,
			problem: h.ok ? null : h.problem,
			detail: h.ok ? null : h.detail,
			tokensReadable: h.schema?.tokensReadable ?? false,
			checkedAt: h.checkedAt
		},
		db,
		settings
	};
}
