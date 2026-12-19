import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parse } from 'svelte/compiler'
import ts from 'typescript'

interface Edit {
	start: number
	end: number
	text: string
}

interface IdentifierNode {
	type: 'Identifier'
	name: string
	start: number
	end: number
}

type AstNode = {
	type: string
	start: number
	end: number
	[key: string]: unknown
}

interface MarkupScope {
	locals: Set<string>
	renames: Map<string, string>
}

interface ConvertScriptResult {
	edits: Edit[]
	namespaces: Set<string>
	markupReplacements: Map<string, string>
	usedNames: Set<string>
}

const INTERNAL_SPECIFIER = /^(?:#lib(?:\/|$)|\.\.?\/)/
const EXPRESSION_SKIP_KEYS = new Set([
	'type',
	'start',
	'end',
	'loc',
	'range',
	'metadata',
	'parent',
	'name_loc',
])
function isInternalSpecifier(specifier: string) {
	return INTERNAL_SPECIFIER.test(specifier)
}

function isAstNode(value: unknown): value is AstNode {
	return (
		typeof value === 'object' &&
		value !== null &&
		typeof (value as { type?: unknown }).type === 'string'
	)
}

function capitalize(value: string) {
	return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1)
}

function deriveNamespaceName(specifier: string) {
	let cleaned = specifier
	if (cleaned.startsWith('#lib')) cleaned = cleaned.slice('#lib'.length)
	while (cleaned.startsWith('./') || cleaned.startsWith('../')) {
		cleaned = cleaned.slice(cleaned.startsWith('./') ? 2 : 3)
	}
	const segments = cleaned.split('/').filter((segment) => segment.length > 0)
	const base =
		(segments.length > 0 ? segments[segments.length - 1] : undefined) ??
		(specifier.startsWith('#lib') ? 'lib' : 'module')
	const withoutExtension = base.replace(/\.(?:[cm]?[jt]sx?|svelte|json)$/, '')
	const parts = withoutExtension.split(/[^A-Za-z0-9_$]+/).filter(Boolean)
	let name = parts.map((part, index) => (index === 0 ? part : capitalize(part))).join('')
	if (!name) name = 'module'
	if (/^\d/.test(name)) name = `module${name}`
	return name
}

function collectIdentifierNames(node: ts.Node, names: Set<string>) {
	if (ts.isIdentifier(node)) names.add(node.text)
	ts.forEachChild(node, (child) => collectIdentifierNames(child, names))
}

function chooseLocalRename(name: string, used: Set<string>) {
	const singular = name.endsWith('s') && !name.endsWith('ss') && name.length > 1
	const base = singular ? name.slice(0, -1) : name
	const candidates = singular
		? [base, `${base}Value`, `${base}Local`, `${base}2`, `${base}3`]
		: [`current${capitalize(name)}`, `local${capitalize(name)}`, `${name}Value`, `${name}2`]
	for (const candidate of candidates) {
		if (!used.has(candidate)) {
			used.add(candidate)
			return candidate
		}
	}
	let index = 2
	while (used.has(`${base}${index}`)) index += 1
	const fallback = `${base}${index}`
	used.add(fallback)
	return fallback
}

function createProgram(content: string, fileName: string) {
	const virtualFileName = fileName.endsWith('.ts') ? fileName : `${fileName}.ts`
	const scriptKind = ts.ScriptKind.TS
	const compilerOptions: ts.CompilerOptions = {
		noLib: true,
		module: ts.ModuleKind.ESNext,
		target: ts.ScriptTarget.Latest,
		allowJs: true,
	}
	const host: ts.CompilerHost = {
		getSourceFile: (name, languageVersion) =>
			name === virtualFileName
				? ts.createSourceFile(name, content, languageVersion, true, scriptKind)
				: undefined,
		writeFile: () => {},
		getCurrentDirectory: () => '/',
		getDirectories: () => [],
		fileExists: (name) => name === virtualFileName,
		readFile: (name) => (name === virtualFileName ? content : undefined),
		getCanonicalFileName: (name) => name,
		useCaseSensitiveFileNames: () => true,
		getNewLine: () => '\n',
		getDefaultLibFileName: () => '/lib.d.ts',
	}
	const program = ts.createProgram([virtualFileName], compilerOptions, host)
	const sourceFile = program.getSourceFile(virtualFileName)
	if (!sourceFile) throw new Error(`Could not parse ${fileName}`)
	return { sourceFile, checker: program.getTypeChecker() }
}

