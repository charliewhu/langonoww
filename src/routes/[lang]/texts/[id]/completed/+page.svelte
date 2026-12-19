<script lang="ts">
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import * as languageScope from '#lib/app/languageScope'
	import * as context from '#lib/composition/context'

	const services = context.getServices()
	let scope = $derived(languageScope.languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let id = $derived(page.params.id!)
	let readerId = $derived(scope.readerId)

	let reader = $derived(services.reader.getReader(readerId))
	let text = $derived(await services.text.getText(readerId, id))
	let summary = $derived(
		text?.completed ? await services.text.getTextCompletionSummary(readerId, id) : undefined,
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

{#if !reader}
	<p>Loading...</p>
{:else if !text}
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
