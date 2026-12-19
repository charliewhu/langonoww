const INTERNAL_SPECIFIER = /^(?:#lib(?:\/|$)|\.\.?\/)/

/** @type {import('eslint').Rule.RuleModule} */
export default {
	meta: {
		type: 'problem',
		docs: {
			description:
				'Require namespace imports for internal production modules so call sites show provenance.',
		},
		schema: [],
		messages: {
			namedInternalImport:
				"Import internal module '{{source}}' as a namespace (`import * as module from '{{source}}'`) instead of named imports.",
		},
	},
	create(context) {
		return {
			ImportDeclaration(node) {
				const declaration =
					/** @type {{ importKind?: string, source?: { value?: unknown }, specifiers?: Array<{ type: string, importKind?: string }> }} */ (
						/** @type {unknown} */ (node)
					)
				if (declaration.importKind === 'type') return
				const source = declaration.source?.value
				if (typeof source !== 'string' || !INTERNAL_SPECIFIER.test(source)) return

				for (const specifier of declaration.specifiers ?? []) {
					if (specifier.type !== 'ImportSpecifier') continue
					if (specifier.importKind === 'type') continue
					context.report({
						node: /** @type {import('eslint').Rule.Node} */ (/** @type {unknown} */ (specifier)),
						messageId: 'namedInternalImport',
						data: { source },
					})
				}
			},
		}
	},
}
