import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const STOP_TIMEOUT_MS = 5000
const READY_TIMEOUT_MS = 20_000

async function reservePort() {
	const server = createServer()
	await new Promise<void>((resolve, reject) => {
		server.once('error', reject)
		server.listen(0, '127.0.0.1', () => resolve())
	})
	const address = server.address()
	if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
	const port = address.port
	await new Promise<void>((resolve) => server.close(() => resolve()))
	return port
}

function waitForExit(child: ChildProcess) {
	if (child.exitCode !== null) return Promise.resolve()
	return new Promise<void>((resolve) => child.once('exit', () => resolve()))
}

export async function createProductionServer() {
	const directory = mkdtempSync(join(tmpdir(), 'langonoww-production-'))
	const databasePath = join(directory, 'sync.sqlite')
	const port = await reservePort()
	const url = `http://127.0.0.1:${port}`
	let child: ChildProcess | undefined
	let output = ''

	async function waitForReady(current: ChildProcess) {
		const deadline = Date.now() + READY_TIMEOUT_MS
		while (Date.now() < deadline) {
			if (current.exitCode !== null) {
				throw new Error(`Production server exited early (${current.exitCode}):\n${output}`)
			}
			try {
				const response = await fetch(`${url}/offline`)
				if (response.status === 200) return
			} catch {
				// Server is still starting.
			}
			await new Promise((resolve) => setTimeout(resolve, 50))
		}
		throw new Error(`Production server did not become ready:\n${output}`)
	}

	async function start() {
		if (child) return
		output = ''
		const next = spawn(process.execPath, ['build/productionEntry.js'], {
			cwd: process.cwd(),
			env: {
				...process.env,
				HOST: '127.0.0.1',
				PORT: String(port),
				SYNC_DATABASE_PATH: databasePath,
			},
			stdio: ['ignore', 'pipe', 'pipe'],
		})
		child = next
		next.stdout?.on('data', (chunk) => {
			output += String(chunk)
		})
		next.stderr?.on('data', (chunk) => {
			output += String(chunk)
		})
		await waitForReady(next)
	}

	async function stop() {
		const current = child
		if (!current) return
		child = undefined
		current.kill('SIGTERM')
		await Promise.race([
			waitForExit(current),
			new Promise<void>((resolve) => setTimeout(resolve, STOP_TIMEOUT_MS)),
		])
		if (current.exitCode === null) {
			current.kill('SIGKILL')
			await waitForExit(current)
		}
	}

	async function dispose() {
		await stop()
		rmSync(directory, { recursive: true, force: true })
	}

	return { url, port, databasePath, start, stop, restart: start, dispose }
}
