<script lang="ts">
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { languageScope } from '#lib/app/languageScope'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let scope = $derived(languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let id = $derived(page.params.id!)
	let readerId = $derived(scope.readerId)

	let text = $derived(await services.getText(uow, readerId, id))
	let summary = $derived(
		text?.completed ? await services.getTextCompletionSummary(uow, readerId, id) : undefined,
	)
</script>

<div class="mb-4 flex gap-4">
	<a
		href={resolve('/[lang]/texts/[id]', { lang: languageCode, id })}
		class="link text-base-content/50 link-hover"
	>
		Back to text
	</a>
	<a
		href={resolve('/[lang]/texts', { lang: languageCode })}
		class="link text-base-content/50 link-hover"
	>
		Back to texts
	</a>
</div>

{#if !text}
	<p>Text not found.</p>
{:else if !summary}
	<h1 class="mb-2 text-3xl font-bold">Text not completed yet</h1>
	<p class="mb-4 text-base-content/60">{text.title}</p>
	<p>This text has not been completed yet.</p>
{:else}
	<h1 class="mb-2 text-3xl font-bold">Text completed</h1>
	<p class="mb-4 text-base-content/60">{text.title}</p>

	<div class="mb-6 flex flex-col gap-1">
		<p data-testid="summary-newly-known">{summary.newlyKnownCount} newly known</p>
		<p data-testid="summary-remaining-difficult">
			{summary.remainingDifficultCount} difficult remaining
		</p>
		<p data-testid="summary-unfamiliar">{summary.unfamiliarPercentage}% unfamiliar</p>
	</div>

	<section>
		<h2 class="mb-2 text-xl font-semibold">Newly known words</h2>
		{#if summary.newlyKnownWords.length === 0}
			<p class="text-base-content/60">No newly known words.</p>
		{:else}
			<ul class="list">
				{#each summary.newlyKnownWords as word (word.id)}
					<li data-testid="newly-known-word" class="list-row">{word.name}</li>
				{/each}
			</ul>
		{/if}
	</section>
{/if}
