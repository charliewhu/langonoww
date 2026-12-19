<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import type { Snippet } from 'svelte'
	import * as languagePreference from '#lib/app/languagePreference'
	import * as languageScope from '#lib/app/languageScope'
	import * as languages from '#lib/app/languages'
	import * as context from '#lib/composition/context'

	let { children }: { children: Snippet } = $props()

	const services = context.getServices()

	let scope = $derived(languageScope.languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let readerId = $derived(scope.readerId)
	let pathname = $derived(page.url.pathname)

	let knownWordsCount = $derived(services.word.getKnownWordsCount(readerId))
	let difficultWordsCount = $derived(services.word.getDifficultWordsCount(readerId))

	function languageHref(targetLanguageCode: string) {
		const targetIsCurrentLanguage = targetLanguageCode === languageCode
		const suffix = pathname.slice(languageCode.length + 1)

		if (!targetIsCurrentLanguage) {
			if (suffix === '/texts/add') return resolve('/[lang]/texts/add', { lang: targetLanguageCode })
			if (suffix === '/words') return resolve('/[lang]/words', { lang: targetLanguageCode })
			return resolve('/[lang]/texts', { lang: targetLanguageCode })
		}

		if (suffix === '/texts') return resolve('/[lang]/texts', { lang: languageCode })
		if (suffix === '/texts/add') return resolve('/[lang]/texts/add', { lang: languageCode })
		if (suffix === '/words') return resolve('/[lang]/words', { lang: languageCode })

		const completed = suffix.match(/^\/texts\/([^/]+)\/completed$/)
		if (completed) {
			return resolve('/[lang]/texts/[id]/completed', {
				lang: languageCode,
				id: decodeURIComponent(completed[1]),
			})
		}

		const detail = suffix.match(/^\/texts\/([^/]+)$/)
		if (detail) {
			return resolve('/[lang]/texts/[id]', {
				lang: languageCode,
				id: decodeURIComponent(detail[1]),
			})
		}

		return resolve('/[lang]/texts', { lang: languageCode })
	}

	function selectLanguage(event: MouseEvent, targetLanguageCode: string) {
		event.preventDefault()
		languagePreference.rememberLanguage(targetLanguageCode)
		goto(languageHref(targetLanguageCode))
	}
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
			<ul class="flex items-center gap-2">
				<li data-testid="known-words">Known Words: {await knownWordsCount}</li>
				<li data-testid="difficult-words">Difficult Words: {await difficultWordsCount}</li>
			</ul>
			<div class="dropdown dropdown-end">
				<div tabindex="0" role="button" class="btn btn-ghost" aria-haspopup="menu">
					{`Language: ${scope.language.name}`}
				</div>
				<ul
					tabindex="-1"
					class="dropdown-content menu z-50 mt-2 w-48 rounded-box bg-base-200 p-2 shadow"
				>
					{#each languages.supportedLanguages() as language (language.code)}
						{@const href = languageHref(language.code)}
						<li>
							<a
								{href}
								onclick={(event) => selectLanguage(event, language.code)}
								aria-current={language.code === languageCode ? 'page' : undefined}
							>
								{language.name}
							</a>
						</li>
					{/each}
				</ul>
			</div>
		</div>
	</nav>
	<main class="mx-auto max-w-lg p-4">
		{@render children()}
	</main>
</div>
