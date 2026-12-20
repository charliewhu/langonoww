<script lang="ts">
	import { untrack, type Component as SvelteComponent } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import {
		createDictionaryStoreWithSchema,
		createStoreWithSchema,
		seedDefaults,
	} from '#lib/adapters/db'
	import { TinybaseDictionaryRepository } from '#lib/adapters/dictionaryRepository'
	import { TinybaseRepository } from '#lib/adapters/repository'
	import { createReactiveReadingTables } from '#lib/adapters/tinybase'
	import type { DictionaryTinybaseSchema, TinybaseSchema } from '#lib/adapters/tinybase'
	import { createUow } from '#lib/adapters/uow'
	import { setServices } from '#lib/composition/context'
	import { appReadingDefaults } from '#lib/composition/defaults'
	import { createServices, type IDictionaryRepository, type Services } from '#lib/services'

	let {
		store = createStoreWithSchema(),
		dictionaryStore = createDictionaryStoreWithSchema(),
		dictionaryRepository,
		setup,
		component: Component,
	}: {
		store?: Store<TinybaseSchema>
		dictionaryStore?: Store<DictionaryTinybaseSchema>
		dictionaryRepository?: IDictionaryRepository
		setup?: (services: Services) => unknown
		component?: SvelteComponent
	} = $props()

	const ready = untrack(() => {
		seedDefaults(store, appReadingDefaults())
		const readers = new TinybaseRepository(store, createReactiveReadingTables(store))
		const dictionaries = dictionaryRepository ?? new TinybaseDictionaryRepository(dictionaryStore)
		const uow = createUow({ store, readers })
		const services = createServices({ uow, dictionaries })
		setServices(services)
		return setup ? Promise.resolve(setup(services)) : undefined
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
