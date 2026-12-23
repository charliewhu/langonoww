import type { Server } from 'node:http'
import type { Plugin, ViteDevServer } from 'vite'
import * as syncServer from '#lib/app/server/syncServer'

export function syncServerPlugin(options: syncServer.SyncServerOptions = {}) {
	let handle: ReturnType<typeof syncServer.createSyncServer> | undefined
	return {
		name: 'langonoww-sync-server',
		configureServer(server: ViteDevServer) {
			const httpServer = server.httpServer
			if (!httpServer) return
			handle = syncServer.createSyncServer(httpServer as Server, options)
			httpServer.once('close', () => {
				void handle?.close()
			})
		},
		async closeServer() {
			await handle?.close()
		},
	} satisfies Plugin
}
