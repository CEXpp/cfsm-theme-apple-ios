import { ONLINE_THRESHOLD_MS } from './constants.js'

export function normalizeTimestamp(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback
  if (typeof value === 'string' && !/^\d+(\.\d+)?$/.test(value.trim())) {
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : fallback
  }
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return fallback
  return num < 10_000_000_000 ? Math.round(num * 1000) : Math.round(num)
}

/**
 * 在线判定：(Date.now() - last_updated) < 5 分钟
 */
export function isServerOnline(server, nowMs = Date.now()) {
  const lastUpdated = normalizeTimestamp(server?.last_updated ?? server?.report_timestamp, 0)
  if (!lastUpdated) return false
  return (nowMs - lastUpdated) < ONLINE_THRESHOLD_MS
}

/**
 * 字节格式化（流量单位 B，网速 B/s）
 */
export function formatBytes(bytes, decimals = 1) {
  const num = Number(bytes)
  if (!Number.isFinite(num) || num <= 0) return '0 B'
  const k = 1024
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
  const idx = Math.max(0, Math.min(Math.floor(Math.log(num) / Math.log(k)), units.length - 1))
  const val = num / Math.pow(k, idx)
  return `${idx === 0 ? Math.round(val) : val.toFixed(decimals)} ${units[idx]}`
}

export function formatSpeed(bytesPerSec) {
  return `${formatBytes(bytesPerSec, 1)}/s`
}

/**
 * ram / disk 单位是 MB
 */
export function formatMegabytes(mb, decimals = 1) {
  const num = Number(mb)
  if (!Number.isFinite(num) || num <= 0) return '0 MB'
  return formatBytes(num * 1024 * 1024, decimals)
}

export function clampPercent(val) {
  const n = Number(val)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, n))
}

/**
 * ping/loss 三态语义（严格遵守规范）：
 * - false / 'false' / undefined：未配置/未取样 -> 返回 { state: 'disabled', value: false }
 * - null / ''：本轮探测超时 -> 返回 { state: 'timeout', value: null }
 * - 数值（包括 0！0ms 或 0% 丢包是有效值）：返回 { state: 'ok', value: number }
 */
export function parseProbeTriState(raw) {
  if (raw === undefined || raw === false || raw === 'false') {
    return { state: 'disabled', value: false }
  }
  if (raw === null || raw === '' || raw === 'null') {
    return { state: 'timeout', value: null }
  }
  const num = Number(raw)
  if (!Number.isFinite(num)) {
    return { state: 'timeout', value: null }
  }
  return { state: 'ok', value: num }
}

/**
 * GPU 只用 gpu_info：WS 实时为数组 [{id, name, info}]，REST / 历史行可能为 JSON 字符串
 */
export function parseGpuList(raw) {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return raw.filter((item) => item && typeof item === 'object')
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    if (!trimmed || trimmed === '[]') return []
    try {
      const parsed = JSON.parse(trimmed)
      return Array.isArray(parsed) ? parsed.filter((item) => item && typeof item === 'object') : []
    } catch {
      return []
    }
  }
  return []
}

/**
 * disk（磁盘 IO）对象校验：缺失或非有效对象时不渲染磁盘 IO 图表
 */
const DISK_IO_KEYS = ['read_bps', 'write_bps', 'read_iops', 'write_iops', 'await_ms', 'util']
export function hasValidDiskIo(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) return false
  const d = source.disk
  if (!d || typeof d !== 'object' || Array.isArray(d)) return false
  return DISK_IO_KEYS.some((k) => {
    if (!Object.prototype.hasOwnProperty.call(d, k)) return false
    const n = Number(d[k])
    return Number.isFinite(n)
  })
}

export function readDiskIo(source) {
  if (!hasValidDiskIo(source)) return null
  const d = source.disk
  return {
    read_bps: Number(d.read_bps) || 0,
    write_bps: Number(d.write_bps) || 0,
    read_iops: Number(d.read_iops) || 0,
    write_iops: Number(d.write_iops) || 0,
    await_ms: Number(d.await_ms) || 0,
    util: Number(d.util) || 0
  }
}

