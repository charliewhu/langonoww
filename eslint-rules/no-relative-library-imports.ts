import type { Rule } from 'eslint'

const RELATIVE_SPECIFIER = /^\.\.?(?:\/|$)/

const rule: Rule.RuleModule = {
	meta: {
		type: 'problem',
		docs: {
			description: 'Forbid relative imports in production library modules; use #lib paths instead.',
		},
		schema: [],
		messages: {
			relativeLibraryImport:
				"Import library modules with a '#lib/...' path instead of relative path '{{source}}'.",
		},
	},
	create(context) {
		const checkSource = (node: Rule.Node, sourceNode: unknown) => {
			const source =
				typeof sourceNode === 'object' && sourceNode !== null && 'value' in sourceNode
					? sourceNode.value
					: undefined
			if (typeof source !== 'string' || !RELATIVE_SPECIFIER.test(source)) return
			context.report({
				node,
				messageId: 'relativeLibraryImport',
				data: { source },
			})
		}

		return {
			ImportDeclaration(node) {
				checkSource(node, node.source)
			},
			ExportNamedDeclaration(node) {
				checkSource(node, node.source)
			},
			ExportAllDeclaration(node) {
				checkSource(node, node.source)
			},
			ImportExpression(node) {
				checkSource(node, node.source)
			},
		}
	},
}

export default rule
