import { defineConfig } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const LOCALHOST = 'http://localhost:'

const testDir = defineBddConfig({
	features: 'e2e/*.feature',
	steps: 'e2e/steps.ts',
})

export default defineConfig({
	// Bound parallel journey workers so browser boot and IndexedDB work do not starve each other on CI runners.
	workers: 4,
	// App bootstrap waits for IndexedDB before rendering the shell; allow headroom under parallel load.
	expect: { timeout: 15_000 },
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
		reuseExistingServer: !process.env.CI,
	},
	timeout: 60_000,
	testDir,
	reporter: [['html', { open: 'never' }]],
	use: {
		screenshot: 'only-on-failure',
		baseURL: LOCALHOST + '4173',
		serviceWorkers: 'allow',
	},
})
