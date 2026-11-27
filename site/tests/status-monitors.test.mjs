import assert from 'node:assert/strict'
import { test } from 'node:test'

// 被测对象：Cloudflare Pages Function 的站点监测逻辑（workerd 运行时，无额外依赖）
// 时间基准全部用 Asia/Shanghai(+08:00) 自然日，且刻意选 UTC 与上海日期不同的时刻，
// 用来暴露"按 UTC 切自然日"这类实现错误。
const MODULE = new URL('../functions/api/status/getMonitors.ts', import.meta.url).href

const DAY = 86_400

// 2026-10-06 03:20+08:00（= 2026-10-05T19:20:00Z，UTC 日期与上海日期不同）
const NOW = 1_791_228_000
// 上海各自然日 00:00 的 epoch 秒
const D_10_04 = 1_791_043_200
const D_10_05 = 1_791_129_600
const D_10_06 = 1_791_216_000
const D_10_07 = 1_791_302_400

test('按上海自然日生成统计窗口，而不是按 UTC 自然日', async () => {
	const { buildRanges } = await import(MODULE)
	const ranges = buildRanges(NOW, 3)

	assert.deepEqual(ranges.dayKeys, ['20261006', '20261005', '20261004'])
	assert.deepEqual(ranges.dayStarts, [D_10_06, D_10_05, D_10_04])
	assert.equal(ranges.start, D_10_04)
	assert.equal(ranges.end, D_10_07)
})

test('custom_uptime_ranges 逐日区间以 - 连接且末尾追加整段区间', async () => {
	const { buildRanges } = await import(MODULE)
	const ranges = buildRanges(NOW, 3)

	assert.equal(
		ranges.ranges,
		`${D_10_06}_${D_10_07}-${D_10_05}_${D_10_06}-${D_10_04}_${D_10_05}-${D_10_04}_${D_10_07}`,
	)
})

test('统计天数缺失时回退为 60 天窗口', async () => {
	const { buildRanges } = await import(MODULE)
	const ranges = buildRanges(NOW)

	assert.equal(ranges.dayKeys.length, 60)
	assert.equal(ranges.end - ranges.start, 60 * DAY)
})

function makeSite(overrides = {}) {
	return {
		id: 100,
		friendly_name: '主站',
		url: 'https://site.kr-zhan.top',
		status: 2,
		type: 1,
		interval: 300,
		custom_uptime_ranges: '99.631251-50.005555-99.9999-99.631251',
		logs: [],
		...overrides,
	}
}

test('逐日可用性按两位小数向下截断，序列由远及近排列', async () => {
	const { buildRanges, formatSiteData } = await import(MODULE)
	const result = formatSiteData({ monitors: [makeSite()] }, buildRanges(NOW, 3), true)
	const [site] = result.data

	assert.deepEqual(site.days.map(day => day.percent), [99.99, 50, 99.63])
	assert.deepEqual(site.days.map(day => day.date), [D_10_04, D_10_05, D_10_06])
	assert.equal(site.percent, 99.63)
})

test('跨 UTC 零点的宕机日志归入上海自然日当天，而不是 UTC 前一天', async () => {
	const { buildRanges, formatSiteData } = await import(MODULE)
	// 2026-10-06 01:00+08:00 = 2026-10-05T17:00:00Z
	const site = makeSite({ logs: [{ type: 1, datetime: '1791219600', duration: 60 }] })
	const result = formatSiteData({ monitors: [site] }, buildRanges(NOW, 3), true)
	const [data] = result.data

	assert.deepEqual(data.days.map(day => day.down.times), [0, 0, 1])
	assert.deepEqual(data.days.map(day => day.down.duration), [0, 0, 60])
})

test('只有 type 1 与 type 99 的日志计入宕机', async () => {
	const { buildRanges, formatSiteData } = await import(MODULE)
	const site = makeSite({
		logs: [
			{ type: 1, datetime: '1791219600', duration: 60 },
			{ type: 99, datetime: '1791219700', duration: 30 },
			{ type: 2, datetime: '1791219800', duration: 999 },
		],
	})
	const result = formatSiteData({ monitors: [site] }, buildRanges(NOW, 3), true)
	const [data] = result.data

	assert.equal(data.down.times, 2)
	assert.equal(data.down.duration, 90)
	assert.equal(data.days[2].down.times, 2)
})
