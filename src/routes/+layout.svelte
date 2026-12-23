<script lang="ts">
	import './layout.css'
	import favicon from '#lib/assets/favicon.svg'
	import * as bootstrap from '#lib/app/bootstrap'
	import * as session from '#lib/app/session'
	import ServicesProvider from '#lib/app/ServicesProvider.svelte'
	import AppShell from './AppShell.svelte'

	let { children } = $props()

	const bootstrapPromise = session
		.resolveCurrentUser()
		.then((user) => bootstrap.bootstrap({ user }))
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

{#await bootstrapPromise}
	<p class="p-4 text-center text-base-content/50">Loading...</p>
{:then { services }}
	<ServicesProvider {services}>
		<AppShell>
			{@render children()}
		</AppShell>
	</ServicesProvider>
{:catch error}
	<p class="p-4 text-center text-error">Could not load your data: {error.message}</p>
{/await}
