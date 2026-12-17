import { expect, test } from '@playwright/test'

test('home page redirects to the Spanish texts list', async ({ page }) => {
	await page.goto('/')
	await expect(page).toHaveURL(/\/es\/texts$/)
	await expect(page.getByRole('link', { name: 'Add Text' })).toBeVisible()
})
