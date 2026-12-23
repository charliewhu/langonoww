import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse as parseSvelte } from 'svelte/compiler'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

function addLiteral(node: ts.Node | undefined, specifiers: Set<string>) {
	if (!node) return
	if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
		specifiers.add(node.text)
	}
}

function collectTypeScriptSpecifiers(source: string, fileName: string, specifiers: Set<string>) {
	const sourceFile = ts.createSourceFile(
		fileName,
		source,
		ts.ScriptTarget.Latest,
		true,
		ts.ScriptKind.TS,
	)
	const visit = (node: ts.Node) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
			addLiteral(node.moduleSpecifier, specifiers)
		}
		if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
			addLiteral(node.argument.literal, specifiers)
		}
		if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
			addLiteral(node.arguments[0], specifiers)
		}
		ts.forEachChild(node, visit)
	}
	visit(sourceFile)
}

function collectSvelteSpecifiers(source: string, fileName: string, specifiers: Set<string>) {
	const ast = parseSvelte(source, { modern: true, filename: fileName })
	for (const script of [ast.module, ast.instance]) {
		if (!script) continue
		const content = script.content
		if (
			!content ||
			typeof content !== 'object' ||
			!('start' in content) ||
			typeof content.start !== 'number' ||
			!('end' in content) ||
			typeof content.end !== 'number'
		) {
			continue
		}
		collectTypeScriptSpecifiers(
			source.slice(content.start, content.end),
			`${fileName}.ts`,
			specifiers,
		)
	}
}

function collectSpecifiers(filePath: string) {
	const source = readFileSync(filePath, 'utf8')
	const specifiers = new Set<string>()
	if (filePath.endsWith('.svelte')) {
		collectSvelteSpecifiers(source, filePath, specifiers)
	} else {
		collectTypeScriptSpecifiers(source, filePath, specifiers)
	}
	return [...specifiers].filter((specifier) => specifier.startsWith('#lib'))
}

describe('library package imports', () => {
	it('declares an explicit import mapping for every #lib path used by production source', () => {
		const packageJson = JSON.parse(readFileSync('package.json', 'utf8'))
		const importKeys = new Set(Object.keys(packageJson.imports))
		const productionFiles = readdirSync('src', { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile() && /\.(?:[cm]?[jt]s|svelte)$/.test(entry.name))
			.map((entry) => join(entry.parentPath, entry.name))
			.filter(
				(file) =>
					!/(?:\.(?:test|spec)|\.svelte\.(?:test|spec))\.(?:[cm]?[jt]s)$/.test(file) &&
					!file.startsWith(join('src', 'lib', 'test-utils')),
			)

		const usedSpecifiers = new Set(productionFiles.flatMap(collectSpecifiers))
		const missing = [...usedSpecifiers].filter((specifier) => !importKeys.has(specifier))

		expect(importKeys.has('#lib/app/server/syncServer')).toBe(true)
		expect(importKeys.has('#lib/adapters/sync/controller')).toBe(true)
		expect(usedSpecifiers.has('#lib/app/bootstrap')).toBe(true)
		expect(usedSpecifiers.has('#lib/app/session')).toBe(true)
		expect(usedSpecifiers.has('#lib/adapters/unitOfWork')).toBe(true)
		expect(usedSpecifiers.has('#lib/catalogue/languages')).toBe(true)
		expect(usedSpecifiers.has('#lib/catalogue/manifest.json')).toBe(true)
		expect(usedSpecifiers.has('#lib/services/unitOfWork')).toBe(false)
		expect([...usedSpecifiers].some((specifier) => specifier.startsWith('#lib/dictionary'))).toBe(
			false,
		)
		expect(missing).toEqual([])
		expect(
			[...importKeys].filter(
				(key) =>
					key.startsWith('#lib/dictionary') ||
					key.startsWith('#lib/services/unitOfWork') ||
					key === '#lib/adapters/store/connection' ||
					key === '#lib/adapters/store/tinybaseTransaction',
			),
		).toEqual([])
	})

	it('keeps removed dictionary, service UoW and generic store modules deleted', () => {
		expect(existsSync('src/lib/dictionary')).toBe(false)
		expect(existsSync('src/lib/services/unitOfWork.ts')).toBe(false)
		expect(existsSync('src/lib/adapters/store/connection.ts')).toBe(false)
		expect(existsSync('src/lib/adapters/store/tinybaseTransaction.ts')).toBe(false)
	})
})
