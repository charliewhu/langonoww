import { page } from 'vitest/browser'
import { describe, expect, it } from 'vitest'
import { render } from 'vitest-browser-svelte'
import Page from './+page.svelte'
import TestProvider from '#lib/test-utils/TestProvider.svelte'

describe('/+page.svelte', () => {
	it('should render h1', async () => {
		render(TestProvider, { props: { component: Page } })

		const heading = page.getByRole('heading', { level: 1 })
		await expect.element(heading).toBeInTheDocument()
	})
})
