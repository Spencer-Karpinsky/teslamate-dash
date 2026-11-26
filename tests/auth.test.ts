import { describe, expect, it } from 'vitest';

process.env.DATABASE_USER ??= 'x';
process.env.DATABASE_PASS ??= 'x';
process.env.AUTH_PASSWORD = 'correct horse';

const { issueSession, validSession, passwordMatches, authEnabled } = await import('../src/lib/server/auth');

describe('password login', () => {
	it('is on when AUTH_PASSWORD is set', () => {
		expect(authEnabled()).toBe(true);
	});

	it('checks the password', () => {
		expect(passwordMatches('correct horse')).toBe(true);
		expect(passwordMatches('wrong')).toBe(false);
		expect(passwordMatches('')).toBe(false);
	});

	it('accepts its own sessions and rejects tampered or expired ones', () => {
		const s = issueSession();
		expect(validSession(s)).toBe(true);
		const [exp, sig] = s.split('.');
		expect(validSession(`${Number(exp) + 1000}.${sig}`)).toBe(false);
		expect(validSession(`${exp}.${sig.slice(0, -2)}xx`)).toBe(false);
		expect(validSession(issueSession(Date.now() - 31 * 86400_000))).toBe(false);
		expect(validSession(undefined)).toBe(false);
		expect(validSession('garbage')).toBe(false);
	});
});
