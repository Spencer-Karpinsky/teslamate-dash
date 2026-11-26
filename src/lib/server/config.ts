// Every setting comes from the environment. Names match TeslaMate's where they overlap.
import * as env from '$app/env/private';

export type UnitsSetting = 'auto' | 'imperial' | 'metric';

export interface Config {
	database: { host: string; port: number; name: string; user: string; pass: string };
	tz: string;
	units: UnitsSetting;
	currency: string;
	locale: string;
	mapTileUrl: string;
	mapAttribution: string;
	authPassword: string;
}

export class ConfigError extends Error {}

function read(): Config {
	const missing = (['DATABASE_USER', 'DATABASE_PASS'] as const).filter((k) => !env[k]);
	if (missing.length) throw new ConfigError(`Missing required setting${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}`);

	const units = (env.UNITS ?? 'auto').toLowerCase();
	if (!['auto', 'imperial', 'metric'].includes(units)) throw new ConfigError(`UNITS must be auto, imperial or metric (got "${env.UNITS}")`);

	const tz = env.TZ || 'UTC';
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: tz });
	} catch {
		throw new ConfigError(`TZ "${tz}" is not a known time zone, such as America/New_York`);
	}

	const port = Number(env.DATABASE_PORT ?? 5432);
	if (!Number.isInteger(port)) throw new ConfigError(`DATABASE_PORT must be a number (got "${env.DATABASE_PORT}")`);

	return {
		database: {
			host: env.DATABASE_HOST || 'database',
			port,
			name: env.DATABASE_NAME || 'teslamate',
			user: env.DATABASE_USER!,
			pass: env.DATABASE_PASS!
		},
		tz,
		units: units as UnitsSetting,
		currency: (env.CURRENCY || 'USD').toUpperCase(),
		locale: env.LOCALE || 'en-US',
		mapTileUrl: env.MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
		mapAttribution: env.MAP_ATTRIBUTION || '&copy; OpenStreetMap contributors',
		authPassword: env.AUTH_PASSWORD || ''
	};
}

let cached: Config | undefined;
export function config(): Config {
	return (cached ??= read());
}
