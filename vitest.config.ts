import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// Tests run the server modules directly, without SvelteKit: its env module reads process.env here.
export default defineConfig({
	resolve: {
		alias: {
			'$app/env/private': fileURLToPath(new URL('./tests/env-private.ts', import.meta.url))
		}
	},
	test: {
		include: ['tests/**/*.test.ts'],
		testTimeout: 15_000,
		// Some tests stage rows in the shared demo database, so files run one after another.
		fileParallelism: false
	}
});
