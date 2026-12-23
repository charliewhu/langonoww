import { defineConfig } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const LOCALHOST = 'http://localhost:'
const PORT = 4173
const E2E_DATABASE_PATH = 'db/e2e-sync.sqlite'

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
		command: `rm -f ${E2E_DATABASE_PATH} ${E2E_DATABASE_PATH}-wal ${E2E_DATABASE_PATH}-shm && pnpm build && SYNC_DATABASE_PATH=${E2E_DATABASE_PATH} PORT=${PORT} node build/productionEntry.js`,
		port: PORT,
		timeout: 120_000,
		reuseExistingServer: !process.env.CI,
	},
	timeout: 60_000,
	testDir,
	reporter: [['html', { open: 'never' }]],
	use: {
		screenshot: 'only-on-failure',
		baseURL: LOCALHOST + PORT,
		serviceWorkers: 'allow',
	},
})
