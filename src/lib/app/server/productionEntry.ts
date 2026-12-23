import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as productionServer from '#lib/app/server/productionServer'

const DEFAULT_PORT = 3000
const DEFAULT_HOST = '0.0.0.0'

function readPort(value: string | undefined) {
	if (!value) return DEFAULT_PORT
	const port = Number(value)
	if (!Number.isInteger(port) || port < 0 || port > 65535) {
		throw new Error(`Invalid PORT value: ${value}`)
	}
	return port
}

async function loadAppHandler() {
	const entryDirectory = dirname(fileURLToPath(import.meta.url))
	const handlerModule = (await import(pathToFileURL(join(entryDirectory, 'handler.js')).href)) as {
		handler: productionServer.ProductionRequestHandler
	}
	return handlerModule.handler
}

async function startProductionEntry() {
	const handler = await loadAppHandler()
	const server = productionServer.createProductionServer({
		handler,
		databasePath: process.env.SYNC_DATABASE_PATH,
	})
	let shuttingDown = false
	const shutdown = (exitCode: number) => {
		if (shuttingDown) return
		shuttingDown = true
		server
			.close()
			.then(() => process.exit(exitCode))
			.catch((error) => {
				console.error(error)
				process.exit(1)
			})
	}
	process.once('SIGINT', () => shutdown(0))
	process.once('SIGTERM', () => shutdown(0))

	const port = readPort(process.env.PORT)
	const host = process.env.HOST || DEFAULT_HOST
	const listeningPort = await server.listen({ port, host })
	console.log(`Listening on http://${host}:${listeningPort}`)
}

const isMainModule =
	process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isMainModule) {
	startProductionEntry().catch((error) => {
		console.error(error)
		process.exit(1)
	})
}
