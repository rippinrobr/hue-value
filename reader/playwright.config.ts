import { defineConfig } from '@playwright/test';

// Tests the build, as people get it. Run after `npm run build`. Set E2E_BASE to test somewhere
// else, such as the live address.
const baseURL = process.env.E2E_BASE ?? 'http://localhost:4191';

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	reporter: 'list',
	use: { baseURL, viewport: { width: 390, height: 844 } },
	webServer: process.env.E2E_BASE
		? undefined
		: { command: 'npx vite preview --port 4191 --strictPort', url: baseURL }
});
