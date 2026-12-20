<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import type { Snippet } from 'svelte'
	import * as languageNavigation from '#lib/app/languageNavigation'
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

	$effect(() => {
		void services.dictionary.ensureLoaded(scope.language).catch(() => {})
	})

	let knownWordsCount = $derived(services.word.getKnownWordsCount(readerId))
	let difficultWordsCount = $derived(services.word.getDifficultWordsCount(readerId))

	function languageHref(targetLanguageCode: string) {
		return languageNavigation.languageHref({
			pathname,
			currentLanguageCode: languageCode,
			targetLanguageCode,
		})
	}

	function selectLanguage(event: MouseEvent, targetLanguageCode: string) {
		event.preventDefault()
		languagePreference.rememberLanguage(targetLanguageCode)
		goto(languageHref(targetLanguageCode))
	}
</script>

<div class="flex min-h-screen flex-col bg-base-100">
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
	<main class="mx-auto w-full max-w-lg flex-1 p-4">
		{@render children()}
	</main>
	<footer class="mx-auto w-full max-w-lg px-4 pb-4 text-center text-xs text-base-content/50">
		Translations adapted from <a
			class="link"
			href="https://en.wiktionary.org/"
			target="_blank"
			rel="noopener noreferrer"
		>
			Wiktionary
		</a>
		, available under
		<a
			class="link"
			href="https://creativecommons.org/licenses/by-sa/4.0/"
			target="_blank"
			rel="noopener noreferrer"
		>
			CC BY-SA 4.0
		</a>
		.
	</footer>
</div>
