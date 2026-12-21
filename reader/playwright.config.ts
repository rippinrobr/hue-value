import { defineConfig } from '@playwright/test';

// Tests the build, as people get it. Run after `npm run build`.
const baseURL = 'http://localhost:4191';

export default defineConfig({
	testDir: 'tests',
	fullyParallel: true,
	reporter: 'list',
	use: { baseURL, viewport: { width: 390, height: 844 } },
	webServer: { command: 'npx vite preview --port 4191 --strictPort', url: baseURL }
});
