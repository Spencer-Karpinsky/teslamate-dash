// One cached answer to "can this app do its job?", shared by the layout, Status and /healthz.
import { config, ConfigError } from './config';
import { checkSchema, type SchemaReport } from './queries/schema';

export type Health =
	| { ok: true; schema: SchemaReport; checkedAt: Date }
	| { ok: false; problem: string; detail?: string; schema?: SchemaReport; checkedAt: Date };

// A healthy answer is reused for a minute; a failing one is retried after a few seconds.
const TTL_OK = 60_000;
const TTL_FAIL = 5_000;
let last: { at: number; ttl: number; value: Promise<Health> } | undefined;

export function health(force = false): Promise<Health> {
	if (!force && last && Date.now() - last.at < last.ttl) return last.value;
	const entry = { at: Date.now(), ttl: TTL_FAIL, value: run() };
	entry.value.then((h) => (entry.ttl = h.ok ? TTL_OK : TTL_FAIL));
	last = entry;
	return entry.value;
}

async function run(): Promise<Health> {
	const checkedAt = new Date();
	try {
		config();
	} catch (e) {
		if (e instanceof ConfigError) return { ok: false, problem: 'Settings', detail: e.message, checkedAt };
		throw e;
	}
	try {
		const schema = await checkSchema();
		if (schema.ok) return { ok: true, schema, checkedAt };
		const parts = [
			schema.missingTables.length && `missing tables: ${schema.missingTables.join(', ')}`,
			schema.unreadableTables.length && `no read access to: ${schema.unreadableTables.join(', ')}`,
			schema.missingColumns.length && `missing columns: ${schema.missingColumns.map((c) => `${c.table}.${c.column}`).join(', ')}`
		].filter(Boolean);
		return { ok: false, problem: 'Database schema', detail: parts.join('; '), schema, checkedAt };
	} catch (e) {
		return { ok: false, problem: 'Database connection', detail: describe(e), checkedAt };
	}
}

function describe(e: unknown): string {
	const err = e as { code?: string; message?: string };
	const { database } = config();
	switch (err.code) {
		case 'ECONNREFUSED':
		case 'ENOTFOUND':
		case 'EAI_AGAIN':
		case 'CONNECT_TIMEOUT':
			return `Can't reach Postgres at ${database.host}:${database.port} (${err.code}). Check DATABASE_HOST and DATABASE_PORT.`;
		case '28P01':
			return `Postgres rejected the password for "${database.user}". Check DATABASE_PASS.`;
		case '28000':
			return `Postgres has no login "${database.user}", or it may not connect. Create the read-only role from the README.`;
		case '3D000':
			return `Database "${database.name}" doesn't exist. Check DATABASE_NAME.`;
		default:
			return err.message ?? String(e);
	}
}
