import assert from 'node:assert/strict'
import { test } from 'node:test'

// 手动刷新的两条约束：
// 1) 同一浏览器 1 分钟内只允许一次手动刷新（自动刷新不受此限制）
// 2) 手动刷新必须带上绕缓存的标记，否则服务端 isolate 缓存会让"更新于"时间戳原地不动
import { getSiteData, manualRefreshDelay } from '../app/utils/status/helper.ts'

const MINUTE = 60_000

test('首次手动刷新没有冷却', () => {
	assert.equal(manualRefreshDelay(1_791_250_000_000, 0), 0)
})

test('距上次不足 1 分钟时返回剩余等待毫秒', () => {
	const last = 1_791_250_000_000
	assert.equal(manualRefreshDelay(last + 1_000, last), MINUTE - 1_000)
	assert.equal(manualRefreshDelay(last + 59_999, last), 1)
})

test('满 1 分钟即解除冷却', () => {
	const last = 1_791_250_000_000
	assert.equal(manualRefreshDelay(last + MINUTE, last), 0)
	assert.equal(manualRefreshDelay(last + MINUTE + 5_000, last), 0)
})

test('冷却窗口可覆盖，便于测试与后续调整', () => {
	assert.equal(manualRefreshDelay(1_000, 0, 30_000), 0)
	assert.equal(manualRefreshDelay(9_000, 1_000, 30_000), 22_000)
})

test('手动刷新请求带上绕缓存标记，自动刷新不带', async () => {
	const calls = []
	globalThis.$fetch = async (url, options) => {
		calls.push({ url, options })
		return {
			code: 200,
			message: 'success',
			source: 'api',
			data: { status: { count: 1, ok: 1, error: 0, unknown: 0 }, data: [], timestamp: 1 },
		}
	}

	const patched = []
	globalThis.useStatusStore = () => ({
		siteStatus: 'normal',
		siteData: undefined,
		errorMessage: '',
		$patch: p => patched.push(p),
	})

	await getSiteData({ force: true })
	await getSiteData()

	assert.equal(calls.length, 2)
	assert.equal(calls[0].url, '/api/status/getMonitors')
	assert.equal(calls[0].options.method, 'POST')
	assert.equal(calls[0].options.headers['x-status-force'], '1')

	// 不带 force 时不能意外注入头部，否则会击穿本应生效的缓存
	assert.equal(calls[1].options.headers?.['x-status-force'], undefined)

	// 两次都应把数据写回 store，供"更新于"时间戳渲染
	assert.equal(patched.length, 2)
	assert.equal(patched[0].siteStatus, 'normal')
})
