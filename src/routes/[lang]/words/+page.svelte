<script lang="ts">
	import { page } from '$app/state'
	import { DEFAULT_USER_ID, readerIdFor } from '#lib/domain'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let lang = $derived(page.params.lang!)
	let readerId = $derived(readerIdFor(DEFAULT_USER_ID, lang))
	let words = $derived(await services.getWords(uow, readerId))
</script>

<div>
	{#each words as word (word.id)}
		<p data-testid="word-row">
			{`${word.name} - ${word.status} - seen ${word.seenCount === 1 ? '1 time' : `${word.seenCount} times`}`}
		</p>
	{/each}
</div>
