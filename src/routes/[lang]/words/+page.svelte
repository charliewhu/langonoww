<script lang="ts">
	import { page } from '$app/state'
	import { languageScope } from '#lib/app/languageScope'
	import { getServices } from '#lib/composition/context'

	const services = getServices()
	let scope = $derived(languageScope(page.params.lang))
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
