<script lang="ts">
	import './layout.css'
	import favicon from '#lib/assets/favicon.svg'
	import AppShell from '#lib/app/AppShell.svelte'
	import { bootstrap } from '#lib/composition/bootstrap'
	import ServicesProvider from '#lib/composition/ServicesProvider.svelte'

	let { children } = $props()

	const bootstrapPromise = bootstrap()
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

{#await bootstrapPromise}
	<p class="p-4 text-center text-base-content/50">Loading...</p>
{:then { services, uow }}
	<ServicesProvider {services} {uow}>
		<AppShell>
			{@render children()}
		</AppShell>
	</ServicesProvider>
{:catch error}
	<p class="p-4 text-center text-error">Could not load your data: {error.message}</p>
{/await}
