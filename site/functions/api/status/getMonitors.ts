/**
 * 站点状态监测 - Cloudflare Pages Function
 *
 * 为什么需要这个文件：
 *   Krits03/blog 以 `nuxt generate` 的纯静态产物部署在 Cloudflare Pages，
 *   没有 Node 运行时，`server/api/status/getMonitors.post.ts` 这类 POST 路由不会被部署，
 *   因此前端 POST /api/status/getMonitors 会被 CDN 直接拒绝（405）。
 *   这里用 Pages Function 提供同路径、同方法、同响应结构的实现，静态流水线保持不变。
 *
 * 运行环境为 workerd：不依赖 Temporal、pinia 或任何 Nuxt 自动导入，
 * 日期计算按 Asia/Shanghai 固定 +08:00 偏移实现（该地区 1991 年后无夏令时，与真实时区一致）。
 *
 * 环境变量（在 Cloudflare Pages 项目的 Settings → Environment variables 配置）：
 *   API_KEY        UptimeRobot Read-only API Key（必填）
 *   API_URL        UptimeRobot API 地址（可选，默认官方地址）
 *   COUNT_DAYS     统计天数（可选，默认 60，需与构建期的同名变量一致）
 *   SHOW_LINK      是否返回站点跳转链接（可选，默认 true）
 *   STATUS_CACHE_TTL  缓存有效期，毫秒（可选，默认 60000）
 */

const DAY_SECONDS = 86_400
/** Asia/Shanghai 相对 UTC 的固定偏移（秒），1991 年后无夏令时 */
const TZ_OFFSET_SECONDS = 8 * 3600
const DEFAULT_COUNT_DAYS = 60
const DEFAULT_CACHE_TTL = 60 * 1000

export interface StatusRanges {
	/** 逐日日期键，从最近一天开始倒序，形如 20261006 */
	dayKeys: string[]
	/** 与 dayKeys 对应的上海自然日 00:00 的 epoch 秒 */
	dayStarts: number[]
	/** 统计窗口起点（最远那天的 00:00） */
	start: number
	/** 统计窗口终点（明天的 00:00） */
	end: number
	/** UptimeRobot 的 custom_uptime_ranges 参数 */
	ranges: string
}

function pad(value: number): string {
	return value < 10 ? `0${value}` : String(value)
}

/** epoch 秒 → 上海时区的 YYYYMMDD */
function toDayKey(epochSeconds: number): string {
	const shifted = new Date((epochSeconds + TZ_OFFSET_SECONDS) * 1000)
	return `${shifted.getUTCFullYear()}${pad(shifted.getUTCMonth() + 1)}${pad(shifted.getUTCDate())}`
}

/**
 * 生成最近 countDays 天的统计窗口
 * 自然日边界以 Asia/Shanghai 为准，而非 UTC
 */
export function buildRanges(now: number, countDays: number = DEFAULT_COUNT_DAYS): StatusRanges {
	const todayStart = Math.floor((now + TZ_OFFSET_SECONDS) / DAY_SECONDS) * DAY_SECONDS - TZ_OFFSET_SECONDS

	const dayStarts: number[] = []
	const dayKeys: string[] = []
	for (let i = 0; i < countDays; i++) {
		const start = todayStart - i * DAY_SECONDS
		dayStarts.push(start)
		dayKeys.push(toDayKey(start))
	}

	const start = dayStarts[dayStarts.length - 1]
	const end = todayStart + DAY_SECONDS

	const parts = dayStarts.map(value => `${value}_${value + DAY_SECONDS}`)
	parts.push(`${start}_${end}`)

	return { dayKeys, dayStarts, start, end, ranges: parts.join('-') }
}

/** UptimeRobot 单个监控项日志的最小结构 */
interface UptimeLog {
	type?: number
	datetime?: string | number
	duration?: string | number
}

/** UptimeRobot 单个监控项的最小结构 */
interface UptimeMonitor {
	id?: number
	friendly_name?: string
	url?: string
	status?: number
	type?: number
	interval?: number
	custom_uptime_ranges?: string | number[]
	logs?: UptimeLog[]
}

interface UptimeResponse {
	stat?: string
	monitors?: UptimeMonitor[]
	error?: { message?: string }
}

export interface SiteDaysStatus {
	date?: number
	percent: number
	down: {
		times: number
		duration: number
	}
}

export interface SiteStatusType extends SiteDaysStatus {
	id: number
	name: string
	status: number
	type: number
	interval: number
	days: SiteDaysStatus[]
	url?: string
}

export interface MonitorsDataResult {
	status: {
		count: number
		ok: number
		error: number
		unknown: number
	}
	data: SiteStatusType[]
	timestamp: number
}

/** 保留两位小数向下截断，避免 99.999% 显示成 100% */
function floorPercent(value: unknown): number {
	return Math.floor(Number(value || 0) * 100) / 100
}

/**
 * 将 UptimeRobot 原始响应整理成监测页需要的结构
 * 逐日序列与 app/utils/status/format.ts 保持一致：由远及近，末位为区间总计
 */
