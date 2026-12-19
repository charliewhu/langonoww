import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

async function goto(page: Page, url: string) {
	await page.goto(url)
	await page.waitForLoadState('networkidle')
}

async function cacheUrl(page: Page, url: string) {
	await goto(page, url)
}

const APP_URLS = ['/es/texts', '/es/texts/add', '/es/words']

Given('the application is loaded', async ({ page }) => {
	const serviceWorkerPromise = page.context().waitForEvent('serviceworker')
	await goto(page, '/')
	await serviceWorkerPromise
	for (const url of APP_URLS) {
		await cacheUrl(page, url)
	}
})

Given('I am offline', async ({ page }) => {
	await page.context().setOffline(true)
})

Given('I add content {string} {string}', async ({ page }, title: string, content: string) => {
	await goto(page, '/es/texts/add')
	await page.getByLabel('Title').fill(title)
	await page.getByLabel('Content').fill(content)
	await page.getByRole('button', { name: 'Create' }).click()
	await expect(page).toHaveURL(/\/es\/texts$/)
})

Then('{string} appears in the list', async ({ page }, title: string) => {
	await goto(page, '/es/texts')

	await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible()
})

When('I click {string}', async ({ page }, name: string) => {
	if (name === 'Complete') {
		await page.getByRole('button', { name, exact: true }).click()
		return
	}

	const target = page
		.getByRole('link', { name, exact: true })
		.or(page.getByRole('button', { name, exact: true }))
		.first()
	await target.waitFor()
	const isLink = await target.evaluate((element) => element.tagName === 'A')
	const currentUrl = page.url()
	await target.click()
	if (isLink && page.url() === currentUrl) {
		await page.waitForURL((url) => url.href !== currentUrl)
	}
})

When('I complete the text', async ({ page }) => {
	await page.getByRole('button', { name: 'Complete', exact: true }).click()
})

async function openMenu(page: Page) {
	const details = page.locator('details')
	if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
		await page.getByText('Menu').click()
	}
}

When('I open the texts list', async ({ page }) => {
	await openMenu(page)
	await page.getByRole('link', { name: 'Texts', exact: true }).click()
})

When('I open the words list', async ({ page }) => {
	await openMenu(page)
	await page.getByRole('link', { name: 'Words', exact: true }).click()
})

When('I reload', async ({ page }) => {
	await page.reload()
	await page.waitForLoadState('networkidle')
})

function wordButton(page: Page, word: string) {
	return page.getByRole('button', { name: word, exact: true })
}

function wordTooltip(page: Page, word: string) {
	return wordButton(page, word).locator('..').getByRole('tooltip')
}

When('I hover over the word {string}', async ({ page }, word: string) => {
	await wordButton(page, word).hover()
})

Then('the tooltip for {string} is visible', async ({ page }, word: string) => {
	const tooltip = wordTooltip(page, word)
	await expect(tooltip).toBeVisible()
	await expect(tooltip).toHaveCSS('opacity', '1')
})

Then('the tooltip for {string} shows {string}', async ({ page }, word: string, text: string) => {
	await expect(wordTooltip(page, word)).toContainText(text)
})

Then('{string} is visible', async ({ page }, content: string) => {
	for (const word of content.split(' ')) {
		await expect(page.getByText(word)).toBeVisible()
	}
})

Then('my known words is {int}', async ({ page }, count: number) => {
	await expect(page.getByTestId('known-words')).toContainText(String(count))
})

Then('my difficult words is {int}', async ({ page }, count: number) => {
	await expect(page.getByTestId('difficult-words')).toContainText(String(count))
})

Then('the {string} row shows a Completed badge dated today', async ({ page }, title: string) => {
	const row = page.getByRole('listitem').filter({ hasText: title })
	const today = await page.evaluate(() => new Date().toLocaleDateString())
	await expect(row).toContainText(`Completed · ${today}`)
})

Then('the word {string} shows {string}', async ({ page }, word: string, text: string) => {
	const row = page.getByTestId('word-row').filter({ hasText: `${word} - ` })
	await expect(row).toHaveText(text)
})

Then('the completion summary shows {int} newly known words', async ({ page }, count: number) => {
	await expect(page.getByTestId('summary-newly-known')).toHaveText(`${count} newly known`)
})

Then('the completion summary shows {int}% unfamiliar', async ({ page }, percentage: number) => {
	await expect(page.getByTestId('summary-unfamiliar')).toHaveText(`${percentage}% unfamiliar`)
})
