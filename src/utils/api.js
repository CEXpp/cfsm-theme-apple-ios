/**
 * 严格公开接口封装（全工程唯一允许的 6 个后端通信路径）：
 * 1. GET  /api/config
 * 2. GET  /api/servers
 * 3. GET  /api/server?id=<id>
 * 4. GET  /api/history/all?id=<id>&hours=<hours>
 * 5. WSS  /api/ws?subscribe=<all|id>
 * 6. POST /api/theme_options
 */
import { ref } from 'vue'
import { http, setTurnstileGlobalEnabled, clearTurnstileStorage, getStoredJwt } from './http.js'
import { getApiBases, getWsBaseByIndex, hasMultipleApiBases } from './config.js'
import { ALLOWED_HISTORY_HOURS, DEFAULT_HISTORY_HOURS, WS_RECONNECT } from './constants.js'

let cachedAppConfig = null
let configInflightPromise = null
let turnstileScriptPromise = null

export const appConfigState = ref(null)

function normalizeTimeoutMinutes(val) {
  const num = Number(val)
  if (!Number.isInteger(num) || num < 0 || num > 1440) return 0
  return num
}

function normalizePlainObject(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {}
  return { ...obj }
}

function normalizeConfigPayload(raw, siteConfigs = null, turnstileApiIndex = 0) {
  const d = raw && typeof raw === 'object' ? raw : {}
  const turnstileEnabled = d.turnstile_enabled === true || d.turnstile_enabled === 'true'
  return {
    version: String(d.version || ''),
    last_workers_version: d.last_workers_version ? String(d.last_workers_version) : '',
    last_agent_version: d.last_agent_version ? String(d.last_agent_version) : '',
    is_public: d.is_public !== false && d.is_public !== 'false',
    authorization: d.authorization === true,
    turnstile_enabled: turnstileEnabled,
    turnstile_login_enabled: d.turnstile_login_enabled === true || d.turnstile_login_enabled === 'true',
    turnstile_site_key: String(d.turnstile_site_key || '').trim(),
    turnstile_api_index: turnstileApiIndex,
    verified: d.verified === true,
    custom_ct_name: String(d.custom_ct_name || '电信'),
    custom_cu_name: String(d.custom_cu_name || '联通'),
    custom_cm_name: String(d.custom_cm_name || '移动'),
    custom_bd_name: String(d.custom_bd_name || 'BGP'),
    node_1_name: String(d.node_1_name || 'Node 1'),
    node_2_name: String(d.node_2_name || 'Node 2'),
    node_3_name: String(d.node_3_name || 'Node 3'),
    node_4_name: String(d.node_4_name || 'Node 4'),
    site_title: String(d.site_title || ''),
    preferred_theme: ['auto', 'light', 'dark'].includes(String(d.preferred_theme || '').toLowerCase())
      ? String(d.preferred_theme).toLowerCase()
      : 'auto',
    default_language: String(d.default_language || 'auto'),
    theme_options: normalizePlainObject(d.theme_options),
    frontend_ws_timeout_minutes: normalizeTimeoutMinutes(d.frontend_ws_timeout_minutes),
    long_history_points: Number(d.long_history_points) || 120,
    latency_window: d.latency_window && typeof d.latency_window === 'object'
      ? d.latency_window
      : { points: 20, hours: 2 },
    site_configs: siteConfigs
  }
}

/**
 * 1. GET /api/config — 全页面生命周期只请求一次，结果缓存在内存
 */
