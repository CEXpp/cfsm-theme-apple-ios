import { computed } from 'vue'
import { PROBE_DEFS } from '../utils/constants.js'
import { appConfigState } from '../utils/api.js'
import { currentLang } from '../utils/i18n.js'
import {
  clampPercent,
  formatBytes,
  formatExpireInfo,
  formatMegabytes,
  formatRelativeTime,
  formatServerPrice,
  formatSpeed,
  formatUptime,
  getMonthlyTrafficUsedBytes,
  isServerOnline,
  normalizeTimestamp,
  parseGpuList,
  parseProbeTriState,
  parseTrafficLimitBytes
} from '../utils/format.js'
import { getFlagIconUrl, getOSIconUrl, getShortOSName } from '../utils/osIcon.js'

export function getProbeDisplayName(def, config) {
  const custom = String(config?.[def.configNameKey] || '').trim()
  return custom || def.fallback
}

export function getPingLatencyColor(ms) {
  if (ms === null || ms === false || !Number.isFinite(ms)) return 'var(--ios-red)'
  if (ms < 80) return 'var(--ios-green)'
  if (ms < 160) return 'var(--ios-blue)'
  if (ms < 240) return 'var(--ios-orange)'
  return 'var(--ios-red)'
}

export function getUsageSemanticColor(pct) {
  const p = clampPercent(pct)
  if (p >= 90) return 'var(--ios-red)'
  if (p >= 75) return 'var(--ios-orange)'
  return 'var(--ios-accent)'
}

/**
 * 首页单卡派生计算（绝不发起任何网络请求）：
 * 三网延时/丢包小图只读 servers[].ping 与 servers[].loss 窗口数组
 */
