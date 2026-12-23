import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import * as syncServer from '#lib/app/server/syncServer'

export const DEFAULT_PRODUCTION_PORT = 3000
export const DEFAULT_PRODUCTION_HOST = '0.0.0.0'

export type ProductionRequestHandler = (
	request: IncomingMessage,
	response: ServerResponse,
	next: () => void,
) => void | Promise<void>

export interface ProductionServerOptions {
	handler: ProductionRequestHandler
	databasePath?: string
}

export interface ProductionListenOptions {
	port?: number
	host?: string
}

export function createProductionServer(options: ProductionServerOptions) {
	const httpServer = createServer((request, response) => {
		const next = () => {
			if (!response.headersSent) response.statusCode = 404
			response.end()
		}
		try {
			const handling = options.handler(request, response, next)
			if (handling) {
				void handling.catch((error) => failRequest(response, error))
			}
		} catch (error) {
			failRequest(response, error)
		}
	})
	const sync = syncServer.createSyncServer(httpServer, {
		databasePath: options.databasePath,
	})

	let closing: Promise<void> | undefined
	const close = () => {
		if (!closing) {
			closing = (async () => {
				const httpClosed = new Promise<void>((resolve, reject) => {
					if (!httpServer.listening) {
						resolve()
						return
					}
					httpServer.close((error) => (error ? reject(error) : resolve()))
					httpServer.closeIdleConnections()
				})
				await sync.close()
				await httpClosed
			})()
		}
		return closing
	}

	const listen = async (listenOptions: ProductionListenOptions = {}) => {
		const port = listenOptions.port ?? DEFAULT_PRODUCTION_PORT
		const host = listenOptions.host ?? DEFAULT_PRODUCTION_HOST
		await new Promise<void>((resolve, reject) => {
			httpServer.once('error', reject)
			httpServer.listen(port, host, () => {
				httpServer.off('error', reject)
				resolve()
			})
		})
		const address = httpServer.address()
		if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
		return address.port
	}

	return { httpServer, listen, close }
}

function failRequest(response: ServerResponse, error: unknown) {
	console.error(error)
	if (response.headersSent) {
		response.destroy()
		return
	}
	response.statusCode = 500
	response.end('Internal Server Error')
}
