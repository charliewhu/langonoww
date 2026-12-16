<script lang="ts">
	import type { Component as SvelteComponent } from 'svelte'
	import { Provider as TinyBaseProvider } from 'tinybase/ui-svelte'
	import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
	import type { NoValuesSchema } from 'tinybase'
	import { store, type tablesSchema } from '#lib/adapters/db'
	import { uow } from '#lib/services/uow.svelte'

	const Provider = TinyBaseProvider as unknown as WithSchemas<
		[typeof tablesSchema, NoValuesSchema]
	>['Provider']

	let { component: Component }: { component?: SvelteComponent } = $props()

	uow.init()
</script>

<Provider {store}>
	{#if Component}
		<Component />
	{/if}
</Provider>