export function useServerCardData(getServer, getSysConfig, getNowMs, getMaxRows = () => 4) {
  const apiIndex = computed(() => Number(getServer()?._apiIndex) || 0)
  const online = computed(() => isServerOnline(getServer(), getNowMs()))

  const osName = computed(() => getShortOSName(getServer()?.os))
  const osIcon = computed(() => getOSIconUrl(getServer()?.os, apiIndex.value))
  const flagIcon = computed(() => getFlagIconUrl(getServer()?.region, apiIndex.value))
  const regionCode = computed(() => String(getServer()?.region || 'XX').toUpperCase())

  const cpuPct = computed(() => clampPercent(getServer()?.cpu))
  const ramPct = computed(() => {
    const s = getServer()
    const total = Number(s?.ram_total) || 0
    return total > 0 ? clampPercent(((Number(s?.ram_used) || 0) / total) * 100) : 0
  })
  const swapTotal = computed(() => Number(getServer()?.swap_total) || 0)
  const swapPct = computed(() => {
    const s = getServer()
    return swapTotal.value > 0 ? clampPercent(((Number(s?.swap_used) || 0) / swapTotal.value) * 100) : 0
  })
  const diskPct = computed(() => {
    const s = getServer()
    const total = Number(s?.disk_total) || 0
    return total > 0 ? clampPercent(((Number(s?.disk_used) || 0) / total) * 100) : 0
  })

  const ramText = computed(() => {
    const s = getServer()
    return `${formatMegabytes(s?.ram_used, 1)} / ${formatMegabytes(s?.ram_total, 1)}`
  })

  const diskText = computed(() => {
    const s = getServer()
    return `${formatMegabytes(s?.disk_used, 1)} / ${formatMegabytes(s?.disk_total, 1)}`
  })

  const speedInText = computed(() => formatSpeed(getServer()?.net_in_speed))
  const speedOutText = computed(() => formatSpeed(getServer()?.net_out_speed))

  const trafficInfo = computed(() => {
    const s = getServer()
    const limitBytes = parseTrafficLimitBytes(s?.traffic_limit)
    const usedBytes = getMonthlyTrafficUsedBytes(s)
    if (limitBytes > 0) {
      const pct = clampPercent((usedBytes / limitBytes) * 100)
      return {
        hasQuota: true,
        pct,
        text: `${formatBytes(usedBytes, 1)} / ${formatBytes(limitBytes, 0)}`
      }
    }
    return {
      hasQuota: false,
      pct: 0,
      text: `↓ ${formatBytes(s?.net_rx_monthly || s?.net_rx, 1)} · ↑ ${formatBytes(s?.net_tx_monthly || s?.net_tx, 1)}`
    }
  })

  const gpuList = computed(() => parseGpuList(getServer()?.gpu_info))
  const ipv4Active = computed(() => String(getServer()?.ip_v4 ?? '0') === '1')
  const ipv6Active = computed(() => String(getServer()?.ip_v6 ?? '0') === '1')

  const tags = computed(() =>
    String(getServer()?.tags || '')
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
  )

  const priceLabel = computed(() => formatServerPrice(getServer(), currentLang.value))
  const expireInfo = computed(() => formatExpireInfo(getServer(), currentLang.value, getNowMs()))
  const uptimeLabel = computed(() => formatUptime(getServer()?.boot_time, currentLang.value, getNowMs()))
  const updatedAgoLabel = computed(() => formatRelativeTime(getServer()?.last_updated, currentLang.value, getNowMs()))

  const load1m = computed(() => {
    const raw = String(getServer()?.load_avg || '').trim()
    if (!raw) return '0.00'
    const first = Number.parseFloat(raw.split(/\s+/)[0])
    return Number.isFinite(first) ? first.toFixed(2) : '0.00'
  })

  /**
   * 首页卡片三网延时/丢包小图：
   * - sysConfig.show_three_net_details !== true 时直接返回空数组，不展示
   * - servers[].ping 与 servers[].loss 同时为空数组时直接返回空数组，不发任何历史请求
   * - 严格遵守 false（隐藏）/ null（超时）/ 0（有效值 0ms 或 0%）三态
   */
  const threeNetSparkRows = computed(() => {
    const s = getServer()
    const sys = getSysConfig()
    if (!s || sys?.show_three_net_details !== true) return []

    const pingArr = Array.isArray(s.ping) ? s.ping : []
    const lossArr = Array.isArray(s.loss) ? s.loss : []
    if (pingArr.length === 0 && lossArr.length === 0) return []

    const cfg = appConfigState.value
    const rows = []

    for (const def of PROBE_DEFS) {
      const scalarPing = parseProbeTriState(s[def.pingField])
      const scalarLoss = parseProbeTriState(s[def.lossField])

      // 提取窗口点中的三态序列
      const pointCount = Math.max(pingArr.length, lossArr.length)
      const bars = []
      let hasAnyNonDisabledPoint = false

      for (let i = 0; i < pointCount; i++) {
        const pObj = pingArr[i]
        const lObj = lossArr[i]
        const ts = normalizeTimestamp(pObj?.ts ?? lObj?.ts, 0)
        const pTri = pObj && Object.prototype.hasOwnProperty.call(pObj, def.key)
          ? parseProbeTriState(pObj[def.key])
          : { state: 'disabled', value: false }
        const lTri = lObj && Object.prototype.hasOwnProperty.call(lObj, def.key)
          ? parseProbeTriState(lObj[def.key])
          : { state: 'disabled', value: false }

        if (pTri.state !== 'disabled' || lTri.state !== 'disabled') {
          hasAnyNonDisabledPoint = true
        }

        bars.push({
          ts,
          pingState: pTri.state,
          pingVal: pTri.value,
          lossState: lTri.state,
          lossVal: lTri.value
        })
      }

      // 若实时标量为 false（已禁用），或既无实时标量且窗口全部为 false，则不显示该线路
      if (scalarPing.state === 'disabled' && scalarLoss.state === 'disabled' && !hasAnyNonDisabledPoint) {
        continue
      }
      if (s[def.lossField] === false || s[def.pingField] === false) {
        continue
      }

      // 最新延迟展示：优先取标量（若非 disabled），否则取窗口最后一个非 disabled 点
      let latestPingTri = scalarPing
      if (latestPingTri.state === 'disabled') {
        for (let i = bars.length - 1; i >= 0; i--) {
          if (bars[i].pingState !== 'disabled') {
            latestPingTri = { state: bars[i].pingState, value: bars[i].pingVal }
            break
          }
        }
      }

      // 平均丢包计算（0% 合法计入！）
      const validLosses = bars
        .filter((b) => b.lossState === 'ok' && Number.isFinite(b.lossVal))
        .map((b) => b.lossVal)
      let lossDisplayTri = scalarLoss
      if (validLosses.length > 0) {
        const avg = validLosses.reduce((acc, v) => acc + v, 0) / validLosses.length
        lossDisplayTri = { state: 'ok', value: Number(avg.toFixed(1)) }
      }

      rows.push({
        key: def.key,
        label: getProbeDisplayName(def, cfg),
        color: def.color,
        latestPing: latestPingTri,
        lossSummary: lossDisplayTri,
        bars
      })
    }

    return rows.slice(0, getMaxRows())
  })

  // 紧凑模式下的当前标量延迟胶囊（不依赖窗口数组，遵守三态）
  const scalarPingPills = computed(() => {
    const s = getServer()
    if (!s) return []
    const cfg = appConfigState.value
    const list = []
    for (const def of PROBE_DEFS) {
      const pTri = parseProbeTriState(s[def.pingField])
      if (pTri.state === 'disabled') continue
      const lTri = parseProbeTriState(s[def.lossField])
      list.push({
        key: def.key,
        label: getProbeDisplayName(def, cfg),
        ping: pTri,
        loss: lTri
      })
    }
    return list.slice(0, 4)
  })

  return {
    apiIndex,
    online,
    osName,
    osIcon,
    flagIcon,
    regionCode,
    cpuPct,
    ramPct,
    swapTotal,
    swapPct,
    diskPct,
    ramText,
    diskText,
    speedInText,
    speedOutText,
    trafficInfo,
    gpuList,
    ipv4Active,
    ipv6Active,
    tags,
    priceLabel,
    expireInfo,
    uptimeLabel,
    updatedAgoLabel,
    load1m,
    threeNetSparkRows,
    scalarPingPills
  }
}
