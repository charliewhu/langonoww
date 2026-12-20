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
	await page.getByRole('link', { name, exact: true }).click()
}

async function openTextsList(page: Page) {
	const addTextLink = page.getByRole('link', { name: 'Add Text', exact: true })
	if (!(await addTextLink.isVisible())) {
		await openMenu(page)
		await clickLink(page, 'Texts')
	}
	await expect(addTextLink).toBeVisible()
}

const APP_URLS = ['/es/texts', '/es/texts/add', '/es/words']

Given('the application is loaded', async ({ page }) => {
	await goto(page, '/')
	// Prime the offline app shell: wait until the service worker can serve routes, then visit each one.
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready
	})
	for (const url of APP_URLS) {
		await goto(page, url)
	}
})

Given('I am offline', async ({ page }) => {
	await page.context().setOffline(true)
})

Given('I add content {string} {string}', async ({ page }, title: string, content: string) => {
	await openTextsList(page)
	await clickLink(page, 'Add Text')
	await page.getByLabel('Title').fill(title)
	await page.getByLabel('Content').fill(content)
	await page.getByRole('button', { name: 'Create' }).click()
	await expect(page.getByRole('link', { name: title, exact: true })).toBeVisible()
})

Then('{string} appears in the list', async ({ page }, title: string) => {
	await openTextsList(page)

	await expect(page.getByRole('listitem').filter({ hasText: title })).toBeVisible()
})

When('I click the link {string}', async ({ page }, name: string) => {
	await clickLink(page, name)
})

When('I click the word {string}', async ({ page }, word: string) => {
	await wordButton(page, word).click()
})

When('I complete the text', async ({ page }) => {
	await page.getByRole('button', { name: 'Complete', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Text completed' })).toBeVisible()
})

async function openMenu(page: Page) {
	const menu = page.getByLabel('Menu', { exact: true })
	const textsLink = page.getByRole('link', { name: 'Texts', exact: true })
	if (!(await textsLink.isVisible())) {
		await menu.click()
	}
	await expect(textsLink).toBeVisible()
}

When('I open the texts list', async ({ page }) => {
	await openTextsList(page)
})

When('I switch Language to {string}', async ({ page }, languageName: string) => {
	await page.getByRole('button', { name: /^Language: / }).click()
	await page.getByRole('link', { name: languageName, exact: true }).click()
	await expect(page.getByRole('button', { name: `Language: ${languageName}` })).toBeVisible()
})

Then('the current Language is {string}', async ({ page }, languageName: string) => {
	await expect(page.getByRole('button', { name: `Language: ${languageName}` })).toBeVisible()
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
