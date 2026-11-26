import { defineEnvVars } from '@sveltejs/kit/env';

// Every variable is optional here so the app can start and explain what's missing
// on its Status page; src/lib/server/config.ts validates them.
const optional = (description: string) => ({ schema: (v: string | undefined) => v || undefined, description });

export const variables = defineEnvVars({
	DATABASE_HOST: optional('Postgres host (default: database)'),
	DATABASE_PORT: optional('Postgres port (default: 5432)'),
	DATABASE_NAME: optional('Database name (default: teslamate)'),
	DATABASE_USER: optional('The read-only role’s name (required)'),
	DATABASE_PASS: optional('The read-only role’s password (required)'),
	TZ: optional('Time zone for days, months and times (default: UTC)'),
	UNITS: optional('auto, imperial or metric (default: auto)'),
	CURRENCY: optional('Currency code for costs (default: USD)'),
	LOCALE: optional('Number and date formatting (default: en-US)'),
	MAP_TILE_URL: optional('Tile server URL template'),
	MAP_ATTRIBUTION: optional('Attribution shown on maps'),
	AUTH_PASSWORD: optional('Optional single password; empty means off')
});
