import { expect, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { createBdd, test as base } from 'playwright-bdd'
import { createProductionServer } from './productionServer'

type ProductionServer = Awaited<ReturnType<typeof createProductionServer>>

type SyncWorld = {
	browser: Browser
	freshContext?: BrowserContext
	freshPage?: Page
	production?: ProductionServer
	productionTab?: Page
	pageErrors?: string[]
}

export const test = base.extend<{ syncWorld: SyncWorld }>({
	syncWorld: async ({ browser }, use) => {
		const world: SyncWorld = { browser }
		await use(world)
		await world.production?.dispose().catch(() => {})
		await world.freshContext?.close().catch(() => {})
	},
})

const { Given, When, Then } = createBdd(test)

function freshPageFor(world: SyncWorld) {
	if (!world.freshPage) throw new Error('Fresh browser has not been opened')
	return world.freshPage
}

async function waitForSyncStatus(page: Page, label: string) {
	await expect(page.getByTestId('sync-status')).toHaveText(label)
}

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

When('I am online', async ({ page }) => {
	await page.context().setOffline(false)
})

Then('the sync status is {string}', async ({ page }, label: string) => {
	await waitForSyncStatus(page, label)
})

When('I open a fresh browser as the same Reader', async ({ page, syncWorld }) => {
	const origin = new URL(page.url()).origin
	const userId = await page.evaluate(() => localStorage.getItem('langonoww.user'))
	if (!userId) throw new Error('Expected the current User id in local storage')
	const freshContext = await syncWorld.browser.newContext({
		baseURL: origin,
		serviceWorkers: 'allow',
	})
	syncWorld.freshContext = freshContext
	await freshContext.addInitScript(
		({ key, id }) => {
			localStorage.setItem(key, id)
		},
		{ key: 'langonoww.user', id: userId },
	)
	const freshPage = await freshContext.newPage()
	syncWorld.freshPage = freshPage
	await freshPage.goto('/es/texts', { waitUntil: 'domcontentloaded' })
	await waitForApp(freshPage)
})

Then('the fresh browser shows {string}', async ({ syncWorld }, title: string) => {
	const freshPage = freshPageFor(syncWorld)
	await expect(freshPage.getByRole('listitem').filter({ hasText: title })).toBeVisible()
})

Then('the fresh browser shows {int} known Words', async ({ syncWorld }, count: number) => {
	const freshPage = freshPageFor(syncWorld)
	await expect(freshPage.getByTestId('known-words')).toHaveText(`Known Words: ${count}`)
})

Then('the fresh browser shows at least {int} known Words', async ({ syncWorld }, count: number) => {
	const freshPage = freshPageFor(syncWorld)
	await expect
		.poll(async () => {
			const text = await freshPage.getByTestId('known-words').textContent()
			return Number(text?.match(/\d+/)?.[0] ?? 0)
		})
		.toBeGreaterThanOrEqual(count)
})

When('I reload the fresh browser', async ({ syncWorld }) => {
	const freshPage = freshPageFor(syncWorld)
	await freshPage.reload({ waitUntil: 'domcontentloaded' })
	await waitForApp(freshPage)
})

Then('the sync status in the fresh browser is {string}', async ({ syncWorld }, label: string) => {
	await waitForSyncStatus(freshPageFor(syncWorld), label)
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

function productionFor(world: SyncWorld) {
	if (!world.production) throw new Error('Production server has not been started')
	return world.production
}

Given('the production server is running with a fresh database', async ({ syncWorld }) => {
	syncWorld.production ??= await createProductionServer()
	await syncWorld.production.start()
})

When('I open the production app', async ({ page, syncWorld }) => {
	const production = productionFor(syncWorld)
	syncWorld.pageErrors = []
	page.on('pageerror', (error) => syncWorld.pageErrors?.push(error.message))
	await goto(page, `${production.url}/es/texts`)
	await page.evaluate(async () => {
		await navigator.serviceWorker.ready
	})
	await page.waitForFunction(() => navigator.serviceWorker.controller !== null)
})

When('I stop the production server', async ({ syncWorld }) => {
	await productionFor(syncWorld).stop()
})

When('I restart the production server', async ({ syncWorld }) => {
	await productionFor(syncWorld).restart()
})

When('I visit {string}', async ({ page, syncWorld }, path: string) => {
	await goto(page, `${productionFor(syncWorld).url}${path}`)
})

Then('the Words page is visible', async ({ page }) => {
	await expect(page.getByRole('heading', { name: 'Words', exact: true })).toBeVisible()
})

When(
	'I open a new tab at {string} while the server is stopped',
	async ({ context, syncWorld }, path: string) => {
		const tab = await context.newPage()
		tab.on('pageerror', (error) => syncWorld.pageErrors?.push(error.message))
		syncWorld.productionTab = tab
		await goto(tab, `${productionFor(syncWorld).url}${path}`)
	},
)

Then('the new tab shows {string}', async ({ syncWorld }, title: string) => {
	if (!syncWorld.productionTab) throw new Error('Production new tab has not been opened')
	await expect(
		syncWorld.productionTab.getByRole('listitem').filter({ hasText: title }),
	).toBeVisible()
})

Then('no application errors occurred', async ({ syncWorld }) => {
	expect(syncWorld.pageErrors ?? []).toEqual([])
})
