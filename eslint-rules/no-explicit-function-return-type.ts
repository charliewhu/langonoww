import type { Rule } from 'eslint'

const RECURSIVE_INFERENCE_COMMENT = /\brecursive\s+inference\b/i

type MaybeReturnTyped = {
	returnType?: { typeAnnotation?: { type?: string } }
	body?: unknown
	loc?: { start: { line: number } }
}

const rule: Rule.RuleModule = {
	meta: {
		type: 'problem',
		docs: {
			description: 'Forbid explicit function return type annotations except documented exceptions.',
		},
		schema: [],
		messages: {
			explicitReturnType:
				'Remove the explicit function return type and let TypeScript infer it. Allowed exceptions: overload signatures, type predicates, and recursive inference justified by an adjacent comment mentioning "recursive inference".',
		},
	},
	create(context) {
		const sourceCode = context.sourceCode

		const hasRecursiveInferenceComment = (node: MaybeReturnTyped) => {
			const startLine = node.loc?.start.line
			if (startLine === undefined) return false
			return sourceCode.getAllComments().some((comment) => {
				if (!RECURSIVE_INFERENCE_COMMENT.test(comment.value)) return false
				const commentEndLine = comment.loc?.end.line
				const commentStartLine = comment.loc?.start.line
				if (commentEndLine === undefined || commentStartLine === undefined) return false
				return commentEndLine === startLine - 1 || commentStartLine === startLine
			})
		}

		const check = (node: Rule.Node) => {
			const fn = node as unknown as MaybeReturnTyped
			if (!fn.returnType) return
			// Overload and ambient signatures have no body.
			if (fn.body === null || fn.body === undefined) return
			const annotatedType = fn.returnType.typeAnnotation?.type
			if (annotatedType === 'TSTypePredicate') return
			if (hasRecursiveInferenceComment(fn)) return
			context.report({ node, messageId: 'explicitReturnType' })
		}

		return {
			'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression': check,
		}
	},
}

export default rule