export async function loadConfigOnce() {
  if (cachedAppConfig) return cachedAppConfig
  if (configInflightPromise) return configInflightPromise

  configInflightPromise = (async () => {
    const multi = hasMultipleApiBases()

    if (multi) {
      let results = await http.getAll('/api/config', {
        includeAuth: true,
        allowTurnstile: true,
        autoRedirect401: false,
        autoReverify403: false
      })

      if (results.some((r) => r.status === 403 || r.timeout)) {
        clearTurnstileStorage()
        results = await http.getAll('/api/config', {
          includeAuth: true,
          allowTurnstile: false,
          autoRedirect401: false,
          autoReverify403: false
        })
      }

      const validResults = results.filter((r) => r.ok && r.data)
      if (validResults.length === 0) {
        const firstErr = results[0]
        throw new Error(firstErr?.error || 'Failed to load /api/config')
      }

      const firstData = validResults[0].data
      const turnstileSiteIdx = results.findIndex(
        (r) => r.ok && r.data && (r.data.turnstile_enabled === true || r.data.turnstile_enabled === 'true')
      )
      const anyTurnstile = turnstileSiteIdx !== -1
      const allTurnstileVerified = anyTurnstile
        ? results
            .filter((r) => r.ok && r.data && (r.data.turnstile_enabled === true || r.data.turnstile_enabled === 'true'))
            .every((r) => r.data.verified === true)
        : true
      const hasPrivateSite = validResults.some((r) => r.data.is_public === false || r.data.is_public === 'false')
      const hasUnauthPrivate = validResults.some(
        (r) => (r.data.is_public === false || r.data.is_public === 'false') && r.data.authorization !== true
      )

      setTurnstileGlobalEnabled(anyTurnstile)

      const merged = normalizeConfigPayload(
        {
          ...firstData,
          turnstile_enabled: anyTurnstile,
          turnstile_site_key: anyTurnstile ? results[turnstileSiteIdx].data.turnstile_site_key : '',
          verified: allTurnstileVerified,
          is_public: !hasPrivateSite,
          authorization: hasPrivateSite ? !hasUnauthPrivate : firstData.authorization === true
        },
        results.map((r) => (r.ok ? r.data : null)),
        anyTurnstile ? turnstileSiteIdx : 0
      )

      cachedAppConfig = merged
      appConfigState.value = merged
      return merged
    }

    // 单站点模式
    let res = await http.get('/api/config', {
      includeAuth: true,
      allowTurnstile: true,
      autoRedirect401: false,
      autoReverify403: false
    })

    if (!res.ok && (res.status === 403 || res.timeout)) {
      clearTurnstileStorage()
      res = await http.get('/api/config', {
        includeAuth: true,
        allowTurnstile: false,
        autoRedirect401: false,
        autoReverify403: false
      })
    }

    if (!res.ok || !res.data) {
      throw new Error(res.error || 'Failed to load /api/config')
    }

    const cfg = normalizeConfigPayload(res.data, null, 0)
    setTurnstileGlobalEnabled(cfg.turnstile_enabled)
    cachedAppConfig = cfg
    appConfigState.value = cfg
    return cfg
  })()

  try {
    return await configInflightPromise
  } catch (err) {
    configInflightPromise = null
    throw err
  }
}

export function getCachedConfig() {
  return cachedAppConfig
}

/**
 * Turnstile 一次性 Token 换取服务端加密凭证（turnstile_verified）
 */
export async function exchangeTurnstileToken(apiIndex = 0) {
  const res = await http.get('/api/config', {
    apiIndex,
    includeAuth: true,
    allowTurnstile: true,
    forceTurnstileToken: true,
    autoRedirect401: false,
    autoReverify403: false
  })
  if (res.ok && res.data && res.data.verified === true) {
    if (cachedAppConfig) {
      cachedAppConfig = { ...cachedAppConfig, verified: true }
      appConfigState.value = cachedAppConfig
    }
    return true
  }
  return false
}

export function loadTurnstileScript() {
  if (typeof window !== 'undefined' && window.turnstile) {
    return Promise.resolve(window.turnstile)
  }
  if (turnstileScriptPromise) return turnstileScriptPromise

  turnstileScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    script.defer = true
    script.onload = () => resolve(window.turnstile)
    script.onerror = () => {
      turnstileScriptPromise = null
      reject(new Error('Failed to load Cloudflare Turnstile script'))
    }
    document.head.appendChild(script)
  })

  return turnstileScriptPromise
}

/**
 * 2. GET /api/servers — 首页载入（支持多 apiBase 聚合，保留每个节点的 apiIndex 与 source）
 */
