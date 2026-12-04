import { ref, shallowRef } from 'vue'
import { fetchServersOnce, openMonitorSocket, getCachedConfig } from '../utils/api.js'
import { getApiBases } from '../utils/config.js'
import { isServerOnline, mergeServerPatch, normalizeTimestamp } from '../utils/format.js'

/**
 * 首页（/#/）全局监控状态管理：
 * 1. GET /api/servers 全生命周期仅在首页首次进入查一次（路由来回切换绝不重查）
 * 2. WS 推送高频样本先缓冲到非响应式 Map（pendingPatches），最多每 1000ms 批量合并更新一次 Vue 响应式数据
 * 3. 多 apiBase 模式下，每个后端连接仅订阅属于该后端的 servers[].id
 * 4. 页面隐藏（visibilitychange）时主动断开全部 WS，恢复可见时按规则先补一次 REST 再重连 WS
 * 5. 支持首页快速预览弹窗复用已有 subscribe=all 连接（零额外请求）
 */
const servers = shallowRef([])
const stats = ref({
  total: 0,
  online: 0,
  offline: 0,
  globalSpeedIn: 0,
  globalSpeedOut: 0,
  globalNetTx: 0,
  globalNetRx: 0
})
const regionStats = ref({})
const sysConfig = ref({
  show_price: true,
  show_expire: true,
  show_tf: true,
  show_three_net_details: true
})
const corsErrorSites = ref([])
const loading = ref(false)
const loadError = ref('')
const wsConnected = ref(false)
const wsPausedByVisibility = ref(false)
const showWsTimeoutModal = ref(false)
const nowTick = ref(Date.now())

let hasLoadedInitialServers = false
let initialLoadPromise = null
let activeSockets = []
let flushIntervalId = null
let dashboardActiveCount = 0
let wsStoppedByUser = false
let hiddenWhileActive = false

// 非响应式内存增量缓冲区：serverId -> patchObject
const pendingPatches = new Map()

function applyUpdateBatchToBuffer(msg) {
  if (!msg || !Array.isArray(msg.updates)) return
  const msgTs = normalizeTimestamp(msg.ts, Date.now())

  for (const update of msg.updates) {
    if (!update || !update.serverId) continue
    const sid = String(update.serverId)
    const reportTs = normalizeTimestamp(update.reportTs ?? update.report_timestamp, msgTs)
    const samples = Array.isArray(update.samples) ? update.samples : []

    if (samples.length === 0) continue

    // 按样本时间戳升序合并，确保报告末尾的完整字段与最新高频值都按顺序增量覆盖
    const ordered = [...samples].sort((a, b) => {
      const ta = normalizeTimestamp(a?.ts ?? a?.timestamp, 0)
      const tb = normalizeTimestamp(b?.ts ?? b?.timestamp, 0)
      return ta - tb
    })

    let acc = pendingPatches.get(sid) || {}
    for (const sample of ordered) {
      if (!sample || typeof sample !== 'object') continue
      const metrics = sample.data || sample.payload || sample.metrics
      if (!metrics || typeof metrics !== 'object') continue
      const sampleTs = normalizeTimestamp(
        sample.ts ?? sample.timestamp ?? metrics.last_updated ?? metrics.timestamp,
        reportTs
      )
      acc = mergeServerPatch(acc, {
        ...metrics,
        timestamp: sampleTs,
        last_updated: normalizeTimestamp(metrics.last_updated, reportTs || sampleTs)
      })
    }

    pendingPatches.set(sid, acc)
  }
}

function flushBufferedPatches() {
  const currentNow = Date.now()
  nowTick.value = currentNow

  if (pendingPatches.size === 0) {
    // 无新 WS 样本时仅检查是否有节点因超过 5 分钟阈值而离线，避免每秒重绘整张列表
    let onlineCount = 0
    let speedIn = 0
    let speedOut = 0
    for (const s of servers.value) {
      if (isServerOnline(s, currentNow)) {
        onlineCount++
        speedIn += Number(s.net_in_speed) || 0
        speedOut += Number(s.net_out_speed) || 0
      }
    }
    if (onlineCount !== stats.value.online && servers.value.length > 0) {
      stats.value = {
        ...stats.value,
        total: servers.value.length,
        online: onlineCount,
        offline: Math.max(0, servers.value.length - onlineCount),
        globalSpeedIn: speedIn,
        globalSpeedOut: speedOut
      }
    }
    return
  }

  // 每 1000ms 最多合并一次响应式列表
  const nextList = servers.value.map((srv) => {
    const patch = pendingPatches.get(String(srv.id))
    if (!patch) return srv
    return mergeServerPatch(srv, patch)
  })
  pendingPatches.clear()
  servers.value = nextList

  // 同步聚合指标（严格与 /api/servers 相同口径：(now - last_updated) < 5 分钟）
  let online = 0
  let speedIn = 0
  let speedOut = 0
  let netRx = 0
  let netTx = 0
  for (const s of nextList) {
    if (isServerOnline(s, currentNow)) {
      online++
      speedIn += Number(s.net_in_speed) || 0
      speedOut += Number(s.net_out_speed) || 0
    }
    netRx += Number(s.net_rx) || 0
    netTx += Number(s.net_tx) || 0
  }

  stats.value = {
    total: nextList.length,
    online,
    offline: Math.max(0, nextList.length - online),
    globalSpeedIn: speedIn,
    globalSpeedOut: speedOut,
    globalNetRx: netRx,
    globalNetTx: netTx
  }
}