function getLineRemovalEdit(
	sourceFile: ts.SourceFile,
	content: string,
	statement: ts.ImportDeclaration,
	offset: number,
): Edit {
	const start = statement.getStart(sourceFile)
	const end = statement.getEnd()
	const lineStart = content.lastIndexOf('\n', start - 1) + 1
	const nextNewline = content.indexOf('\n', end)
	const lineEnd = nextNewline === -1 ? content.length : nextNewline
	const before = content.slice(lineStart, start)
	const after = content.slice(end, lineEnd)
	if (/^\s*$/.test(before) && /^\s*$/.test(after)) {
		return {
			start: offset + lineStart,
			end: offset + (nextNewline === -1 ? lineEnd : lineEnd + 1),
			text: '',
		}
	}
	return { start: offset + start, end: offset + end, text: '' }
}

function getIndentAt(content: string, position: number) {
	const lineStart = content.lastIndexOf('\n', position - 1) + 1
	return /^\s*/.exec(content.slice(lineStart, position))?.[0] ?? ''
}

function replacementImportText({
	defaultName,
	namespaceName,
	source,
	quote,
	indent,
}: {
	defaultName?: string
	namespaceName: string
	source: string
	quote: string
	indent: string
}) {
	const namespaceImport = `import * as ${namespaceName} from ${quote}${source}${quote}`
	if (!defaultName) return namespaceImport
	return `import ${defaultName} from ${quote}${source}${quote}\n${indent}${namespaceImport}`
}

function isTopLevelBindingIdentifier(identifier: ts.Identifier) {
	let node: ts.Node = identifier
	while (node.parent && !ts.isSourceFile(node.parent)) {
		if (
			ts.isBlock(node.parent) ||
			ts.isFunctionLike(node.parent) ||
			ts.isCatchClause(node.parent) ||
			ts.isForStatement(node.parent) ||
			ts.isForInStatement(node.parent) ||
			ts.isForOfStatement(node.parent)
		) {
			return false
		}
		node = node.parent
	}
	return true
}