export async function fetchServersOnce() {
  const bases = getApiBases()
  const results = await http.getAll('/api/servers', { timeoutMs: null })

  const merged = {
    servers: [],
    latestReportUpdates: [],
    stats: {
      total: 0,
      online: 0,
      offline: 0,
      globalSpeedIn: 0,
      globalSpeedOut: 0,
      globalNetTx: 0,
      globalNetRx: 0
    },
    regionStats: {},
    sysConfig: {
      show_price: true,
      show_expire: true,
      show_tf: true,
      show_three_net_details: true
    },
    corsErrorSites: [],
    errors: []
  }

  let anySuccess = false

  results.forEach((res, idx) => {
    const baseUrl = bases[idx] || res.baseUrl || ''
    if (!res.ok || !res.data) {
      if (res.corsError && baseUrl) {
        merged.corsErrorSites.push(baseUrl)
      }
      if (res.error) {
        merged.errors.push({ baseUrl, error: res.error, status: res.status })
      }
      return
    }

    anySuccess = true
    const data = res.data
    const list = Array.isArray(data.servers) ? data.servers : []
    for (const s of list) {
      merged.servers.push({
        ...s,
        _apiIndex: idx,
        _source: baseUrl
      })
    }

    if (Array.isArray(data.latestReportUpdates)) {
      for (const u of data.latestReportUpdates) {
        merged.latestReportUpdates.push({ ...u, _apiIndex: idx })
      }
    }

    if (data.stats && typeof data.stats === 'object') {
      merged.stats.total += Number(data.stats.total) || 0
      merged.stats.online += Number(data.stats.online) || 0
      merged.stats.offline += Number(data.stats.offline) || 0
      merged.stats.globalSpeedIn += Number(data.stats.globalSpeedIn) || 0
      merged.stats.globalSpeedOut += Number(data.stats.globalSpeedOut) || 0
      merged.stats.globalNetTx += Number(data.stats.globalNetTx) || 0
      merged.stats.globalNetRx += Number(data.stats.globalNetRx) || 0
    }

    if (data.regionStats && typeof data.regionStats === 'object') {
      for (const [regionCode, count] of Object.entries(data.regionStats)) {
        const key = String(regionCode).toUpperCase()
        merged.regionStats[key] = (merged.regionStats[key] || 0) + (Number(count) || 0)
      }
    }

    if (data.sysConfig && typeof data.sysConfig === 'object') {
      merged.sysConfig = {
        show_price: data.sysConfig.show_price ?? merged.sysConfig.show_price,
        show_expire: data.sysConfig.show_expire ?? merged.sysConfig.show_expire,
        show_tf: data.sysConfig.show_tf ?? merged.sysConfig.show_tf,
        show_three_net_details: data.sysConfig.show_three_net_details ?? merged.sysConfig.show_three_net_details
      }
    }
  })

  if (!anySuccess && merged.errors.length > 0) {
    const first = merged.errors[0]
    const err = new Error(first.error || 'Failed to load /api/servers')
    err.status = first.status
    err.corsErrorSites = merged.corsErrorSites
    throw err
  }

  return merged
}

/**
 * 3. GET /api/server?id=<id> — 单台服务器详情
 */
export async function fetchSingleServer(id, apiIndex = 0) {
  const encoded = encodeURIComponent(String(id || '').trim())
  const res = await http.get(`/api/server?id=${encoded}`, { apiIndex })
  if (!res.ok) {
    const err = new Error(res.error || 'Failed to load server detail')
    err.status = res.status
    throw err
  }
  return res.data
}

/**
 * 4. GET /api/history/all?id=<id>&hours=<hours>
 * hours 严格限制在允许集合内，默认 0.167（10 分钟）
 */
export async function fetchServerHistory(id, hours = DEFAULT_HISTORY_HOURS, apiIndex = 0) {
  const numericHours = Number(hours)
  const validHours = ALLOWED_HISTORY_HOURS.includes(numericHours)
    ? numericHours
    : DEFAULT_HISTORY_HOURS

  const encodedId = encodeURIComponent(String(id || '').trim())
  const res = await http.get(`/api/history/all?id=${encodedId}&hours=${validHours}`, {
    apiIndex,
    // hours > 24 在公开站未登录返回 401 时不自动强制跳走导致闪烁，交由详情页友好引导跳 /admin#/admin
    autoRedirect401: validHours <= 24,
    timeoutMs: null
  })

  if (!res.ok) {
    const err = new Error(res.error || 'Failed to load history')
    err.status = res.status
    err.code = res.code
    err.messageKey = res.message
    throw err
  }

  return Array.isArray(res.data) ? res.data : []
}

/**
 * 5. POST /api/theme_options — 保存主题自身配置（唯一写接口）
 */
export async function saveRemoteThemeOptions(themeOptions, apiIndex = 0) {
  if (!themeOptions || typeof themeOptions !== 'object' || Array.isArray(themeOptions)) {
    throw new Error('invalidThemeOptionsFormat')
  }
  const res = await http.post(
    '/api/theme_options',
    { theme_options: themeOptions },
    { apiIndex, autoRedirect401: false }
  )
  if (!res.ok) {
    const err = new Error(res.error || 'saveThemeOptionsFailed')
    err.status = res.status
    throw err
  }
  const saved = normalizePlainObject(res.data?.theme_options || themeOptions)
  if (cachedAppConfig) {
    cachedAppConfig = { ...cachedAppConfig, theme_options: saved }
    appConfigState.value = cachedAppConfig
  }
  return saved
}

/**
 * 6. WSS /api/ws?subscribe=<all|id>
 * - subscribe=all 时建连后发送 { type: "subscribe", scope: "all", ids }
 * - subscribe=<id> 时只订阅该节点，不发全量 ids
 * - 同域走 cfsm_auth Cookie；跨域追加 token=<jwt>
 * - 指数退避重连（1s -> 2s -> 4s ... 封顶 30s，最多 10 次）
 * - 遵守 frontend_ws_timeout_minutes
 */
