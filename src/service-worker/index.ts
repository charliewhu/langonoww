import { self } from '$app/service-worker'
import { version } from '$app/env'
import { immutable, assets } from '$app/manifest'
import { resolve } from '$app/paths'

const CACHE_PREFIX = 'langonoww'
const SHELL_CACHE = `${CACHE_PREFIX}-shell-${version}`
const ASSET_CACHE = `${CACHE_PREFIX}-assets-${version}`
const SEED_CACHE = `${CACHE_PREFIX}-seeds-v1`
const APP_SHELL = resolve('/offline')
const NAVIGATION_TIMEOUT_MS = 3000

function isDictionarySeedPath(pathname: string) {
	return pathname.startsWith('/dictionaries/') && pathname.endsWith('.seed')
}

function toPath(path: string) {
	return new URL(resolve(path), self.location.origin).pathname
}

const immutablePaths = [...new Set(immutable.map((asset) => toPath(asset.path)))]
const staticAssetPaths = [
	...new Set(
		assets.map((asset) => toPath(asset.path)).filter((path) => !isDictionarySeedPath(path)),
	),
]
const precacheAssetPaths = [...new Set([...immutablePaths, ...staticAssetPaths])]
const APP_ASSET_PATHS = new Set(precacheAssetPaths)

async function fetchAndCache(cache: Cache, request: Request) {
	const response = await fetch(request)
	if (response.status === 200) await cache.put(request, response.clone())
	return response
}

async function precacheShell() {
	const cache = await caches.open(SHELL_CACHE)
	const request = new Request(APP_SHELL, { cache: 'reload' })
	const response = await fetch(request)
	if (response.status !== 200) {
		throw new Error(`Failed to precache app shell ${APP_SHELL}: ${response.status}`)
	}
	await cache.put(APP_SHELL, response)
}

async function precacheAssets() {
	const cache = await caches.open(ASSET_CACHE)
	await Promise.allSettled(
		precacheAssetPaths.map((path) => fetchAndCache(cache, new Request(path))),
	)
}

self.addEventListener('install', (event) => {
	event.waitUntil(Promise.all([precacheShell(), precacheAssets()]).then(() => self.skipWaiting()))
})

async function activate() {
	const currentCaches = new Set([SHELL_CACHE, ASSET_CACHE, SEED_CACHE])
	for (const key of await caches.keys()) {
		if (currentCaches.has(key)) continue
		if (key.startsWith(`${CACHE_PREFIX}-`) || key.startsWith('cache-')) {
			await caches.delete(key)
		}
	}
	await self.clients.claim()
}

self.addEventListener('activate', (event) => {
	event.waitUntil(activate())
})

async function fetchWithTimeout(request: Request, timeoutMs: number) {
	const controller = new AbortController()
	const timer = setTimeout(() => controller.abort(), timeoutMs)
	try {
		return await fetch(request, { signal: controller.signal })
	} finally {
		clearTimeout(timer)
	}
}

async function handleNavigation(request: Request) {
	const cache = await caches.open(SHELL_CACHE)
	try {
		const response = await fetchWithTimeout(request, NAVIGATION_TIMEOUT_MS)
		if (response.status === 200) await cache.put(request, response.clone())
		return response
	} catch {
		const exact = await cache.match(request)
		if (exact) return exact

		const shell = await cache.match(APP_SHELL)
		if (shell) return shell

		throw new Error('No cached app shell is available')
	}
}

async function cacheFirst(request: Request) {
	const cache = await caches.open(ASSET_CACHE)
	const cached = await cache.match(request)
	if (cached) return cached
	return fetchAndCache(cache, request)
}

async function networkFirst(request: Request, cacheName: string) {
	const cache = await caches.open(cacheName)
	try {
		return await fetchAndCache(cache, request)
	} catch (error) {
		const cached = await cache.match(request)
		if (cached) return cached
		throw error
	}
}

self.addEventListener('fetch', (event) => {
	const request = event.request
	if (request.method !== 'GET') return

	const url = new URL(request.url)
	if (url.origin !== self.location.origin) return

	if (request.mode === 'navigate') {
		event.respondWith(handleNavigation(request))
		return
	}

	if (isDictionarySeedPath(url.pathname)) {
		event.respondWith(networkFirst(request, SEED_CACHE))
		return
	}

	if (APP_ASSET_PATHS.has(url.pathname)) {
		event.respondWith(cacheFirst(request))
		return
	}

	event.respondWith(networkFirst(request, ASSET_CACHE))
})
