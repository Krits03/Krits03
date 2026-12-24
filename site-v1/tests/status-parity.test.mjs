import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Temporal } from 'temporal-polyfill'

// 差异对比测试：Pages Function 的手工移植实现必须与仓库里基于 Temporal 的原实现逐字段等价，
// 否则前端 StatusCards 的色块、悬停提示与统计数字会与 test-site 上的表现不一致。
import { formatSiteData as originalFormat } from '../app/utils/status/format.ts'
import { buildRanges, formatSiteData as workerFormat } from '../functions/api/status/getMonitors.ts'

const NOW = 1_791_228_000 // 2026-10-06 03:20+08:00

// 复刻 server/api/status/getMonitors.post.ts 里给原实现准备的日期数组
function originalDates(nowSeconds, countDays) {
	const today = Temporal.Instant
		.fromEpochMilliseconds(nowSeconds * 1000)
		.toZonedDateTimeISO('Asia/Shanghai')
		.toPlainDate()
	const dates = []
	for (let i = 0; i < countDays; i++)
		dates.push(today.subtract({ days: i }))
	return dates
}

function rangesString(countDays, factor) {
	const perDay = []
	for (let i = 0; i < countDays; i++)
		perDay.push((100 - ((i * factor) % 7) / 3).toFixed(6))
	return `${perDay.join('-')}-${(100 - factor / 9).toFixed(6)}`
}

const fixtures = {
	多状态混合: {
		stat: 'ok',
		monitors: [
			{
				id: 1,
				friendly_name: '主站',
				url: 'https://site.kr-zhan.top',
				status: 2,
				type: 1,
				interval: 300,
				custom_uptime_ranges: rangesString(60, 3),
				logs: [
					{ type: 1, datetime: '1791216000', duration: 12 }, // 10-06 00:00+08 整点
					{ type: 1, datetime: '1791292319', duration: 30 }, // 10-06 23:59:59+08
					{ type: 99, datetime: '1791219600', duration: 45 }, // 跨 UTC 零点
					{ type: 2, datetime: '1791219600', duration: 999 }, // 恢复，不计入
					{ type: 1, datetime: '1791000000', duration: 5 }, // 窗口外
				],
			},
			{ id: 2, friendly_name: '图床', status: 8, type: 2, interval: 60, custom_uptime_ranges: rangesString(60, 5) },
			{ id: 3, status: 9, type: 3, interval: 3600, custom_uptime_ranges: rangesString(60, 11), logs: [] },
			{ id: 4, friendly_name: '暂停的', status: 0, type: 4, interval: 600, custom_uptime_ranges: rangesString(60, 13) },
			{ id: 5, friendly_name: '未检查的', status: 1, type: 5, interval: 1200, logs: [{ type: 1, datetime: '1791220000', duration: 3 }] },
		],
	},
	缺少区间字段: {
		stat: 'ok',
		monitors: [
			{ id: 6, friendly_name: '无区间', status: 2, type: 1, interval: 300 },
			{ id: 7, friendly_name: '空区间', status: 2, type: 1, interval: 300, custom_uptime_ranges: '' },
			{ id: 8, friendly_name: '区间不足', status: 2, type: 1, interval: 300, custom_uptime_ranges: '99.5-98.2' },
		],
	},
}

for (const [name, payload] of Object.entries(fixtures)) {
	for (const countDays of [60, 30, 1]) {
		for (const showLink of [true, false]) {
			test(`原实现与移植实现等价：${name} / ${countDays} 天 / showLink=${showLink}`, () => {
				const expected = originalFormat(payload, originalDates(NOW, countDays), showLink)
				const actual = workerFormat(payload, buildRanges(NOW, countDays), showLink)
				if (!assert.ok(expected && actual))
					return
				// timestamp 取当前时间，两边必然不同，比对前对齐
				assert.deepEqual({ ...actual, timestamp: 0 }, { ...expected, timestamp: 0 })
			})
		}
	}
}

test('响应里没有 monitors 时两边都返回 undefined', () => {
	assert.equal(workerFormat({}, buildRanges(NOW, 3), true), undefined)
	assert.equal(originalFormat({}, originalDates(NOW, 3), true), undefined)
})
