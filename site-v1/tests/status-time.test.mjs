import assert from 'node:assert/strict'
import { test } from 'node:test'

// 回归测试：app/utils/status/time.ts 在 temporal-polyfill@1.x 下必须能正常工作。
// 该文件原本写的是 0.x / @js-temporal/polyfill 时代的旧 API（Now.zonedDateTime、
// ZonedDateTime.plainDate 等），在 1.x 里这些成员已不存在，浏览器里一调用就抛 TypeError，
// 导致 /status 的日期文案与悬浮提示整块渲染失败。
import { formatDuration, formatInterval, formatTime } from '../app/utils/status/time.ts'

const DAY_START_1006 = 1_791_216_000 // 2026-10-06 00:00:00+08:00

test('formatTime 把秒级时间戳格式化为上海时区的日期', () => {
	assert.equal(formatTime(DAY_START_1006), '2026-10-06')
})

test('formatTime 带 showTime 时输出到秒', () => {
	assert.equal(formatTime(DAY_START_1006 + 3600 + 30, { showTime: true }), '2026-10-06 01:00:30')
})

test('formatTime 同时接受毫秒级时间戳', () => {
	assert.equal(formatTime(DAY_START_1006 * 1000), '2026-10-06')
})

test('formatTime 对当天时间戳只输出时刻', () => {
	const nowSeconds = Math.floor(Date.now() / 1000)
	assert.match(formatTime(nowSeconds, { showOnlyTimeIfToday: true }), /^\d{2}:\d{2}:\d{2}$/)
})

test('formatTime 对 0 与空值返回未知时间', () => {
	assert.equal(formatTime(0), '未知时间')
})

test('formatDuration 按天时分秒拼接并省略高位为零的字段', () => {
	assert.equal(formatDuration(90), '1分 30秒')
	assert.equal(formatDuration(3600 + 60 + 1), '1时 1分 1秒')
	assert.equal(formatDuration(86400 + 1), '1天 0时 0分 1秒')
})

test('formatInterval 归一化检测间隔', () => {
	assert.equal(formatInterval(5), '5s')
	assert.equal(formatInterval(60), '1m')
	assert.equal(formatInterval(90), '1m 30s')
	assert.equal(formatInterval(3600), '1h')
	assert.equal(formatInterval(3660), '1h 1m')
})