export function openMonitorSocket({
  subscribe = 'all',
  ids = [],
  apiIndex = 0,
  timeoutMinutes = 0,
  onBatchUpdate,
  onStatusChange,
  onLifetimeTimeout
}) {
  let ws = null
  let closedManually = false
  let reconnectTimer = null
  let lifetimeTimer = null
  let attempts = 0
  let currentDelay = WS_RECONNECT.INITIAL_DELAY_MS
  let connected = false

  const maxDurationMs = Math.max(0, Number(timeoutMinutes) || 0) * 60 * 1000

  const notifyStatus = (isConn, reason = '') => {
    connected = isConn
    if (typeof onStatusChange === 'function') {
      onStatusChange({ connected: isConn, reason })
    }
  }

  const clearTimers = () => {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer)
      reconnectTimer = null
    }
    if (lifetimeTimer) {
      clearTimeout(lifetimeTimer)
      lifetimeTimer = null
    }
  }

  const buildWsUrl = () => {
    const wsBase = getWsBaseByIndex(apiIndex)
    const url = new URL(`${wsBase}/api/ws`)
    url.searchParams.set('subscribe', subscribe)

    const sameHost = typeof window !== 'undefined' && url.host === window.location.host
    if (!sameHost) {
      const jwt = getStoredJwt()
      if (jwt) {
        url.searchParams.set('token', jwt)
      }
    }
    return url.toString()
  }

  const scheduleReconnect = () => {
    if (closedManually || reconnectTimer) return
    if (attempts >= WS_RECONNECT.MAX_ATTEMPTS) {
      notifyStatus(false, 'max_retries')
      return
    }
    const waitMs = currentDelay
    attempts += 1
    currentDelay = Math.min(currentDelay * 2, WS_RECONNECT.MAX_DELAY_MS)
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null
      connect()
    }, waitMs)
  }

  const connect = () => {
    if (closedManually) return
    let socket
    try {
      socket = new WebSocket(buildWsUrl())
      ws = socket
    } catch {
      notifyStatus(false, 'ws_error')
      scheduleReconnect()
      return
    }

    socket.addEventListener('open', () => {
      if (socket !== ws || closedManually) {
        try { socket.close() } catch { /* ignore */ }
        return
      }
      attempts = 0
      currentDelay = WS_RECONNECT.INITIAL_DELAY_MS
      notifyStatus(true, 'connected')

      if (subscribe === 'all') {
        const cleanIds = Array.from(new Set((ids || []).filter(Boolean))).slice(0, 500)
        try {
          socket.send(JSON.stringify({
            type: 'subscribe',
            scope: 'all',
            ids: cleanIds
          }))
        } catch {
          // ignore
        }
      }

      if (lifetimeTimer) {
        clearTimeout(lifetimeTimer)
        lifetimeTimer = null
      }
      if (maxDurationMs > 0) {
        lifetimeTimer = setTimeout(() => {
          if (socket !== ws) return
          lifetimeTimer = null
          closedManually = true
          try { socket.close(1000, 'frontend_ws_timeout') } catch { /* ignore */ }
          ws = null
          notifyStatus(false, 'timeout')
          if (typeof onLifetimeTimeout === 'function') {
            onLifetimeTimeout()
          }
        }, maxDurationMs)
      }
    })

    socket.addEventListener('message', (ev) => {
      if (socket !== ws) return
      if (typeof ev.data !== 'string') return
      let msg
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (!msg || typeof msg !== 'object') return

      if (msg.type === 'ping') {
        try {
          socket.send(JSON.stringify({ type: 'pong', ts: Date.now() }))
        } catch {
          // ignore
        }
        return
      }

      if (msg.type === 'batchUpdate' && typeof onBatchUpdate === 'function') {
        onBatchUpdate(msg)
      }
    })

    socket.addEventListener('close', (ev) => {
      if (socket !== ws) return
      ws = null
      if (lifetimeTimer) {
        clearTimeout(lifetimeTimer)
        lifetimeTimer = null
      }
      notifyStatus(false, ev.reason || 'closed')
      if (ev.code === 1008) {
        // 非法 scope/ids 协议错误，不死循环重连
        closedManually = true
        return
      }
      scheduleReconnect()
    })

    socket.addEventListener('error', () => {
      if (socket !== ws) return
      try { socket.close() } catch { /* ignore */ }
    })
  }

  connect()

  return {
    close() {
      closedManually = true
      clearTimers()
      if (ws) {
        try { ws.close(1000, 'client_close') } catch { /* ignore */ }
        ws = null
      }
      notifyStatus(false, 'manual_close')
    },
    reconnectNow() {
      closedManually = false
      attempts = 0
      currentDelay = WS_RECONNECT.INITIAL_DELAY_MS
      clearTimers()
      if (ws) {
        try { ws.close() } catch { /* ignore */ }
        ws = null
      }
      connect()
    },
    get isConnected() {
      return connected
    }
  }
}