/**
 * 月流量与配额计算（traffic_limit 支持纯数字 GB 或带 TB/GB/MB 后缀）
 */
export function parseTrafficLimitBytes(limitRaw) {
  const str = String(limitRaw ?? '').trim().toUpperCase()
  if (!str) return 0
  const match = str.match(/^([\d.]+)\s*(TB|T|GB|G|MB|M)?$/)
  if (!match) {
    const fallback = Number.parseFloat(str)
    return Number.isFinite(fallback) && fallback > 0 ? fallback * 1024 ** 3 : 0
  }
  const num = Number.parseFloat(match[1])
  if (!Number.isFinite(num) || num <= 0) return 0
  const unit = match[2] || 'GB'
  if (unit === 'TB' || unit === 'T') return num * 1024 ** 4
  if (unit === 'MB' || unit === 'M') return num * 1024 ** 2
  return num * 1024 ** 3
}

export function getMonthlyTrafficUsedBytes(server) {
  const rx = Number(server?.net_rx_monthly) || 0
  const tx = Number(server?.net_tx_monthly) || 0
  const mode = String(server?.traffic_calc_type || 'total').toLowerCase()
  if (mode === 'dl' || mode === 'down' || mode === 'in') return rx
  if (mode === 'ul' || mode === 'up' || mode === 'out') return tx
  if (mode === 'max') return Math.max(rx, tx)
  if (mode === 'min') return Math.min(rx, tx)
  return rx + tx
}

/**
 * 价格格式化：'0' 或 '-1' 为免费，空白未设置不展示
 */
const CYCLE_MAP = {
  month: { months: 1, zh: '月', en: 'mo' },
  monthly: { months: 1, zh: '月', en: 'mo' },
  quarter: { months: 3, zh: '季', en: 'qtr' },
  quarterly: { months: 3, zh: '季', en: 'qtr' },
  half_year: { months: 6, zh: '半年', en: '6mo' },
  year: { months: 12, zh: '年', en: 'yr' },
  yearly: { months: 12, zh: '年', en: 'yr' },
  two_years: { months: 24, zh: '2年', en: '2yr' },
  three_years: { months: 36, zh: '3年', en: '3yr' },
  four_years: { months: 48, zh: '4年', en: '4yr' },
  five_years: { months: 60, zh: '5年', en: '5yr' }
}

export function formatServerPrice(server, lang = 'zh') {
  const raw = String(server?.price ?? '').trim()
  if (!raw) return ''
  if (raw === '0' || raw === '-1' || raw === '0.00' || raw === '0.0') {
    return lang === 'zh' ? '免费' : 'Free'
  }
  const numMatch = raw.match(/-?[\d.,]+/)
  if (!numMatch) return ''
  const num = Number.parseFloat(numMatch[0].replace(/,/g, ''))
  if (!Number.isFinite(num)) return ''
  if (num === 0 || num === -1) return lang === 'zh' ? '免费' : 'Free'
  if (num < 0) return ''

  const currency = String(server?.currency || '¥').trim() || '¥'
  const cycleKey = String(server?.billing_cycle || 'month').trim().toLowerCase()
  const cycle = CYCLE_MAP[cycleKey] || CYCLE_MAP.month
  const amount = Number.isInteger(num) ? String(num) : num.toFixed(2)
  return `${currency}${amount}/${lang === 'zh' ? cycle.zh : cycle.en}`
}

/**
 * 静态本地汇率估算（不发任何外部汇率请求，严格遵守零额外 API 铁律）
 */
const STATIC_CNY_RATES = {
  '¥': 1,
  '￥': 1,
  'CNY': 1,
  '$': 7.22,
  'USD': 7.22,
  '€': 7.65,
  'EUR': 7.65,
  '£': 9.15,
  'GBP': 9.15,
  'HK$': 0.93,
  'C$': 5.15,
  'A$': 4.68,
  'S$': 5.38,
  '¥JPY': 0.048,
  '₽': 0.074
}

