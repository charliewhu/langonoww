import type * as domain from '#lib/domain'
import * as catalogue from '#lib/catalogue/languages'
import * as dictionarySeed from '#lib/adapters/dictionary/seed'
import * as adapterUnitOfWork from '#lib/adapters/unitOfWork'
import * as dictionarySchema from '#lib/adapters/dictionary/schema'
import * as lazyDictionaryRepository from '#lib/adapters/dictionary/lazyDictionaryRepository'
import * as readerRepository from '#lib/adapters/reading/readerRepository'
import * as reactiveTables from '#lib/adapters/reading/reactiveTables'
import * as readingSchema from '#lib/adapters/reading/schema'
import * as syncController from '#lib/adapters/sync/controller'
import * as services from '#lib/services'
import type { ISyncStatus } from '#lib/services/ports'

export interface BootstrapSyncOptions extends Omit<
	syncController.SyncControllerOptions,
	'store' | 'userId'
> {
	createController?: (
		options: syncController.SyncControllerOptions,
	) => syncController.SyncController
}

export interface BootstrapOptions {
	user: domain.User
	readingDatabaseName?: string
	dictionaryDatabaseNameFor?: (languageCode: string) => string
	dictionarySeeds?: readonly dictionarySchema.DictionarySeedSpec[]
	sync?: false | BootstrapSyncOptions
}

function createSyncStatusBridge() {
	let source: ISyncStatus = services.createStaticSyncStatus('offline')
	let unsubscribeSource: (() => void) | undefined
	const listeners = new Set<() => void>()

	function notify() {
		for (const listener of [...listeners]) listener()
	}

	return {
		status: {
			getStatus: () => source.getStatus(),
			subscribe(listener: () => void) {
				listeners.add(listener)
				return () => {
					listeners.delete(listener)
				}
			},
		} satisfies ISyncStatus,
		bind(next: ISyncStatus) {
			unsubscribeSource?.()
			source = next
			unsubscribeSource = next.subscribe(notify)
			notify()
		},
		fail() {
			unsubscribeSource?.()
			unsubscribeSource = undefined
			source = services.createStaticSyncStatus('error')
			notify()
		},
	}
}

export async function bootstrap({
	user,
	readingDatabaseName,
	dictionaryDatabaseNameFor,
	dictionarySeeds,
	sync,
}: BootstrapOptions) {
	const seedSpecs =
		dictionarySeeds ??
		catalogue.supportedLanguageEntries().map((entry) => ({
			language: entry.code,
			version: entry.seedVersion,
			loadSeed: () => dictionarySeed.loadDictionarySeed(entry.code),
		}))

	const connection =
		readingDatabaseName === undefined
			? await readingSchema.openReadingStore()
			: await readingSchema.openReadingStoreAtDatabase(readingDatabaseName)
	const { store } = connection
	const readers = readerRepository.createReaderRepository(
		store,
		reactiveTables.createReactiveReadingTables(store),
	)
	const dictionaries = lazyDictionaryRepository.createLazyDictionaryRepository(async (language) => {
		const spec = seedSpecs.find((seedSpec) => seedSpec.language === language.code)
		if (!spec) {
			throw new Error(`Missing dictionary seed configuration for language: ${language.code}`)
		}
		const databaseName = dictionaryDatabaseNameFor?.(language.code)
		const { store: dictionaryStore } = await dictionarySchema.openDictionaryStore({
			databaseName,
			seed: spec,
		})
		return dictionaryStore
	})
	const currentUow = adapterUnitOfWork.createUnitOfWork({ connection, readers })
	const syncStatus = createSyncStatusBridge()
	let controller: syncController.SyncController | undefined

	if (sync !== false) {
		const { createController = syncController.createSyncController, ...controllerOptions } =
			sync ?? {}
		try {
			controller = createController({
				...controllerOptions,
				store: store as unknown as syncController.SyncControllerOptions['store'],
				userId: user.id,
			})
			syncStatus.bind(controller)
		} catch {
			syncStatus.fail()
			controller = undefined
		}
	}

	const service = services.createServices({
		user,
		uow: currentUow,
		dictionaries,
		sync: syncStatus.status,
	})

	if (controller) {
		const activeController = controller
		let failed = false
		const failController = () => {
			if (failed) return
			failed = true
			syncStatus.fail()
			try {
				void Promise.resolve(activeController.destroy()).catch(() => {})
			} catch {
				// Sync teardown failures must never affect the app.
			}
		}
		try {
			const starting = activeController.start() as unknown
			if (
				starting !== null &&
				typeof starting === 'object' &&
				typeof (starting as PromiseLike<unknown>).then === 'function'
			) {
				void Promise.resolve(starting).catch(failController)
			}
		} catch {
			failController()
		}
	}

	return { services: service }
}
