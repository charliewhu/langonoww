import type { Rule } from 'eslint'

const INTERNAL_SPECIFIER = /^(?:#lib(?:\/|$)|\.\.?(?:\/|$))/
const BARREL_FILE = /(?:^|\/)src\/lib\/(?:[^/]+\/)?index\.ts$/

const rule: Rule.RuleModule = {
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
			namedInternalReExport:
				"Re-export internal module '{{source}}' only from a library barrel (`src/lib/index.ts` or `src/lib/*/index.ts`).",
		},
	},
	create(context) {
		const isBarrelFile = BARREL_FILE.test(context.filename.replaceAll('\\', '/'))
		return {
			ImportDeclaration(node) {
				if ('importKind' in node && node.importKind === 'type') return
				const source = node.source.value
				if (typeof source !== 'string' || !INTERNAL_SPECIFIER.test(source)) return

				for (const specifier of node.specifiers) {
					if (specifier.type !== 'ImportSpecifier') continue
					if ('importKind' in specifier && specifier.importKind === 'type') continue
					context.report({
						node,
						messageId: 'namedInternalImport',
						data: { source },
					})
				}
			},
			ExportNamedDeclaration(node) {
				if (isBarrelFile || !node.source) return
				const source = node.source.value
				if (typeof source !== 'string' || !INTERNAL_SPECIFIER.test(source)) return
				if (node.specifiers.length === 0) return
				context.report({
					node,
					messageId: 'namedInternalReExport',
					data: { source },
				})
			},
		}
	},
}

export default rule
