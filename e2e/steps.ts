import { expect, type Page } from '@playwright/test'
import { createBdd } from 'playwright-bdd'

const { Given, When, Then } = createBdd()

const lastCompletionSummaryUrls = new WeakMap<Page, string>()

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

async function seedLegacyDatabase(page: Page, tables: Record<string, Record<string, unknown>>) {
	await page.route('**/__seed__', (route) =>
		route.fulfill({
			contentType: 'text/html',
			body: '<!doctype html><title>seed</title>',
		}),
	)
	await goto(page, '/__seed__')

	await page.evaluate(async (seedTables) => {
		await new Promise<void>((resolve, reject) => {
			const request = indexedDB.open('langonoww', 3)
			request.onupgradeneeded = () => {
				for (const name of ['t', 'v', 'm']) {
					if (!request.result.objectStoreNames.contains(name)) {
						request.result.createObjectStore(name, { keyPath: 'k' })
					}
				}
			}
			request.onerror = () => reject(request.error)
			request.onsuccess = () => {
				const db = request.result
				const tx = db.transaction(['t', 'v'], 'readwrite')
				const store = tx.objectStore('t')
				for (const [tableName, rows] of Object.entries(seedTables)) {
					store.put({ k: tableName, v: rows })
				}
				tx.oncomplete = () => {
					db.close()
					resolve()
				}
				tx.onerror = () => reject(tx.error)
			}
		})
	}, tables)

	await page.unroute('**/__seed__')
}

Given('the application has saved data from an earlier version', async ({ page }) => {
	await seedLegacyDatabase(page, {
		readers: { '0': { id: '1' } },
		texts: {
			'legacy-text': {
				reader: '1',
				title: 'legacy title',
				content: 'legacy content',
			},
		},
		words: {
			'legacy-word': { reader: '1', name: 'legacy', status: 'known' },
		},
		text_words: {},
	})
})

Given('the application has saved completed data from an earlier version', async ({ page }) => {
	const now = Date.now()
	await seedLegacyDatabase(page, {
		readers: { '0': { id: '1' } },
		texts: {
			'legacy-completed': {
				reader: '1',
				title: 'legacy completed',
				content: 'hola amigo',
				firstCompletedAt: now,
				lastCompletedAt: now,
				completionCount: 1,
				lastNewlyKnownWordIds: JSON.stringify(['legacy-hola']),
			},
		},
		words: {
			'legacy-hola': { reader: '1', name: 'hola', status: 'known', seen: 4 },
			'legacy-amigo': { reader: '1', name: 'amigo', status: 'difficult', seen: 3 },
		},
		text_words: {
			'legacy-tw-1': {
				text: 'legacy-completed',
				word: 'legacy-hola',
				name: 'hola',
				order: 0,
			},
			'legacy-tw-2': {
				text: 'legacy-completed',
				word: 'legacy-amigo',
				name: 'amigo',
				order: 1,
			},
		},
	})
})

Given('I am offline', async ({ page }) => {
	await page.context().setOffline(true)
})

Given('I add content {string} {string}', async ({ page }, arg: string, arg1: string) => {
	// Step: Given I add content 'hola' 'hola amigo como estas'
	// From: e2e/sample.feature:31:3
	await goto(page, '/es/texts/add')
	await page.getByLabel('Title').fill(arg)
	await page.getByLabel('Content').fill(arg1)
	await page.getByRole('button', { name: 'Create' }).click()
	await expect(page).toHaveURL(/\/es\/texts$/)
})

When('I navigate to {string}', async ({ page }, arg: string) => {
	await goto(page, arg)
})

When('I click the {string} button', async ({ page }, buttonText: string) => {
	await page.getByRole('button', { name: buttonText }).click()
})

Then('{string} appears in the list', async ({ page }, arg) => {
	// Step: Then the 'hola' and 'adios' appear in the document list
	await goto(page, '/es/texts')

	const word = page.getByText(arg, { exact: false })
	await expect(word).toBeVisible()
})

