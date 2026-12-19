<script lang="ts">
	import { page } from '$app/state'
	import * as languageScope from '#lib/app/languageScope'
	import * as context from '#lib/composition/context'

	const services = context.getServices()
	let scope = $derived(languageScope.languageScope(page.params.lang))
	let readerId = $derived(scope.readerId)
	let reader = $derived(services.reader.getReader(readerId))
	let words = $derived(await services.word.getWords(readerId))
</script>

<h1 class="mb-4 text-3xl font-bold">Words</h1>

{#if !reader}
	<p>Loading...</p>
{:else}
	<div>
		{#each words as word (word.id)}
			<p data-testid="word-row">
				{`${word.name} - ${word.status} - seen ${word.seenCount === 1 ? '1 time' : `${word.seenCount} times`}`}
			</p>
		{/each}
	</div>
{/if}
