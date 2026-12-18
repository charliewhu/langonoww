<script lang="ts">
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import type { Snippet } from 'svelte'
	import { languageScope } from '#lib/app/languageScope'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	let { children }: { children: Snippet } = $props()

	const uow = getUow()

	let scope = $derived(languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let readerId = $derived(scope.readerId)

	let knownWordsCount = $derived(services.getKnownWordsCount(uow, readerId))
	let difficultWordsCount = $derived(services.getDifficultWordsCount(uow, readerId))
</script>

<div class="min-h-screen bg-base-100">
	<nav class="navbar z-100 bg-base-200">
		<div class="flex-1">
			<a href={resolve('/[lang]/texts', { lang: languageCode })} class="btn btn-ghost text-xl">
				Langonow
			</a>
		</div>
		<div class="navbar-end">
			<ul class="menu menu-horizontal px-1">
				<!-- <li><a href={resolve('/[lang]/texts', { lang: languageCode })}>Texts</a></li> -->
				<li>
					<details>
						<summary>Menu</summary>
						<ul class="rounded-t-none bg-base-200 p-2">
							<li><a href={resolve('/[lang]/texts', { lang: languageCode })}>Texts</a></li>
							<li><a href={resolve('/[lang]/words', { lang: languageCode })}>Words</a></li>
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
