// Optional single-password login (AUTH_PASSWORD). For people without a proxy login.
// The session cookie is an HMAC-signed expiry; the key is derived from the password,
// so changing the password signs everyone out.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.js';

export const COOKIE = 'td_session';
export const MAX_AGE_S = 60 * 60 * 24 * 30;

const sha256 = (s: string) => createHash('sha256').update(s).digest();
const key = () => sha256(`teslamate-dash:${config().authPassword}`);

export const authEnabled = () => {
	try {
		return !!config().authPassword;
	} catch {
		return false;
	}
};

/** Compares hashes so the check takes the same time whatever was typed. */
export function passwordMatches(input: string) {
	return timingSafeEqual(sha256(input), sha256(config().authPassword));
}

export function issueSession(now = Date.now()) {
	const expires = String(now + MAX_AGE_S * 1000);
	const sig = createHmac('sha256', key()).update(expires).digest('base64url');
	return `${expires}.${sig}`;
}

export function validSession(value: string | undefined, now = Date.now()) {
	if (!value) return false;
	const [expires, sig] = value.split('.');
	if (!expires || !sig || !(Number(expires) > now)) return false;
	const want = createHmac('sha256', key()).update(expires).digest();
	const got = Buffer.from(sig, 'base64url');
	return got.length === want.length && timingSafeEqual(got, want);
}
