<script lang="ts">
	import { untrack, type Component as SvelteComponent } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import {
		createDictionaryStoreWithSchema,
		createStoreWithSchema,
		seedDefaults,
	} from '#lib/adapters/db'
	import type { DictionaryTinybaseSchema, TinybaseSchema } from '#lib/adapters/tinybase'
	import { appReadingDefaults } from '#lib/composition/defaults'
	import { createRuntime } from '#lib/runtime/runtime'
	import { setUow } from '#lib/runtime/context'
	import { setServices } from '#lib/composition/context'
	import { createServices, type IUnitOfWork, type Services } from '#lib/services'

	let {
		store = createStoreWithSchema(),
		dictionaryStore = createDictionaryStoreWithSchema(),
		setup,
		component: Component,
	}: {
		store?: Store<TinybaseSchema>
		dictionaryStore?: Store<DictionaryTinybaseSchema>
		setup?: (uow: IUnitOfWork, services: Services) => unknown
		component?: SvelteComponent
	} = $props()

	const ready = untrack(() => {
		seedDefaults(store, appReadingDefaults())
		const runtime = createRuntime(store, dictionaryStore)
		const services = createServices({ uow: runtime.uow, dictionaries: runtime.dictionaries })
		setUow(runtime.uow)
		setServices(services)
		return setup ? Promise.resolve(setup(runtime.uow, services)) : undefined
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
