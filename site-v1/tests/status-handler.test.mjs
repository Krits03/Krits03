import assert from 'node:assert/strict'
import { test } from 'node:test'

// Pages Function 的 HTTP 层行为必须与 server/api/status/getMonitors.post.ts 保持一致：
// 同样的 { code, message, source, data } 结构、同样的错误语义，前端 helper 不用改。
const MODULE = new URL('../functions/api/status/getMonitors.ts', import.meta.url).href

const PAYLOAD = {
	stat: 'ok',
	monitors: [
		{
			id: 1,
			friendly_name: '主站',
			url: 'https://site.kr-zhan.top',
			status: 2,
			type: 1,
			interval: 300,
			custom_uptime_ranges: '100-100',
		},
	],
}

function postRequest() {
	return new Request('https://site.kr-zhan.top/api/status/getMonitors', { method: 'POST' })
}

// 每次用独立 apiKey 隔离模块级缓存，避免用例互相污染
function makeContext(env, fetchImpl) {
	return { request: postRequest(), env, fetch: fetchImpl }
}

function stubFetch(payload = PAYLOAD, capture = {}) {
	return async (url, init) => {
		capture.url = url
		capture.init = init
		capture.calls = (capture.calls || 0) + 1
		return new Response(JSON.stringify(payload), {
			status: 200,
			headers: { 'content-type': 'application/json' },
		})
	}
}

test('缺少 API_KEY 时返回 500 并给出与原实现一致的提示', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const response = await onRequestPost(makeContext({ COUNT_DAYS: '3' }, stubFetch(PAYLOAD, capture)))
	const body = await response.json()

	assert.equal(response.status, 500)
	assert.equal(body.code, 500)
	assert.equal(body.message, '未配置 UptimeRobot API Key，请设置环境变量 API_KEY')
	assert.equal(body.data, undefined)
	assert.equal(capture.calls, undefined) // 没有 key 不应该请求上游
})

test('成功时返回 200、source=api 与整理后的站点数据', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-ok-${Math.random()}`
	const context = makeContext({ API_KEY: apiKey, COUNT_DAYS: '3' }, stubFetch(PAYLOAD, capture))

	const body = await (await onRequestPost(context)).json()

	assert.equal(body.code, 200)
	assert.equal(body.message, 'success')
	assert.equal(body.source, 'api')
	assert.equal(body.data.status.count, 1)
	assert.equal(body.data.status.ok, 1)
	assert.equal(body.data.data[0].name, '主站')
	assert.equal(body.data.data[0].days.length, 3)
})

test('请求上游时带上 api_key 与按上海自然日生成的区间参数', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-args-${Math.random()}`
	await onRequestPost(makeContext({ API_KEY: apiKey, COUNT_DAYS: '3' }, stubFetch(PAYLOAD, capture)))

	assert.equal(capture.url, 'https://api.uptimerobot.com/v2/getMonitors')
	assert.equal(capture.init.method, 'POST')
	// UptimeRobot 靠 Content-Type 判断请求体是 JSON，ofetch 原本会自动带上，手写 fetch 必须显式声明
	assert.match(capture.init.headers['content-type'], /application\/json/)
	const sent = JSON.parse(capture.init.body)
	assert.equal(sent.api_key, apiKey)
	assert.equal(sent.logs, 1)
	assert.equal(sent.log_types, '1-2')
	// 3 个逐日区间 + 1 个整段区间，且全部以 +08:00 自然日对齐
	const parts = sent.custom_uptime_ranges.split('-')
	assert.equal(parts.length, 4)
	parts.forEach((part, index) => {
		const [from, to] = part.split('_').map(Number)
		assert.equal((from + 28800) % 86400, 0)
		// 末段是整个统计窗口，跨度等于天数
		assert.equal(to - from, index === parts.length - 1 ? 3 * 86400 : 86400)
	})
})

test('上游 stat=fail 时透出原始错误信息并返回 500', async () => {
	const { onRequestPost } = await import(MODULE)
	const apiKey = `key-fail-${Math.random()}`
	const failing = async () => new Response(JSON.stringify({ stat: 'fail', error: { message: 'Invalid API key' } }), { status: 200 })

	const body = await (await onRequestPost(makeContext({ API_KEY: apiKey, COUNT_DAYS: '3' }, failing))).json()

	assert.equal(body.code, 500)
	assert.match(body.message, /UptimeRobot API 错误: Invalid API key/)
})

test('响应里没有 monitors 时按数据为空报错', async () => {
	const { onRequestPost } = await import(MODULE)
	const apiKey = `key-empty-${Math.random()}`
	const body = await (await onRequestPost(makeContext({ API_KEY: apiKey, COUNT_DAYS: '3' }, stubFetch({ stat: 'ok' })))).json()

	assert.equal(body.code, 500)
	assert.match(body.message, /站点数据为空/)
})

test('缓存在 TTL 内命中，上游只被调用一次', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-cache-${Math.random()}`
	const env = { API_KEY: apiKey, COUNT_DAYS: '3', STATUS_CACHE_TTL: '60000' }

	const first = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()
	const second = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()

	assert.equal(first.source, 'api')
	assert.equal(second.source, 'cache')
	assert.equal(capture.calls, 1)
	assert.deepEqual(second.data.data, first.data.data)
})

test('TTL 为 0 时不写缓存，每次都请求上游', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-nocache-${Math.random()}`
	const env = { API_KEY: apiKey, COUNT_DAYS: '3', STATUS_CACHE_TTL: '0' }

	const first = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()
	const second = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()

	assert.equal(first.source, 'api')
	assert.equal(second.source, 'api')
	assert.equal(capture.calls, 2)
})

test('响应头声明 JSON，避免被当成 HTML', async () => {
	const { onRequestPost } = await import(MODULE)
	const apiKey = `key-ctype-${Math.random()}`
	const response = await onRequestPost(makeContext({ API_KEY: apiKey, COUNT_DAYS: '3' }, stubFetch(PAYLOAD)))

	assert.match(response.headers.get('content-type'), /application\/json/)
})

test('带 x-status-force 时跳过缓存直接回源', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-skip-${Math.random()}`
	const env = { API_KEY: apiKey, COUNT_DAYS: '3', STATUS_CACHE_TTL: '60000' }

	const first = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()
	const forcedRequest = new Request('https://site.kr-zhan.top/api/status/getMonitors', {
		method: 'POST',
		headers: { 'x-status-force': '1' },
	})
	const forced = await (await onRequestPost({ request: forcedRequest, env, fetch: stubFetch(PAYLOAD, capture) })).json()

	assert.equal(first.source, 'api')
	assert.equal(forced.source, 'api')
	assert.equal(capture.calls, 2)
})

test('force 回源的结果仍写入缓存，后续自动刷新可以命中', async () => {
	const { onRequestPost } = await import(MODULE)
	const capture = {}
	const apiKey = `key-rewrite-${Math.random()}`
	const env = { API_KEY: apiKey, COUNT_DAYS: '3', STATUS_CACHE_TTL: '60000' }
	const forcedRequest = () => new Request('https://site.kr-zhan.top/api/status/getMonitors', {
		method: 'POST',
		headers: { 'x-status-force': '1' },
	})

	const forced = await (await onRequestPost({ request: forcedRequest(), env, fetch: stubFetch(PAYLOAD, capture) })).json()
	const later = await (await onRequestPost(makeContext(env, stubFetch(PAYLOAD, capture)))).json()

	assert.equal(forced.source, 'api')
	assert.equal(later.source, 'cache')
	assert.equal(capture.calls, 1)
})