export function estimatePortfolioCNY(servers, nowMs = Date.now()) {
  let monthlyTotal = 0
  let remainingTotal = 0
  let pricedCount = 0

  for (const s of servers || []) {
    const raw = String(s?.price ?? '').trim()
    if (!raw || raw === '0' || raw === '-1') continue
    const numMatch = raw.match(/[\d.,]+/)
    if (!numMatch) continue
    const price = Number.parseFloat(numMatch[0].replace(/,/g, ''))
    if (!Number.isFinite(price) || price <= 0) continue

    const cur = String(s?.currency || '¥').trim()
    const rate = STATIC_CNY_RATES[cur] ?? 1
    const cycleKey = String(s?.billing_cycle || 'month').trim().toLowerCase()
    const months = CYCLE_MAP[cycleKey]?.months || 1
    const priceCny = price * rate

    pricedCount++
    monthlyTotal += priceCny / months

    if (s?.expire_date) {
      const expMs = Date.parse(s.expire_date)
      if (Number.isFinite(expMs) && expMs > nowMs) {
        const daysRemaining = (expMs - nowMs) / 86_400_000
        const cycleDays = months * 30.4375
        remainingTotal += priceCny * Math.min(1, daysRemaining / cycleDays)
      }
    }
  }

  return {
    pricedCount,
    monthlyCNY: monthlyTotal,
    remainingCNY: remainingTotal
  }
}

export function formatExpireInfo(server, lang = 'zh', nowMs = Date.now()) {
  const raw = String(server?.expire_date || '').trim()
  if (!raw) return null
  const expMs = Date.parse(raw)
  if (!Number.isFinite(expMs)) return null
  const days = Math.ceil((expMs - nowMs) / 86_400_000)
  const autoRenew = String(server?.auto_renewal ?? '0') === '1'
  const dateStr = raw.slice(0, 10)
  if (days <= 0) {
    if (autoRenew) {
      return { text: lang === 'zh' ? '自动续期' : 'Auto-Renew', urgent: false, expired: false, dateStr, autoRenew }
    }
    return { text: lang === 'zh' ? '已到期' : 'Expired', urgent: true, expired: true, dateStr, autoRenew }
  }
  return {
    text: lang === 'zh' ? `${days} 天` : `${days}d`,
    urgent: days <= 7,
    expired: false,
    dateStr,
    autoRenew
  }
}

export function formatUptime(bootTime, lang = 'zh', nowMs = Date.now()) {
  const bootMs = normalizeTimestamp(bootTime, 0)
  if (!bootMs || nowMs < bootMs) return '—'
  const totalSec = Math.floor((nowMs - bootMs) / 1000)
  const days = Math.floor(totalSec / 86400)
  const hours = Math.floor((totalSec % 86400) / 3600)
  const mins = Math.floor((totalSec % 3600) / 60)
  if (days > 0) {
    return lang === 'zh' ? `${days}天 ${hours}时` : `${days}d ${hours}h`
  }
  if (hours > 0) {
    return lang === 'zh' ? `${hours}时 ${mins}分` : `${hours}h ${mins}m`
  }
  return lang === 'zh' ? `${Math.max(1, mins)}分钟` : `${Math.max(1, mins)}m`
}

export function formatRelativeTime(lastUpdated, lang = 'zh', nowMs = Date.now()) {
  const ts = normalizeTimestamp(lastUpdated, 0)
  if (!ts) return '—'
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000))
  if (diffSec < 60) return lang === 'zh' ? `${diffSec}秒前` : `${diffSec}s ago`
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return lang === 'zh' ? `${mins}分钟前` : `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return lang === 'zh' ? `${hours}小时前` : `${hours}h ago`
  const days = Math.floor(hours / 24)
  return lang === 'zh' ? `${days}天前` : `${days}d ago`
}

/**
 * 增量样本合并（严格遵守规则四：覆盖已知非 undefined 字段，保留缺失旧字段，绝不整对象清空）
 */
export function mergeServerPatch(target, patch) {
  if (!patch || typeof patch !== 'object') return target
  const next = { ...target }
  for (const key of Object.keys(patch)) {
    const val = patch[key]
    if (val !== undefined) {
      next[key] = val
    }
  }
  return next
}
