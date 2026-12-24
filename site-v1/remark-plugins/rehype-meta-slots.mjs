// 运行时副本：nuxt.config 的 pluginPath 指向本文件。
// 原因：Node < 22.18 无法原生 import .ts，@nuxt/content 加载 .ts 备注插件会失败，
// 导致内容解析中断、内容页 404、SSG 预渲染被链接检查器中止。.mjs 可被任意 Node 直接加载。
// 类型定义与 declare module 增强仍在 rehype-meta-slots.ts 中，请勿删。
export function fromHast(node) {
	return {
		props: node.properties,
		type: 'minimark',
		value: node.children.map(hastToMinimarkNode).filter(v => v !== undefined),
	}
}

function hastToMinimarkNode(input) {
	if (input.type === 'comment' || input.type === 'doctype') {
		return undefined
	}
	if (input.type === 'text' || input.type === 'raw') {
		return input.value
	}

	if (input.tagName === 'code' && input.properties?.className && (input.properties.className).length === 0) {
		delete input.properties.className
	}

	return [
		input.tagName,
		input.properties || {},
		...(input.children || []).map(hastToMinimarkNode).filter(v => v !== undefined),
	]
}

export default function rehypeMetaSlots() {
	return (tree, file) => {
		file.data.slots ??= {}

		for (let i = 0; i < tree.children.length; i++) {
			const node = tree.children[i]

			if (node.type === 'element' && node.tagName.startsWith('meta-')) {
				const metaName = node.tagName.slice('meta-'.length)
				file.data.slots[metaName] = fromHast(node)

				tree.children.splice(i, 1)
				i--
			}
		}
	}
}
