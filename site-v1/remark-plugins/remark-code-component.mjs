// 运行时副本：nuxt.config 的 pluginPath 指向本文件。
// 原因同 rehype-meta-slots.mjs（Node < 22.18 无法原生 import .ts）。类型在 remark-code-component.ts。
import { visit } from 'unist-util-visit'

export default function remarkCodeComponent(components = {}) {
	return (tree) => {
		visit(tree, 'code', (node, index, parent) => {
			const options = components[node.lang ?? '']
			if (!options || !parent || index === undefined)
				return

			parent.children.splice(index, 1, {
				type: 'codeComponent',
				children: [],
				data: {
					hName: options.component,
					hProperties: { [options.prop]: node.value },
				},
			})
		})
	}
}
