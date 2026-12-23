<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { Menu as MenuIcon } from '@lucide/svelte'
	import type { Snippet } from 'svelte'
	import { createSubscriber } from 'svelte/reactivity'
	import * as languageNavigation from './languageNavigation'
	import * as languagePreference from './languagePreference'
	import * as languageScope from './languageScope'
	import * as catalogue from '#lib/catalogue/languages'
	import * as context from '#lib/app/context'

	let { children }: { children: Snippet } = $props()

	const services = context.getServices()
	const subscribeSync = createSubscriber((update) => services.sync.subscribe(update))

	const syncStatusLabels = {
		synced: 'Synced',
		syncing: 'Syncing',
		offline: 'Offline (saved locally)',
		error: 'Sync failed (saved locally)',
	} as const
	const syncStatusDotClasses = {
		synced: 'bg-success',
		syncing: 'bg-info animate-pulse',
		offline: 'bg-base-content/40',
		error: 'bg-error',
	} as const

	function currentSyncStatus() {
		subscribeSync()
		return services.sync.getStatus()
	}

	let scope = $derived(languageScope.languageScope(page.params.lang))
	let syncStatus = $derived(currentSyncStatus())
	let languageCode = $derived(scope.languageCode)
	let pathname = $derived(page.url.pathname)
	let menuOpen = $state(false)
	let browserOnline = $state(typeof navigator === 'undefined' ? true : navigator.onLine)

	$effect(() => {
		function handleOnline() {
			browserOnline = true
		}
		function handleOffline() {
			browserOnline = false
		}
		window.addEventListener('online', handleOnline)
		window.addEventListener('offline', handleOffline)
		return () => {
			window.removeEventListener('online', handleOnline)
			window.removeEventListener('offline', handleOffline)
		}
	})

	$effect(() => {
		const language = scope.language
		void syncStatus
		void browserOnline
		void services.dictionary.ensureLoaded(language).catch(() => {})
	})

	$effect(() => {
		void services.reader.ensureReader(scope.language).catch(() => {})
	})

	let knownWordsCount = $derived(services.word.getKnownWordsCount(scope.language))
	let difficultWordsCount = $derived(services.word.getDifficultWordsCount(scope.language))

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
	<nav class="navbar z-100 flex-wrap gap-x-2 gap-y-1 bg-base-200 px-2 py-2 sm:px-4">
		<a href={resolve('/[lang]/texts', { lang: languageCode })} class="btn btn-ghost text-xl">
			Langonow
		</a>
		<div
			class="order-3 flex w-full items-center justify-center gap-4 text-xs text-base-content/70 sm:order-2 sm:ml-auto sm:w-auto sm:text-sm"
		>
			<span data-testid="known-words">Known Words: {await knownWordsCount}</span>
			<span data-testid="difficult-words">Difficult Words: {await difficultWordsCount}</span>
			<span
				role="status"
				data-testid="sync-status"
				class="inline-flex items-center gap-1.5 text-[0.7rem] text-base-content/50"
			>
				<span
					class="inline-block size-1.5 rounded-full {syncStatusDotClasses[syncStatus]}"
					aria-hidden="true"
				></span>
				{syncStatusLabels[syncStatus]}
			</span>
		</div>
		<div class="order-2 ml-auto flex items-center gap-1 sm:order-3 sm:ml-0">
			<div class="dropdown dropdown-end">
				<div
					tabindex="0"
					role="button"
					class="btn btn-ghost px-2 font-normal sm:px-3"
					aria-haspopup="menu"
					aria-label={`Language: ${scope.language.name}`}
				>
					<span class="sm:hidden">{scope.language.name}</span>
					<span class="hidden sm:inline">{`Language: ${scope.language.name}`}</span>
				</div>
				<ul
					tabindex="-1"
					class="dropdown-content menu z-50 mt-2 w-48 rounded-box bg-base-200 p-2 shadow"
				>
					{#each catalogue.supportedLanguages() as language (language.code)}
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
			<details class="dropdown dropdown-end" bind:open={menuOpen}>
				<summary class="btn btn-square btn-ghost" aria-label="Menu" aria-expanded={menuOpen}>
					<MenuIcon size={20} />
				</summary>
				<ul class="dropdown-content menu z-50 mt-2 w-40 rounded-box bg-base-200 p-2 shadow">
					<li>
						<a
							href={resolve('/[lang]/texts', { lang: languageCode })}
							onclick={() => (menuOpen = false)}
						>
							Texts
						</a>
					</li>
					<li>
						<a
							href={resolve('/[lang]/words', { lang: languageCode })}
							onclick={() => (menuOpen = false)}
						>
							Words
						</a>
					</li>
				</ul>
			</details>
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
