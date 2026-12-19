import type { Rule } from 'eslint'

const RECURSION_TERM = /\b(?:recursive(?:ly)?|recursion|self[- ]reference)\b/i
const INFERENCE_TERM =
	/\b(?:infer(?:s|red|ring|ence|ential)?|return\s+type|annotat(?:e|ed|es|ing|ion))\b/i
const EXPLANATION_TERM =
	/\b(?:requir(?:e|es|ed|ing)|needs?|needed|prevents?|prevented|cannot|can't|breaks?|fails?|must|explicit|circular|because|forces?|forced|avoids?)\b/i
const NEGATED_RECURSION =
	/\b(?:no|not|never|without|doesn'?t|does\s+not|isn'?t|is\s+not)\s+(?:(?:a|an|any|the|need|for|of|using|use|to\s+use)\s+)*(?:recursive|recursion|self[- ]reference)\b|\b(?:recursive|recursion|self[- ]reference)(?:\s+(?:inference|annotation))*\s+(?:is|are|was|were)?\s*(?:not|never)\s+(?:needed|required|necessary|used|applicable)\b/i

const ALLOWED_EXCEPTIONS =
	'interface and other signature-only contexts (ambient declarations, overload signatures, abstract members), type predicates, and recursive inference justified by an adjacent leading explanatory comment'

type Range = readonly [number, number]

type MaybeLocated = {
	range?: Range
	loc?: {
		start: { line: number; column: number }
		end: { line: number }
	} | null
}

type CommentLike = MaybeLocated & { value?: string }

type ReturnTypedFunction = MaybeLocated & {
	returnType?: { typeAnnotation?: { type?: string } }
	loc?: { start: { line: number } } | null
}

const rule: Rule.RuleModule = {
	meta: {
		type: 'problem',
		docs: {
			description:
				'Forbid explicit function return type annotations except documented exceptions: interface/type/ambient/overload/abstract signatures, type predicates, and recursive inference justified by an adjacent leading explanatory comment.',
		},
		schema: [],
		messages: {
			explicitReturnType: `Remove the explicit function return type and let TypeScript infer it. Allowed exceptions: ${ALLOWED_EXCEPTIONS}. The recursive-inference comment must be on the line directly before the declaration or a leading comment on its first line, must not be negated, and must explain why inference fails (e.g. "Recursive inference requires an explicit return type.").`,
		},
	},
	create(context) {
		const sourceCode = context.sourceCode

		const isLeadingComment = (comment: CommentLike, node: MaybeLocated) => {
			const commentRange = comment.range
			const nodeRange = node.range
			const commentLoc = comment.loc
			const nodeStartLine = node.loc?.start.line
			if (!commentRange || !nodeRange || !commentLoc || nodeStartLine === undefined) return false
			if (commentRange[1] > nodeRange[0]) return false
			const linePrefix = sourceCode.lines[commentLoc.start.line - 1].slice(
				0,
				commentLoc.start.column,
			)
			if (linePrefix.trim() !== '') return false
			return commentLoc.end.line === nodeStartLine - 1 || commentLoc.end.line === nodeStartLine
		}

		const justifiesRecursiveInference = (comment: CommentLike) => {
			const value = comment.value
			if (typeof value !== 'string') return false
			if (NEGATED_RECURSION.test(value)) return false
			if (!RECURSION_TERM.test(value)) return false
			if (!INFERENCE_TERM.test(value)) return false
			if (!EXPLANATION_TERM.test(value)) return false
			const words = value.match(/[A-Za-z][\w'-]*/g) ?? []
			return words.length >= 4
		}

		const hasRecursiveInferenceComment = (node: MaybeLocated) =>
			sourceCode
				.getAllComments()
				.some((comment) => justifiesRecursiveInference(comment) && isLeadingComment(comment, node))

		const check = (node: Rule.Node) => {
			const fn = node as ReturnTypedFunction
			if (!fn.returnType) return
			const annotatedType = fn.returnType.typeAnnotation?.type
			if (annotatedType === 'TSTypePredicate') return
			if (hasRecursiveInferenceComment(fn)) return
			context.report({ node, messageId: 'explicitReturnType' })
		}

		return {
			// Overload, ambient and abstract signatures parse as TSDeclareFunction or
			// TSEmptyBodyFunctionExpression, which these selectors do not visit.
			'FunctionDeclaration, FunctionExpression, ArrowFunctionExpression': check,
		}
	},
}

export default rule
