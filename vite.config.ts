import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// BASE_PATH is baked in at build time (SvelteKit needs it to build links);
// the Docker image takes it as a build argument.
const base = (process.env.BASE_PATH ?? '').replace(/\/$/, '') as '' | `/${string}`;

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter({ out: 'build' }),
			paths: { base },
			// adapter-node assumes https when no proxy header says otherwise, which breaks plain-http
			// LAN installs. hooks.server.ts does its own same-host check on every non-GET request.
			csrf: { trustedOrigins: ['*'] }
		})
	],
	server: { port: 5173 }
});