function applyRestSnapshot(snapshot) {
  const existingMap = new Map(servers.value.map((s) => [String(s.id), s]))
  const mergedList = snapshot.servers.map((item) => {
    const prev = existingMap.get(String(item.id))
    return prev ? mergeServerPatch(prev, item) : item
  })

  servers.value = mergedList
  // 直接使用 /api/servers 返回的 stats 作为初始权威统计
  stats.value = { ...snapshot.stats }
  regionStats.value = { ...snapshot.regionStats }
  sysConfig.value = { ...snapshot.sysConfig }
  corsErrorSites.value = snapshot.corsErrorSites || []

  if (Array.isArray(snapshot.latestReportUpdates) && snapshot.latestReportUpdates.length > 0) {
    applyUpdateBatchToBuffer({
      type: 'batchUpdate',
      ts: Date.now(),
      updates: snapshot.latestReportUpdates
    })
    flushBufferedPatches()
  }
}

function closeAllSockets() {
  for (const sock of activeSockets) {
    sock.close()
  }
  activeSockets = []
  wsConnected.value = false
}

function connectAllSockets() {
  if (typeof document !== 'undefined' && document.hidden) {
    wsPausedByVisibility.value = true
    closeAllSockets()
    return
  }
  if (wsStoppedByUser) return

  closeAllSockets()
  wsPausedByVisibility.value = false

  const bases = getApiBases()
  const cfg = getCachedConfig()
  const timeoutMinutes = cfg?.frontend_ws_timeout_minutes || 0

  // 按 _apiIndex 分桶，确保每个后端的 WS 连接只订阅该后端自己的服务器 ID
  const idsByApiIndex = new Map()
  for (const s of servers.value) {
    const idx = Number.isInteger(s._apiIndex) ? s._apiIndex : 0
    if (!idsByApiIndex.has(idx)) idsByApiIndex.set(idx, [])
    if (s.id) idsByApiIndex.get(idx).push(String(s.id))
  }

  const targetIndices = bases.length > 0 ? bases.map((_, i) => i) : [0]

  for (const idx of targetIndices) {
    const ids = idsByApiIndex.get(idx) || []
    if (ids.length === 0) continue

    const sock = openMonitorSocket({
      subscribe: 'all',
      ids,
      apiIndex: idx,
      timeoutMinutes,
      onBatchUpdate: (msg) => {
        applyUpdateBatchToBuffer(msg)
      },
      onStatusChange: () => {
        wsConnected.value = activeSockets.some((item) => item.isConnected)
      },
      onLifetimeTimeout: () => {
        closeAllSockets()
        showWsTimeoutModal.value = true
      }
    })
    activeSockets.push(sock)
  }
}

function startFlushTicker() {
  if (flushIntervalId) return
  flushIntervalId = setInterval(flushBufferedPatches, 1000)
}

function stopFlushTicker() {
  if (!flushIntervalId) return
  clearInterval(flushIntervalId)
  flushIntervalId = null
}

async function handleVisibilityChange() {
  if (dashboardActiveCount <= 0) return

  if (document.hidden) {
    hiddenWhileActive = true
    wsPausedByVisibility.value = true
    closeAllSockets()
    return
  }

  // 重新可见：若未被用户超时手动终止，按规则三“先补一次 REST 再重连 WS”
  if (hiddenWhileActive && !wsStoppedByUser && !showWsTimeoutModal.value) {
    hiddenWhileActive = false
    wsPausedByVisibility.value = false
    try {
      const snapshot = await fetchServersOnce()
      applyRestSnapshot(snapshot)
    } catch {
      // 保留最后一次静态数据展示，不清空
    }
    if (dashboardActiveCount > 0 && !document.hidden) {
      connectAllSockets()
    }
  }
}

export function useMonitorStore() {
  async function activateDashboard() {
    dashboardActiveCount += 1

    if (dashboardActiveCount === 1 && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    startFlushTicker()

    if (!hasLoadedInitialServers) {
      if (!initialLoadPromise) {
        loading.value = true
        loadError.value = ''
        initialLoadPromise = fetchServersOnce()
          .then((snapshot) => {
            applyRestSnapshot(snapshot)
            hasLoadedInitialServers = true
          })
          .catch((err) => {
            loadError.value = err?.message || 'Failed to load /api/servers'
            if (err?.corsErrorSites?.length) {
              corsErrorSites.value = err.corsErrorSites
            }
            throw err
          })
          .finally(() => {
            loading.value = false
            initialLoadPromise = null
          })
      }
      await initialLoadPromise
    }

    if (!wsStoppedByUser && !showWsTimeoutModal.value) {
      connectAllSockets()
    }
  }

  function deactivateDashboard() {
    dashboardActiveCount = Math.max(0, dashboardActiveCount - 1)
    if (dashboardActiveCount === 0) {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
      hiddenWhileActive = false
      stopFlushTicker()
      closeAllSockets()
    }
  }

  async function retryInitialLoad() {
    hasLoadedInitialServers = false
    loadError.value = ''
    loading.value = true
    try {
      const snapshot = await fetchServersOnce()
      applyRestSnapshot(snapshot)
      hasLoadedInitialServers = true
      if (dashboardActiveCount > 0 && !wsStoppedByUser) {
        connectAllSockets()
      }
    } catch (err) {
      loadError.value = err?.message || 'Failed to load /api/servers'
    } finally {
      loading.value = false
    }
  }

  function confirmContinueWs() {
    showWsTimeoutModal.value = false
    wsStoppedByUser = false
    connectAllSockets()
  }

  function confirmStopWs() {
    showWsTimeoutModal.value = false
    wsStoppedByUser = true
    closeAllSockets()
  }

  return {
    servers,
    stats,
    regionStats,
    sysConfig,
    corsErrorSites,
    loading,
    loadError,
    wsConnected,
    wsPausedByVisibility,
    showWsTimeoutModal,
    nowTick,
    activateDashboard,
    deactivateDashboard,
    retryInitialLoad,
    confirmContinueWs,
    confirmStopWs
  }
}
