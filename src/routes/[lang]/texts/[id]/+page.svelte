<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { languageScope } from '#lib/app/languageScope'
	import { getServices } from '#lib/composition/context'
	import { getTextUnfamiliarStats } from '#lib/services'

	const services = getServices()
	let scope = $derived(languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let language = $derived(scope.language)
	let id = $derived(page.params.id!)
	let readerId = $derived(scope.readerId)

	let reader = $derived(services.reader.getReader(readerId))
	let text = $derived(await services.text.getText(readerId, id))

	async function complete() {
		await services.text.completeText(readerId, id)
		await goto(resolve('/[lang]/texts/[id]/completed', { lang: languageCode, id }))
	}

	const buttonStyle = 'rounded px-0.5 my-1'
	const statusClasses = {
		unknown: 'bg-success text-success-content',
		known: '',
		difficult: 'bg-warning text-warning-content',
	}
	const nextStatus = {
		unknown: services.word.markWordKnown,
		known: services.word.markWordDifficult,
		difficult: services.word.markWordUnknown,
	}
	const maxTooltipTranslations = 5

	function translationLinesFor(wordName: string) {
		const lines: string[] = []
		for (const translation of services.dictionary.lookupTranslations(language, wordName)) {
			const line = translation.format()
			if (lines.includes(line)) continue
			lines.push(line)
			if (lines.length === maxTooltipTranslations) break
		}
		return lines
	}
</script>

{#if !reader}
	<p>Loading...</p>
{:else if !text}
	<p>Text not found.</p>
{:else}
	{@const stats = getTextUnfamiliarStats(text)}
	<p class="mb-2 text-sm text-base-content/60" data-testid="text-stats">
		{`${stats.unfamiliarCount} unfamiliar · ${stats.unfamiliarPercentage}%`}
	</p>
	<div class="mb-6">
		{#each text.words as word (word.id)}
			{#if word.kind === 'newline'}
				<br />
			{:else if word.kind === 'word'}
				<div class="tooltip tooltip-bottom">
					<div class="tooltip-content delay-200" role="tooltip">
						<div>Word status: {word.word!.status}</div>
						<div class="mt-2 space-y-1 italic">
							{#each translationLinesFor(word.name) as translation (translation)}
								<div>{translation}</div>
							{:else}
								<div>No translation</div>
							{/each}
						</div>
					</div>
					<button
						class={`${buttonStyle} ${statusClasses[word.word!.status]}`}
						onclick={() => nextStatus[word.word!.status](readerId, word.word!.id)}
					>
						{word.name}
					</button>
				</div>
			{:else}
				<!-- Whitespace and punctuation -->
				<span>{word.name}</span>
			{/if}
		{/each}
	</div>

	<button class="btn btn-block btn-primary" onclick={complete}>Complete</button>
{/if}
