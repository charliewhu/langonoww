import { self } from '$app/service-worker'
import { version } from '$app/env'
import { immutable, assets } from '$app/manifest'
import { resolve } from '$app/paths'

// Create a unique cache name for this deployment
const CACHE = `cache-${version}`

const APP_SHELL = resolve('/')

const ASSETS = [
	...immutable.map((asset) => resolve(asset.path)), // the app itself
	...assets.map((asset) => resolve(asset.path)), // everything in `static`
]

self.addEventListener('install', (event) => {
	// Create a new cache and add all files to it
	async function addFilesToCache() {
		const cache = await caches.open(CACHE)
		await cache.addAll([...new Set([...ASSETS, APP_SHELL])])
	}

	event.waitUntil(addFilesToCache())
})

self.addEventListener('activate', (event) => {
	// Remove previous cached data from disk
	async function deleteOldCaches() {
		for (const key of await caches.keys()) {
			if (key !== CACHE) await caches.delete(key)
		}
	}

	event.waitUntil(deleteOldCaches())
})

self.addEventListener('fetch', (event) => {
	// ignore POST requests etc
	if (event.request.method !== 'GET') return

	async function respond() {
		const url = new URL(event.request.url)
		const cache = await caches.open(CACHE)

		// `immutable`/`assets` can always be served from the cache
		if (ASSETS.includes(url.pathname)) {
			const response = await cache.match(url.pathname)

			if (response) {
				return response
			}
		}

		// for everything else, try the network first, but
		// fall back to the cache if we're offline
		try {
			const response = await fetch(event.request)

			// if we're offline, fetch can return a value that is not a Response
			// instead of throwing - and we can't pass this non-Response to respondWith
			if (!(response instanceof Response)) {
				throw new Error('invalid response from fetch')
			}

			if (response.status === 200) {
				await cache.put(event.request, response.clone())
			}

			return response
		} catch (err) {
			const cached = await cache.match(event.request)
			if (cached) {
				return cached
			}

			// SPA navigation fallback: serve the cached app shell for any route.
			if (event.request.mode === 'navigate') {
				const shell = await cache.match(APP_SHELL)
				if (shell) return shell
			}

			// if there's no cache, then just error out
			// as there is nothing we can do to respond to this request
			throw err
		}
	}

	event.respondWith(respond())
})
