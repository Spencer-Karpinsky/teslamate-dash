// Stand-in for SvelteKit's $app/env/private in tests: the same names, read from process.env.
const e = process.env;
export const DATABASE_HOST = e.DATABASE_HOST;
export const DATABASE_PORT = e.DATABASE_PORT;
export const DATABASE_NAME = e.DATABASE_NAME;
export const DATABASE_USER = e.DATABASE_USER;
export const DATABASE_PASS = e.DATABASE_PASS;
export const TZ = e.TZ;
export const UNITS = e.UNITS;
export const CURRENCY = e.CURRENCY;
export const LOCALE = e.LOCALE;
export const MAP_TILE_URL = e.MAP_TILE_URL;
export const MAP_ATTRIBUTION = e.MAP_ATTRIBUTION;
export const AUTH_PASSWORD = e.AUTH_PASSWORD;
