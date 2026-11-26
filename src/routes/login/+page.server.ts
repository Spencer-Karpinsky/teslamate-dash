import { fail, redirect } from '@sveltejs/kit';
import { authEnabled, COOKIE, issueSession, MAX_AGE_S, passwordMatches } from '#lib/server/auth.js';

const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '');

/** Only same-site paths, so the login can't bounce people elsewhere. */
function safeNext(next: string | null) {
	return next && next.startsWith('/') && !next.startsWith('//') ? next : `${base}/`;
}

export function load({ url }) {
	if (!authEnabled()) redirect(303, `${base}/`);
	return { next: safeNext(url.searchParams.get('next')) };
}

export const actions = {
	default: async ({ request, cookies }) => {
		if (!authEnabled()) redirect(303, `${base}/`);
		const form = await request.formData();
		const password = String(form.get('password') ?? '');
		// A short pause makes guessing slow without locking anyone out.
		await new Promise((r) => setTimeout(r, 400));
		if (!passwordMatches(password)) return fail(400, { wrong: true });
		cookies.set(COOKIE, issueSession(), {
			path: base || '/',
			httpOnly: true,
			sameSite: 'lax',
			// The browser's Origin carries the real scheme; adapter-node's URL assumes https behind no proxy.
			secure: (request.headers.get('origin') ?? '').startsWith('https:'),
			maxAge: MAX_AGE_S
		});
		redirect(303, safeNext(String(form.get('next') ?? '')));
	}
};
