import { visit } from 'unist-util-visit'

/** Parse demo code blocks at build time; preview and body share the later MDC transforms. */
export default function remarkDemo() {
	const parse = this.parser

	this.parser = (document, file) => {
		const tree = parse(document, file)

		visit(tree, 'code', (node, index, parent) => {
			if (node.lang !== 'demo' || !parent || index === undefined)
				return

			parent.children[index] = {
				type: 'containerComponent',
				name: 'demo',
				attributes: { raw: node.value, meta: node.meta ?? '' },
				children: this.parse(node.value).children,
			}
		})

		return tree
	}
}
