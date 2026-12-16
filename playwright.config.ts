import { defineConfig } from '@playwright/test'
import { defineBddConfig } from 'playwright-bdd'

const LOCALHOST = 'http://localhost:'

const testDir = defineBddConfig({
	features: 'e2e/*.feature',
	steps: 'e2e/steps.ts',
})

export default defineConfig({
	webServer: {
		command: 'pnpm build && pnpm preview',
		port: 4173,
		reuseExistingServer: !process.env.CI,
	},
	timeout: 10_000,
	testDir,
	reporter: [['html', { open: 'never' }]],
	use: {
		screenshot: 'only-on-failure',
		baseURL: LOCALHOST + '4173',
		serviceWorkers: 'allow',
	},
})
