<script lang="ts">
	import './layout.css'
	import { Provider as TinyBaseProvider } from 'tinybase/ui-svelte'
	import type { WithSchemas } from 'tinybase/ui-svelte/with-schemas'
	import type { NoValuesSchema } from 'tinybase'
	import favicon from '#lib/assets/favicon.svg'
	import { resolve } from '$app/paths'
	import { browser } from '$app/env'
	import { store, type tablesSchema } from '#lib/adapters/db'
	import * as services from '#lib/services'
	import { uow } from '#lib/services/uow.svelte'

	const Provider = TinyBaseProvider as unknown as WithSchemas<
		[typeof tablesSchema, NoValuesSchema]
	>['Provider']

	let { children } = $props()

	uow.init()

	let knownWordsCount = $derived(services.getKnownWordsCount(uow))
	let difficultWordsCount = $derived(services.getDifficultWordsCount(uow))
</script>

<svelte:head><link rel="icon" href={favicon} /></svelte:head>

{#snippet app()}
	<div class="min-h-screen bg-base-100">
		<nav class="navbar z-100 bg-base-200">
			<div class="flex-1">
				<a href={resolve('/')} class="btn btn-ghost text-xl">Langonow</a>
			</div>
			<div class="navbar-end">
				<ul class="menu menu-horizontal px-1">
					<!-- <li><a href="/texts">Texts</a></li> -->
					<li>
						<details>
							<summary>Menu</summary>
							<ul class="rounded-t-none bg-base-200 p-2">
								<li><a href={resolve('/texts')}>Texts</a></li>
								<li><a href={resolve('/words')}>Words</a></li>
							</ul>
						</details>
					</li>
				</ul>
			</div>
			<div class="navbar-end">
				<ul>
					<li data-testid="known-words">Known Words: {await knownWordsCount}</li>
					<li data-testid="difficult-words">Difficult Words: {await difficultWordsCount}</li>
				</ul>
			</div>
		</nav>
		<main class="mx-auto max-w-lg p-4">
			{@render children()}
		</main>
	</div>
{/snippet}

{#if browser}
	<!-- TinyBase's ui-svelte components use client-only Svelte internals -->
	<Provider {store}>
		{@render app()}
	</Provider>
{:else}
	{@render app()}
{/if}
