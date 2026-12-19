import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

async function waitForApp(page: Page) {
	await expect(page.getByRole('link', { name: 'Langonow' })).toBeVisible()
}

async function goto(page: Page, url: string) {
	await page.goto(url, { waitUntil: 'domcontentloaded' })
	await waitForApp(page)
}

async function clickLink(page: Page, name: string) {
	const link = page.getByRole('link', { name, exact: true })
	const href = await link.getAttribute('href')
	await link.click()
	if (href) {
		const target = new URL(href, page.url())
		await page.waitForURL((url) => url.pathname === target.pathname)
	}
}

const APP_URLS = ['/es/texts', '/es/texts/add', '/es/words']

Given('the application is loaded', async ({ page }) => {
	await goto(page, '/')
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready
	})
	for (const url of APP_URLS) {
		await goto(page, url)
		await expect
			.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
			.toBe(true)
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
	await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()
})

Then('{string} appears in the list', async ({ page }, title: string) => {
	await goto(page, '/es/texts')

	await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible()
})

When('I click the link {string}', async ({ page }, name: string) => {
	await clickLink(page, name)
})

const nextWordStatus = {
	unknown: 'known',
	known: 'difficult',
	difficult: 'unknown',
}
type WordStatus = keyof typeof nextWordStatus

function nextStatus(word: string, tooltipText: string | null) {
	const currentStatus = tooltipText?.match(/Word status: (\w+)/)?.[1]
	if (!currentStatus || !(currentStatus in nextWordStatus)) {
		throw new Error(`Word status not found for ${word}`)
	}
	return nextWordStatus[currentStatus as WordStatus]
}

When('I click the word {string}', async ({ page }, word: string) => {
	const tooltip = wordTooltip(page, word)
	const expectedStatus = nextStatus(word, await tooltip.textContent())
	await wordButton(page, word).click()
	await expect(tooltip).toContainText(`Word status: ${expectedStatus}`)
})

When('I complete the text', async ({ page }) => {
	await page.getByRole('button', { name: 'Complete', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Text completed' })).toBeVisible()
})

async function openMenu(page: Page) {
	const details = page.locator('details')
	if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
		await details.locator('summary').click()
	}
	await expect(details).toHaveAttribute('open', '')
}

When('I open the texts list', async ({ page }) => {
	await openMenu(page)
	await expect(page.getByRole('link', { name: 'Texts', exact: true })).toBeVisible()
	await clickLink(page, 'Texts')
})

When('I open the words list', async ({ page }) => {
	await openMenu(page)
	await expect(page.getByRole('link', { name: 'Words', exact: true })).toBeVisible()
	await clickLink(page, 'Words')
})

When('I reload', async ({ page }) => {
	await page.reload({ waitUntil: 'domcontentloaded' })
	await waitForApp(page)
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
	await expect(page.getByTestId('known-words')).toHaveText(`Known Words: ${count}`)
})

Then('my difficult words is {int}', async ({ page }, count: number) => {
	await expect(page.getByTestId('difficult-words')).toHaveText(`Difficult Words: ${count}`)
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
