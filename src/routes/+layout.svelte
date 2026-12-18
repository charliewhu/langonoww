<script lang="ts">
	import './layout.css'
	import favicon from '#lib/assets/favicon.svg'
	import { openPersistedStore } from '#lib/adapters/db'
	import AppShell from '#lib/app/AppShell.svelte'
	import RuntimeProvider from '#lib/runtime/RuntimeProvider.svelte'

	let { children } = $props()

	const storePromise = openPersistedStore()
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

{#await storePromise}
	<p class="p-4 text-center text-base-content/50">Loading...</p>
{:then { store, dictionaryStore, persist }}
	<RuntimeProvider {store} {dictionaryStore} {persist}>
		<AppShell>
			{@render children()}
		</AppShell>
	</RuntimeProvider>
{:catch error}
	<p class="p-4 text-center text-error">Could not load your data: {error.message}</p>
{/await}