When('I click {string}', async ({ page }, arg: string) => {
	// Step: And when I click 'hola'
	if (arg === 'Complete') {
		await page.getByRole('button', { name: arg }).click()
		return
	}

	const target = page
		.getByRole('link', { name: arg, exact: true })
		.or(page.getByRole('button', { name: arg, exact: true }))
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
	// Step: When I complete the text
	await page.getByRole('button', { name: 'Complete' }).click()
})

async function openMenu(page: Page) {
	const details = page.locator('details')
	if (!(await details.evaluate((element) => (element as HTMLDetailsElement).open))) {
		await page.getByText('Menu').click()
	}
}

When('I open the texts list', async ({ page }) => {
	await openMenu(page)
	await page.getByRole('link', { name: 'Texts' }).click()
})

When('I click the link {string}', async ({ page }, linkText: string) => {
	await page.getByRole('link', { name: linkText, exact: true }).click()
})

When('I open the words list', async ({ page }) => {
	await openMenu(page)
	await page.getByRole('link', { name: 'Words' }).click()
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

When('I focus the word {string} with the keyboard', async ({ page }, word: string) => {
	await page.evaluate(() => {
		const active = document.activeElement
		if (active instanceof HTMLElement) active.blur()
	})
	let focused = false
	for (let attempt = 0; attempt < 30; attempt += 1) {
		await page.keyboard.press('Tab')
		const activeText = await page.evaluate(() => document.activeElement?.textContent?.trim())
		if (activeText === word) {
			focused = true
			break
		}
	}
	expect(focused).toBe(true)
})

Then('the tooltip for {string} is visible', async ({ page }, word: string) => {
	const tooltip = wordTooltip(page, word)
	await expect(tooltip).toBeVisible()
	await expect(tooltip).toHaveCSS('opacity', '1')
})

Then('the tooltip for {string} shows {string}', async ({ page }, word: string, text: string) => {
	await expect(wordTooltip(page, word)).toContainText(text)
})

Then(
	'the tooltip for {string} lists {string} before {string}',
	async ({ page }, word: string, first: string, second: string) => {
		const content = await wordTooltip(page, word).textContent()
		expect(content).not.toBeNull()
		const firstIndex = content!.indexOf(first)
		const secondIndex = content!.indexOf(second)
		expect(firstIndex).toBeGreaterThanOrEqual(0)
		expect(secondIndex).toBeGreaterThanOrEqual(0)
		expect(firstIndex).toBeLessThan(secondIndex)
	},
)

When('I directly visit the completion summary', async ({ page }) => {
	const url = lastCompletionSummaryUrls.get(page)
	if (!url) throw new Error('No completion summary has been visited yet')
	await goto(page, url)
})

When('I directly visit the completion summary for the current text', async ({ page }) => {
	await goto(page, `${page.url().replace(/\/$/, '')}/completed`)
})

Then('I am on the add text page', async ({ page }) => {
	await expect(page).toHaveURL(/\/es\/texts\/add$/)
	await expect(page.getByRole('heading', { name: 'Add Text' })).toBeVisible()
})

Then('I am on the words list', async ({ page }) => {
	await expect(page).toHaveURL(/\/es\/words$/)
	await expect(page.getByRole('heading', { name: 'Words' })).toBeVisible()
})

Then('the link {string} is visible', async ({ page }, linkText: string) => {
	await expect(page.getByRole('link', { name: linkText, exact: true })).toBeVisible()
})

Then('the heading {string} is visible', async ({ page }, heading: string) => {
	await expect(page.getByRole('heading', { name: heading })).toBeVisible()
})

Then('the not found page is shown', async ({ page }) => {
	await expect(page.getByRole('heading', { name: 'Not found' })).toBeVisible()
	await expect(page.getByText('This page or Language is not available.')).toBeVisible()
})

When('I visit the legacy version of the current page', async ({ page }) => {
	const legacyUrl = page.url().replace('/es/', '/')
	await goto(page, legacyUrl)
})

Then('{string} is visible', async ({ page }, arg: string) => {
	// Step: Then 'hola amigo como estas' is visible
	// split text to avoid playwright caring about spaces etc
	const wordList = arg.split(' ')
	for (const word of wordList) {
		const text = page.getByText(word)
		await expect(text).toBeVisible()
	}
})

Then('my known words is {int}', async ({ page }, arg: number) => {
	// Step: Then my known words is 0
	const knownWords = page.getByTestId('known-words')
	await expect(knownWords).toContainText(String(arg))
})

Then('my difficult words is {int}', async ({ page }, arg: number) => {
	// Step: Then my difficult words is 0
	const words = page.getByTestId('difficult-words')
	await expect(words).toContainText(String(arg))
})

Then('the {string} row shows {string}', async ({ page }, title: string, stat: string) => {
	const row = page.getByRole('listitem').filter({ hasText: title })
	await expect(row).toContainText(stat)
})

Then('the {string} row shows a Completed badge dated today', async ({ page }, title: string) => {
	const row = page.getByRole('listitem').filter({ hasText: title })
	const today = await page.evaluate(() => new Date().toLocaleDateString())
	await expect(row).toContainText(`Completed · ${today}`)
})

Then('the {string} row is not marked Completed', async ({ page }, title: string) => {
	const row = page.getByRole('listitem').filter({ hasText: title })
	await expect(row).not.toContainText('Completed')
})

Then('the {string} button is visible', async ({ page }, buttonText: string) => {
	await expect(page.getByRole('button', { name: buttonText })).toBeVisible()
})

Then('the stat {string} is shown', async ({ page }, stat: string) => {
	await expect(page.getByTestId('text-stats')).toHaveText(stat)
})

Then('the word {string} shows {string}', async ({ page }, word: string, text: string) => {
	const row = page.getByTestId('word-row').filter({ hasText: `${word} - ` })
	await expect(row).toHaveText(text)
})

Then(
	'the words list contains only {string} and {string}',
	async ({ page }, first: string, second: string) => {
		const rows = page.getByTestId('word-row')
		await expect(rows).toHaveCount(2)
		const texts = await rows.allTextContents()
		const names = texts.map((text) => text.split(' - ')[0]).sort()
		expect(names).toEqual([first, second].sort())
	},
)

Then('I am on the completion summary for the text', async ({ page }) => {
	await expect(page).toHaveURL(/\/es\/texts\/[^/]+\/completed$/)
	lastCompletionSummaryUrls.set(page, page.url())
})

Then('I am on the text page', async ({ page }) => {
	await expect(page).toHaveURL(/\/es\/texts\/[^/]+$/)
})

Then('I am on the texts list', async ({ page }) => {
	await expect(page).toHaveURL(/\/es\/texts$/)
})

Then('the completion summary shows {int} newly known words', async ({ page }, count: number) => {
	await expect(page.getByTestId('summary-newly-known')).toHaveText(`${count} newly known`)
})

Then(
	'the completion summary shows {int} difficult words remaining',
	async ({ page }, count: number) => {
		await expect(page.getByTestId('summary-remaining-difficult')).toHaveText(
			`${count} difficult remaining`,
		)
	},
)

Then('the completion summary shows {int}% unfamiliar', async ({ page }, percentage: number) => {
	await expect(page.getByTestId('summary-unfamiliar')).toHaveText(`${percentage}% unfamiliar`)
})

Then('the completion summary lists newly known words {string}', async ({ page }, words: string) => {
	const expected = words
		.split(',')
		.map((word) => word.trim())
		.filter(Boolean)
	await expect(page.getByTestId('newly-known-word')).toHaveText(expected)
})

Then('the completion summary lists no newly known words', async ({ page }) => {
	await expect(page.getByTestId('newly-known-word')).toHaveCount(0)
})

Then('the completion summary shows the text has not been completed yet', async ({ page }) => {
	await expect(page.getByText('This text has not been completed yet.')).toBeVisible()
})
