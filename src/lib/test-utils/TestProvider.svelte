<script lang="ts">
	import type { Component as SvelteComponent } from 'svelte'
	import { Provider } from '#lib/adapters/tinybase'
	import { store } from '#lib/adapters/db'
	import { uow } from '#lib/services/uow.svelte'

	let { component: Component }: { component?: SvelteComponent } = $props()

	uow.init()
</script>

<Provider {store}>
	{#if Component}
		<Component />
	{/if}
</Provider>