function convertScript(
	content: string,
	fileName: string,
	offset: number,
	allocatedNamespaceNames: Set<string>,
): ConvertScriptResult {
	const { sourceFile, checker } = createProgram(content, fileName)
	const usedNames = new Set<string>()
	collectIdentifierNames(sourceFile, usedNames)
	const edits: Edit[] = []
	const namespaces = new Set<string>()
	const markupReplacements = new Map<string, string>()

	interface ConvertedDeclaration {
		statement: ts.ImportDeclaration
		clause: ts.ImportClause
		source: string
		namedBindings: ts.NamedImports
		valueSpecifiers: ts.ImportSpecifier[]
		allSpecifiers: ts.ImportSpecifier[]
		defaultName?: string
	}
	interface SourcePlan {
		source: string
		quote: string
		declarations: ConvertedDeclaration[]
		namespaceName: string
		existingNamespace: ts.NamespaceImport | undefined
	}

	const declarationsBySource = new Map<string, ConvertedDeclaration[]>()
	const existingNamespacesBySource = new Map<string, ts.NamespaceImport[]>()

	for (const statement of sourceFile.statements) {
		if (!ts.isImportDeclaration(statement)) continue
		if (!ts.isStringLiteral(statement.moduleSpecifier)) continue
		const source = statement.moduleSpecifier.text
		if (!isInternalSpecifier(source)) continue
		const clause = statement.importClause
		if (!clause || clause.isTypeOnly) continue
		const namedBindings = clause.namedBindings
		if (!namedBindings) continue
		if (ts.isNamespaceImport(namedBindings)) {
			const existing = existingNamespacesBySource.get(source) ?? []
			existing.push(namedBindings)
			existingNamespacesBySource.set(source, existing)
			continue
		}
		if (!ts.isNamedImports(namedBindings)) continue
		const valueSpecifiers = namedBindings.elements.filter((element) => !element.isTypeOnly)
		if (valueSpecifiers.length === 0) continue
		const declaration: ConvertedDeclaration = {
			statement,
			clause,
			source,
			namedBindings,
			valueSpecifiers,
			allSpecifiers: [...namedBindings.elements],
			defaultName: clause.name?.text,
		}
		const existing = declarationsBySource.get(source) ?? []
		existing.push(declaration)
		declarationsBySource.set(source, existing)
	}

	const plans: SourcePlan[] = []
	for (const existingLists of existingNamespacesBySource.values()) {
		for (const namespaceImport of existingLists) {
			allocatedNamespaceNames.add(namespaceImport.name.text)
		}
	}
	for (const [source, declarations] of declarationsBySource) {
		const existingNamespace = existingNamespacesBySource.get(source)?.[0]
		let namespaceName: string
		if (existingNamespace) {
			namespaceName = existingNamespace.name.text
		} else {
			const base = deriveNamespaceName(source)
			namespaceName = base
			let index = 2
			while (allocatedNamespaceNames.has(namespaceName)) {
				namespaceName = `${base}${index}`
				index += 1
			}
			allocatedNamespaceNames.add(namespaceName)
		}
		namespaces.add(namespaceName)
		const firstStatement = declarations[0]!.statement
		const quote = content[firstStatement.moduleSpecifier.getStart(sourceFile)] === '"' ? '"' : "'"
		plans.push({
			source,
			quote,
			declarations,
			namespaceName,
			existingNamespace,
		})
	}

	// Ensure namespace names never collide with each other.
	const namespaceNames = new Set(plans.map((plan) => plan.namespaceName))
	for (const name of namespaceNames) {
		allocatedNamespaceNames.add(name)
		usedNames.add(name)
	}

	const importSymbolReplacements = new Map<ts.Symbol, string>()
	for (const plan of plans) {
		for (const declaration of plan.declarations) {
			for (const specifier of declaration.allSpecifiers) {
				const symbol = checker.getSymbolAtLocation(specifier.name)
				if (symbol) {
					const importedName = specifier.propertyName?.text ?? specifier.name.text
					importSymbolReplacements.set(symbol, `${plan.namespaceName}.${importedName}`)
				}
				const localName = specifier.name.text
				const importedName = specifier.propertyName?.text ?? specifier.name.text
				markupReplacements.set(localName, `${plan.namespaceName}.${importedName}`)
			}
		}
	}

	const namespaceSymbols = new Set<ts.Symbol>()
	for (const namespaceLists of existingNamespacesBySource.values()) {
		for (const namespaceImport of namespaceLists) {
			const symbol = checker.getSymbolAtLocation(namespaceImport.name)
			if (symbol) namespaceSymbols.add(symbol)
		}
	}

	const collisionSymbols = new Map<ts.Symbol, { originalName: string; newName: string }>()
	const collectBindingIdentifiers = (name: ts.BindingName, result: ts.Identifier[]) => {
		if (ts.isIdentifier(name)) {
			result.push(name)
			return
		}
		for (const element of name.elements) {
			if (ts.isBindingElement(element)) {
				collectBindingIdentifiers(element.name, result)
			}
		}
	}
	const bindingIdentifiers: ts.Identifier[] = []
	const collectLocalBindings = (node: ts.Node) => {
		if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return
		if (ts.isVariableDeclaration(node)) {
			collectBindingIdentifiers(node.name, bindingIdentifiers)
		}
		if (ts.isParameter(node)) {
			collectBindingIdentifiers(node.name, bindingIdentifiers)
		}
		if (
			(ts.isFunctionDeclaration(node) ||
				ts.isFunctionExpression(node) ||
				ts.isClassDeclaration(node) ||
				ts.isClassExpression(node)) &&
			node.name
		) {
			bindingIdentifiers.push(node.name)
		}
		if (ts.isCatchClause(node) && node.variableDeclaration) {
			collectBindingIdentifiers(node.variableDeclaration.name, bindingIdentifiers)
		}
		ts.forEachChild(node, collectLocalBindings)
	}
	collectLocalBindings(sourceFile)

	const collisionCandidates = new Map<ts.Symbol, ts.Identifier[]>()
	const seenBindingSymbols = new Set<ts.Symbol>()
	for (const identifier of bindingIdentifiers) {
		const symbol = checker.getSymbolAtLocation(identifier)
		if (!symbol || namespaceSymbols.has(symbol) || !namespaceNames.has(symbol.getName())) continue
		const alreadySeen = seenBindingSymbols.has(symbol)
		seenBindingSymbols.add(symbol)
		if (alreadySeen) continue
		const declarations = symbol.declarations ?? []
		const fromImport = declarations.some(
			(declaration) => declaration.parent && ts.isImportDeclaration(declaration.parent),
		)
		if (fromImport) continue
		collisionCandidates.set(symbol, [identifier])
	}

	const renameCache = new Map<string, string>()
	for (const symbol of collisionCandidates.keys()) {
		const originalName = symbol.getName()
		let newName = renameCache.get(originalName)
		if (!newName) {
			newName = chooseLocalRename(originalName, usedNames)
			renameCache.set(originalName, newName)
		}
		collisionSymbols.set(symbol, { originalName, newName })
		const bindingIdentifier = collisionCandidates.get(symbol)?.[0]
		if (bindingIdentifier && isTopLevelBindingIdentifier(bindingIdentifier)) {
			markupReplacements.set(originalName, newName)
		}
	}

	const editForIdentifier = (
		identifier: ts.Identifier,
		replacement: string,
		originalName: string,
	) => {
		const start = offset + identifier.getStart(sourceFile)
		const end = offset + identifier.getEnd()
		if (
			identifier.parent &&
			ts.isShorthandPropertyAssignment(identifier.parent) &&
			identifier.parent.name === identifier
		) {
			edits.push({ start, end, text: `${originalName}: ${replacement}` })
			return
		}
		if (
			identifier.parent &&
			ts.isBindingElement(identifier.parent) &&
			identifier.parent.name === identifier &&
			identifier.parent.propertyName === undefined &&
			identifier.parent.parent &&
			ts.isObjectBindingPattern(identifier.parent.parent)
		) {
			edits.push({ start, end, text: `${originalName}: ${replacement}` })
			return
		}
		edits.push({ start, end, text: replacement })
	}

	const visitReferences = (node: ts.Node) => {
		if (ts.isImportDeclaration(node)) return
		if (ts.isIdentifier(node)) {
			let symbol = checker.getSymbolAtLocation(node)
			if (
				node.parent &&
				ts.isShorthandPropertyAssignment(node.parent) &&
				node.parent.name === node
			) {
				symbol = checker.getShorthandAssignmentValueSymbol(node.parent) ?? symbol
			}
			if (symbol) {
				const replacement = importSymbolReplacements.get(symbol)
				if (replacement) {
					editForIdentifier(node, replacement, node.text)
				} else {
					const renamed = collisionSymbols.get(symbol)
					if (renamed) editForIdentifier(node, renamed.newName, node.text)
				}
			}
		}
		ts.forEachChild(node, visitReferences)
	}
	visitReferences(sourceFile)

	const firstConvertedDeclaration = new Map<SourcePlan, ConvertedDeclaration>()
	for (const plan of plans) {
		if (!plan.existingNamespace) {
			firstConvertedDeclaration.set(plan, plan.declarations[0]!)
		}
	}

	for (const plan of plans) {
		for (const declaration of plan.declarations) {
			const statement = declaration.statement
			const start = statement.getStart(sourceFile)
			const end = statement.getEnd()
			const quote = plan.quote
			if (plan.existingNamespace) {
				if (declaration.defaultName) {
					edits.push({
						start: offset + start,
						end: offset + end,
						text: `import ${declaration.defaultName} from ${quote}${plan.source}${quote}`,
					})
				} else {
					edits.push(getLineRemovalEdit(sourceFile, content, statement, offset))
				}
				continue
			}
			if (firstConvertedDeclaration.get(plan) === declaration) {
				const indent = getIndentAt(content, start)
				edits.push({
					start: offset + start,
					end: offset + end,
					text: replacementImportText({
						defaultName: declaration.defaultName,
						namespaceName: plan.namespaceName,
						source: plan.source,
						quote,
						indent,
					}),
				})
			} else if (declaration.defaultName) {
				edits.push({
					start: offset + start,
					end: offset + end,
					text: `import ${declaration.defaultName} from ${quote}${plan.source}${quote}`,
				})
			} else {
				edits.push(getLineRemovalEdit(sourceFile, content, statement, offset))
			}
		}
	}

	return { edits, namespaces, markupReplacements, usedNames }
}

