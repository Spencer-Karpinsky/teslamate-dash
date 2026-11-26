import { redirect } from '@sveltejs/kit';
import type { Handle, ServerInit } from '@sveltejs/kit/hooks';
import { health } from '#lib/server/health.js';
import { authEnabled, COOKIE, validSession } from '#lib/server/auth.js';

// Check settings, connection and schema once at startup and say clearly what's wrong.
// The app keeps running so the Status page and /healthz can show the problem.
export const init: ServerInit = async () => {
	const h = await health(true);
	if (h.ok) console.log('[teslamate-dash] Database connected and schema looks right.');
	else console.error(`[teslamate-dash] ${h.problem} problem: ${h.detail}`);
	if (authEnabled()) console.log('[teslamate-dash] AUTH_PASSWORD is set: the app asks for a password.');
};

const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');

/** Same-host check for anything that changes state. Compares hosts only, so http and https both work. */
function sameHost(request: Request) {
	if (request.method === 'GET' || request.method === 'HEAD') return true;
	const origin = request.headers.get('origin');
	if (!origin) return false;
	const host = request.headers.get('x-forwarded-host')?.split(',')[0].trim() || request.headers.get('host');
	try {
		return new URL(origin).host === host;
	} catch {
		return false;
	}
}

export const handle: Handle = async ({ event, resolve }) => {
	if (!sameHost(event.request)) return new Response('Cross-site request refused', { status: 403 });
	const route = event.route.id;
	const open = route === '/healthz' || route === '/login';
	if (authEnabled() && !open && !validSession(event.cookies.get(COOKIE))) {
		redirect(303, `${base}/login?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
	}
	const response = await resolve(event);
	// Location history is private: keep pages out of shared caches and search engines.
	if (!response.headers.has('Cache-Control')) response.headers.set('Cache-Control', 'private, no-store');
	response.headers.set('X-Robots-Tag', 'noindex, nofollow');
	response.headers.set('Referrer-Policy', 'no-referrer');
	response.headers.set('X-Content-Type-Options', 'nosniff');
	return response;
};
