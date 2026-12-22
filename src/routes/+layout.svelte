<script lang="ts">
	import './layout.css'
	import favicon from '#lib/assets/favicon.svg'
	import * as bootstrap from '#lib/app/bootstrap'
	import ServicesProvider from '#lib/app/ServicesProvider.svelte'
	import AppShell from './AppShell.svelte'
	import * as languages from './languages'

	let { children } = $props()

	const bootstrapPromise = bootstrap.bootstrap({
		user: languages.DEFAULT_USER,
		languages: languages.supportedLanguages(),
	})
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