export function formatSiteData(
	response: UptimeResponse,
	ranges: StatusRanges,
	showLink = true,
): MonitorsDataResult | undefined {
	if (!response?.monitors)
		return undefined

	const formatData: SiteStatusType[] = response.monitors.map((site): SiteStatusType => {
		const values = String(site.custom_uptime_ranges || '').split('-')
		const percent = floorPercent(values.pop())

		const dailyData: SiteDaysStatus[] = []
		const timeMap = new Map<string, number>()

		ranges.dayKeys.forEach((key, index) => {
			timeMap.set(key, index)
			dailyData[index] = {
				date: ranges.dayStarts[index],
				percent: floorPercent(values[index]),
				down: { times: 0, duration: 0 },
			}
		})

		const total = { times: 0, duration: 0 }
		site?.logs?.forEach((log) => {
			if (log?.type !== 1 && log?.type !== 99)
				return
			const dateIndex = timeMap.get(toDayKey(Number(log?.datetime)))
			if (dateIndex !== undefined && dailyData[dateIndex]) {
				dailyData[dateIndex].down.times += 1
				dailyData[dateIndex].down.duration += Number(log.duration || 0)
			}
			total.times += 1
			total.duration += Number(log.duration || 0)
		})

		return {
			id: site.id as number,
			name: site?.friendly_name || '未命名站点',
			url: showLink ? site?.url : undefined,
			status: site?.status ?? 8,
			type: site?.type ?? 1,
			interval: site?.interval ?? 0,
			percent,
			days: dailyData.reverse(),
			down: total,
		}
	})

	return {
		status: formatData.reduce(
			(acc, site) => {
				if (site.status === 2)
					acc.ok++
				else if (site.status === 8 || site.status === 9)
					acc.error++
				else if (site.status === 0 || site.status === 1)
					acc.unknown++
				return acc
			},
			{ count: formatData.length, ok: 0, error: 0, unknown: 0 },
		),
		data: formatData,
		timestamp: Date.now(),
	}
}

export interface MonitorsResult {
	code: number
	message: string
	source: 'cache' | 'api'
	data: MonitorsDataResult | undefined
}

/** Cloudflare Pages 环境变量，命名与 imsyy/site-status 及仓库内 server 端配置保持一致 */
export interface StatusEnv {
	API_KEY?: string
	STATUS_API_KEY?: string
	API_URL?: string
	STATUS_API_URL?: string
	COUNT_DAYS?: string
	STATUS_COUNT_DAYS?: string
	SHOW_LINK?: string
	STATUS_SHOW_LINK?: string
	STATUS_CACHE_TTL?: string
}

interface PagesContext {
	request: Request
	env?: StatusEnv
	/** 仅供测试注入上游响应，workerd 与 Node 都会走 globalThis.fetch */
	fetch?: typeof globalThis.fetch
}

interface CacheEntry {
	value: MonitorsDataResult
	expireAt: number
}

/**
 * isolate 内的轻量 TTL 缓存，对应 server/utils/status-cache.ts
 * 冷启动或跨 isolate 时退化为一次真实请求，语义与原内存缓存一致
 */
const cache = new Map<string, CacheEntry>()

function readConfig(env: StatusEnv) {
	return {
		apiKey: env.API_KEY || env.STATUS_API_KEY || '',
		apiUrl: env.API_URL || env.STATUS_API_URL || 'https://api.uptimerobot.com/v2/',
		countDays: Number(env.COUNT_DAYS || env.STATUS_COUNT_DAYS || DEFAULT_COUNT_DAYS),
		showLink: (env.SHOW_LINK ?? env.STATUS_SHOW_LINK) !== 'false',
		cacheTTL: Number(env.STATUS_CACHE_TTL ?? DEFAULT_CACHE_TTL),
	}
}

function jsonResponse(result: MonitorsResult, status: number): Response {
	return new Response(JSON.stringify(result), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8' },
	})
}

/**
 * POST /api/status/getMonitors
 * 响应结构与错误语义对齐 server/api/status/getMonitors.post.ts，前端 helper 无需区分两种部署
 */
export async function onRequestPost(context: PagesContext): Promise<Response> {
	const { request, env = {}, fetch: fetchImpl = globalThis.fetch } = context
	const { apiKey, apiUrl, countDays, showLink, cacheTTL } = readConfig(env)
	// 手动刷新带 x-status-force，跳过读缓存直接回源，保证“更新于”时间戳确实前进
	const force = request?.headers?.get('x-status-force') === '1'

	if (!apiKey) {
		return jsonResponse(
			{
				code: 500,
				message: '未配置 UptimeRobot API Key，请设置环境变量 API_KEY',
				source: 'api',
				data: undefined,
			},
			500,
		)
	}

	const cacheKey = `site-status-data:${apiKey}:${countDays}:${showLink}`
	const cached = force ? undefined : cache.get(cacheKey)
	if (cached && Date.now() <= cached.expireAt) {
		return jsonResponse(
			{ code: 200, message: 'success', source: 'cache', data: cached.value },
			200,
		)
	}

	try {
		const ranges = buildRanges(Math.floor(Date.now() / 1000), countDays)

		const response = await fetchImpl(`${apiUrl}getMonitors`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({
				api_key: apiKey,
				format: 'json',
				logs: 1,
				log_types: '1-2',
				logs_start_date: ranges.start,
				logs_end_date: ranges.end,
				custom_uptime_ranges: ranges.ranges,
			}),
		})

		const result = (await response.json()) as UptimeResponse

		if (result?.stat === 'fail') {
			const errorMsg = result?.error?.message || 'UptimeRobot API 返回失败'
			throw new Error(`UptimeRobot API 错误: ${errorMsg}`)
		}

		const data = formatSiteData(result, ranges, showLink)
		if (!data)
			throw new Error('站点数据为空，请检查 API Key 是否有监控站点')

		if (cacheTTL > 0)
			cache.set(cacheKey, { value: data, expireAt: Date.now() + cacheTTL })

		return jsonResponse({ code: 200, message: 'success', source: 'api', data }, 200)
	}
	catch (error) {
		console.error('获取监控数据失败:', error)
		return jsonResponse(
			{
				code: 500,
				message: error instanceof Error ? error.message : '未知错误',
				source: 'api',
				data: undefined,
			},
			500,
		)
	}
}