function addEdit(edits: Edit[], edit: Edit) {
	const duplicate = edits.some(
		(existing) =>
			existing.start === edit.start && existing.end === edit.end && existing.text === edit.text,
	)
	if (!duplicate) edits.push(edit)
}

function convertMarkup(
	fragment: AstNode,
	options: {
		edits: Edit[]
		replacements: Map<string, string>
		namespaces: Set<string>
		usedNames: Set<string>
	},
) {
	const { edits, replacements, namespaces, usedNames } = options
	const templateRenames = new Map<string, string>()

	const cloneScope = (scope: MarkupScope): MarkupScope => ({
		locals: new Set(scope.locals),
		renames: new Map(scope.renames),
	})

	const templateRename = (name: string) => {
		const existing = templateRenames.get(name)
		if (existing) return existing
		const renamed = chooseLocalRename(name, usedNames)
		templateRenames.set(name, renamed)
		return renamed
	}

	const resolveName = (name: string, scope: MarkupScope) => {
		const renamedLocal = scope.renames.get(name)
		if (renamedLocal) return renamedLocal
		if (scope.locals.has(name)) return undefined
		return replacements.get(name)
	}

	const handleIdentifier = (node: IdentifierNode, scope: MarkupScope) => {
		const replacement = resolveName(node.name, scope)
		if (!replacement || replacement === node.name) return
		addEdit(edits, { start: node.start, end: node.end, text: replacement })
	}

	const isReferenceIdentifier = (parent: AstNode | undefined, parentKey: string | undefined) => {
		if (!parent) return true
		if (parent.type === 'MemberExpression' && parentKey === 'property' && !parent.computed) {
			return false
		}
		if (
			(parent.type === 'Property' || parent.type === 'MethodDefinition') &&
			parentKey === 'key' &&
			!parent.computed
		) {
			return false
		}
		if (parent.type === 'LabeledStatement' && parentKey === 'label') return false
		if (
			(parent.type === 'BreakStatement' || parent.type === 'ContinueStatement') &&
			parentKey === 'label'
		) {
			return false
		}
		return true
	}

	const visitExpression = (
		value: unknown,
		scope: MarkupScope,
		parent?: AstNode,
		parentKey?: string,
	) => {
		if (Array.isArray(value)) {
			for (const item of value) visitExpression(item, scope, parent, parentKey)
			return
		}
		if (!isAstNode(value)) return
		if (value.type === 'Identifier') {
			if (isReferenceIdentifier(parent, parentKey)) {
				handleIdentifier(value as unknown as IdentifierNode, scope)
			}
			return
		}
		if (value.type === 'ArrowFunctionExpression' || value.type === 'FunctionExpression') {
			const functionScope = cloneScope(scope)
			const params = value.params
			if (Array.isArray(params)) {
				for (const param of params) bindPattern(param, functionScope)
			}
			visitExpression(value.body, functionScope, value, 'body')
			return
		}
		for (const [key, child] of Object.entries(value)) {
			if (EXPRESSION_SKIP_KEYS.has(key)) continue
			if (value.type === 'MemberExpression' && key === 'property' && !value.computed) continue
			if (
				(value.type === 'Property' || value.type === 'MethodDefinition') &&
				key === 'key' &&
				!value.computed
			) {
				continue
			}
			if (
				(value.type === 'LabeledStatement' ||
					value.type === 'BreakStatement' ||
					value.type === 'ContinueStatement') &&
				key === 'label'
			) {
				continue
			}
			visitExpression(child, scope, value, key)
		}
	}

	const bindIdentifier = (identifier: IdentifierNode, scope: MarkupScope) => {
		if (namespaces.has(identifier.name)) {
			const renamed = templateRename(identifier.name)
			scope.renames.set(identifier.name, renamed)
			addEdit(edits, { start: identifier.start, end: identifier.end, text: renamed })
		}
		scope.locals.add(identifier.name)
	}

	const bindPattern = (pattern: unknown, scope: MarkupScope) => {
		if (!isAstNode(pattern)) return
		if (pattern.type === 'Identifier') {
			bindIdentifier(pattern as unknown as IdentifierNode, scope)
			return
		}
		if (pattern.type === 'ObjectPattern') {
			const properties = pattern.properties
			if (Array.isArray(properties)) {
				for (const property of properties) {
					if (!isAstNode(property)) continue
					if (property.type === 'Property') {
						if (property.computed) visitExpression(property.key, scope)
						bindPattern(property.value, scope)
					} else {
						bindPattern(property, scope)
					}
				}
			}
			return
		}
		if (pattern.type === 'ArrayPattern') {
			const elements = pattern.elements
			if (Array.isArray(elements)) {
				for (const element of elements) bindPattern(element, scope)
			}
			return
		}
		if (pattern.type === 'AssignmentPattern') {
			visitExpression(pattern.right, scope)
			bindPattern(pattern.left, scope)
			return
		}
		if (pattern.type === 'RestElement') {
			bindPattern(pattern.argument, scope)
		}
	}

	const visitMarkupNode = (value: unknown, scope: MarkupScope) => {
		if (!isAstNode(value)) return
		switch (value.type) {
			case 'Fragment':
			case 'Root': {
				const nodes = value.nodes
				if (!Array.isArray(nodes)) return
				for (const child of nodes) visitMarkupNode(child, scope)
				return
			}
			case 'ConstTag': {
				const declaration = value.declaration
				if (!isAstNode(declaration)) return
				const declarators = declaration.declarations
				if (!Array.isArray(declarators)) return
				for (const declarator of declarators) {
					if (!isAstNode(declarator)) continue
					visitExpression(declarator.init, scope)
					bindPattern(declarator.id, scope)
				}
				return
			}
			case 'ExpressionTag':
			case 'HtmlTag':
			case 'RenderTag':
			case 'SpreadAttribute':
				visitExpression(value.expression, scope)
				return
			case 'DebugTag': {
				const identifiers = value.identifiers
				if (Array.isArray(identifiers)) {
					for (const identifier of identifiers) visitExpression(identifier, scope)
				}
				return
			}
			case 'IfBlock': {
				visitExpression(value.test, scope)
				visitMarkupNode(value.consequent, cloneScope(scope))
				if (value.alternate) visitMarkupNode(value.alternate, cloneScope(scope))
				return
			}
			case 'EachBlock': {
				visitExpression(value.expression, scope)
				const innerScope = cloneScope(scope)
				bindPattern(value.context, innerScope)
				if (value.index) bindPattern(value.index, innerScope)
				if (value.key) visitExpression(value.key, innerScope)
				visitMarkupNode(value.body, innerScope)
				if (value.fallback) visitMarkupNode(value.fallback, cloneScope(scope))
				return
			}
			case 'AwaitBlock': {
				visitExpression(value.expression, scope)
				if (value.pending) visitMarkupNode(value.pending, cloneScope(scope))
				const thenScope = cloneScope(scope)
				if (value.value) bindPattern(value.value, thenScope)
				if (value.then) visitMarkupNode(value.then, thenScope)
				const catchScope = cloneScope(scope)
				if (value.error) bindPattern(value.error, catchScope)
				if (value.catch) visitMarkupNode(value.catch, catchScope)
				return
			}
			case 'KeyBlock': {
				visitExpression(value.expression, scope)
				visitMarkupNode(value.fragment, cloneScope(scope))
				return
			}
			case 'SnippetBlock': {
				const snippetScope = cloneScope(scope)
				if (value.parameters && Array.isArray(value.parameters)) {
					for (const parameter of value.parameters) bindPattern(parameter, snippetScope)
				}
				visitMarkupNode(value.body, snippetScope)
				return
			}
			case 'Attribute': {
				const attributeValue = value.value
				if (Array.isArray(attributeValue)) {
					for (const item of attributeValue) visitMarkupNode(item, scope)
				} else if (isAstNode(attributeValue)) {
					visitMarkupNode(attributeValue, scope)
				}
				return
			}
			case 'BindDirective':
			case 'OnDirective':
			case 'UseDirective':
			case 'TransitionDirective':
			case 'AnimateDirective':
			case 'ClassDirective':
			case 'StyleDirective':
			case 'AttachTag':
				visitExpression(value.expression, scope)
				return
			default: {
				const attributes = value.attributes
				if (Array.isArray(attributes)) {
					for (const attribute of attributes) visitMarkupNode(attribute, scope)
				}
				if (value.fragment) visitMarkupNode(value.fragment, scope)
				if (value.children) visitMarkupNode(value.children, scope)
				return
			}
		}
	}

	visitMarkupNode(fragment, { locals: new Set(), renames: new Map() })
}

