import { json } from '@sveltejs/kit';
import { health } from '#lib/server/health.js';

// Used by the Docker HEALTHCHECK. 200 when the database is reachable and the schema fits.
export async function GET() {
	const h = await health();
	return json(h.ok ? { ok: true } : { ok: false, problem: h.problem, detail: h.detail }, { status: h.ok ? 200 : 503 });
}
