<script lang="ts">
	import { resolve } from '$app/paths'
	import type { Snippet } from 'svelte'
	import { DEFAULT_READER_ID } from '#lib/domain'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	let { children }: { children: Snippet } = $props()

	const uow = getUow()

	let knownWordsCount = $derived(services.getKnownWordsCount(uow, DEFAULT_READER_ID))
	let difficultWordsCount = $derived(services.getDifficultWordsCount(uow, DEFAULT_READER_ID))
</script>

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
