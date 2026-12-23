<script lang="ts">
	import { untrack, type Component as SvelteComponent } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import * as dictionaryRepository from '#lib/adapters/dictionary/dictionaryRepository'
	import * as dictionarySchema from '#lib/adapters/dictionary/schema'
	import * as reactiveTables from '#lib/adapters/reading/reactiveTables'
	import * as readerRepository from '#lib/adapters/reading/readerRepository'
	import * as readingSchema from '#lib/adapters/reading/schema'
	import * as tinybaseTransaction from '#lib/adapters/store/tinybaseTransaction'
	import * as context from '#lib/app/context'
	import * as domain from '#lib/domain'
	import * as services from '#lib/services'
	import * as unitOfWork from '#lib/services/unitOfWork'

	const testReadingDefaults = {
		user: domain.User.reconstitute({ id: '1' }),
		languages: [
			new domain.Language({ code: 'es', name: 'Spanish' }),
			new domain.Language({ code: 'it', name: 'Italian' }),
		],
	}

	let {
		store = readingSchema.createReadingStoreWithSchema(),
		dictionaryStore = dictionarySchema.createDictionaryStoreWithSchema(),
		dictionaryRepository: providedDictionaryRepository,
		setup,
		component: Component,
	}: {
		store?: Store<reactiveTables.ReadingTinybaseSchema>
		dictionaryStore?: Store<reactiveTables.DictionaryTinybaseSchema>
		dictionaryRepository?: services.IDictionaryRepository
		setup?: (services: services.Services) => unknown
		component?: SvelteComponent
	} = $props()

	const ready = untrack(() => {
		readingSchema.seedDefaults(store, testReadingDefaults)
		const readers = readerRepository.createReaderRepository(
			store,
			reactiveTables.createReactiveReadingTables(store),
		)
		const dictionaries =
			providedDictionaryRepository ??
			dictionaryRepository.createDictionaryRepository(dictionaryStore)
		const uow = unitOfWork.createUnitOfWork({
			transaction: tinybaseTransaction.createTinybaseTransaction(store),
			readers,
		})
		const appServices = services.createServices({
			user: testReadingDefaults.user,
			uow,
			dictionaries,
		})
		context.setServices(appServices)
		return setup ? Promise.resolve(setup(appServices)) : undefined
	})
</script>

{#if ready}
	{#await ready}
		<p>Loading...</p>
	{:then}
		{#if Component}
			<Component />
		{/if}
	{:catch error}
		<p role="alert">{error instanceof Error ? error.message : String(error)}</p>
	{/await}
{:else if Component}
	<Component />
{/if}