function applyEdits(source: string, edits: Edit[]) {
	const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end)
	let result = ''
	let cursor = 0
	for (const edit of sorted) {
		if (edit.start < cursor) {
			throw new Error('Overlapping edits while converting imports')
		}
		result += source.slice(cursor, edit.start) + edit.text
		cursor = edit.end
	}
	result += source.slice(cursor)
	return result
}

function convertSvelteSource(source: string, fileName: string) {
	const ast = parse(source, { modern: true, filename: fileName }) as unknown as AstNode
	const edits: Edit[] = []
	const replacements = new Map<string, string>()
	const namespaces = new Set<string>()
	const usedNames = new Set<string>()
	const allocatedNamespaceNames = new Set<string>()

	const scripts = [ast.module, ast.instance].filter(isAstNode)
	for (const script of scripts) {
		const content = script.content
		if (!isAstNode(content)) continue
		const contentText = source.slice(content.start, content.end)
		const result = convertScript(contentText, fileName, content.start, allocatedNamespaceNames)
		edits.push(...result.edits)
		for (const name of result.namespaces) namespaces.add(name)
		for (const name of result.usedNames) usedNames.add(name)
		for (const [key, value] of result.markupReplacements) replacements.set(key, value)
	}
	for (const name of namespaces) usedNames.add(name)

	const fragment = ast.fragment
	if (isAstNode(fragment)) {
		convertMarkup(fragment, { edits, replacements, namespaces, usedNames })
	}

	return applyEdits(source, edits)
}

export function convertSource(source: string, options: { fileName?: string } = {}) {
	const fileName = options.fileName ?? 'source.ts'
	if (fileName.endsWith('.svelte')) return convertSvelteSource(source, fileName)
	const result = convertScript(source, fileName, 0, new Set())
	return applyEdits(source, result.edits)
}

export function convertFile(filePath: string) {
	const source = readFileSync(filePath, 'utf8')
	const converted = convertSource(source, { fileName: filePath })
	if (converted !== source) writeFileSync(filePath, converted)
	return converted
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
	for (const filePath of process.argv.slice(2)) convertFile(filePath)
}
