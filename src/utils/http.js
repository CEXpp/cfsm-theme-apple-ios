import { getApiBases, getAdminEntryUrl } from './config.js'
import { STORAGE_KEYS } from './constants.js'

const DEFAULT_TIMEOUT_MS = 15000

// 由 /api/config 的 turnstile_enabled 驱动：未启用时不携带任何 Turnstile 头
let turnstileGlobalEnabled = null // null = 首次探测未知, true = 启用, false = 关闭
let redirectingToAdmin = false
let reverifyHandler = null

export function setTurnstileGlobalEnabled(enabled) {
  turnstileGlobalEnabled = enabled === true
}

export function isTurnstileGlobalEnabled() {
  return turnstileGlobalEnabled === true
}

export function registerTurnstileReverifyHandler(fn) {
  reverifyHandler = fn
}

export function getStoredJwt() {
  try {
    return localStorage.getItem(STORAGE_KEYS.JWT_TOKEN) || ''
  } catch {
    return ''
  }
}

export function clearStoredJwt() {
  try {
    localStorage.removeItem(STORAGE_KEYS.JWT_TOKEN)
  } catch {
    // ignore
  }
}

export function clearTurnstileStorage() {
  try {
    localStorage.removeItem(STORAGE_KEYS.TURNSTILE_TOKEN)
    localStorage.removeItem(STORAGE_KEYS.TURNSTILE_VERIFIED)
  } catch {
    // ignore
  }
}

export function setTurnstileToken(token) {
  try {
    if (token) {
      localStorage.setItem(STORAGE_KEYS.TURNSTILE_TOKEN, token)
    }
  } catch {
    // ignore
  }
}

export function getTurnstileVerified() {
  try {
    return localStorage.getItem(STORAGE_KEYS.TURNSTILE_VERIFIED) || ''
  } catch {
    return ''
  }
}

export function redirectToAdminLogin(apiIndex = 0) {
  if (typeof window === 'undefined' || redirectingToAdmin) return
  redirectingToAdmin = true
  clearStoredJwt()
  const target = getAdminEntryUrl(apiIndex)
  window.location.replace(target)
}

function buildHeaders(options = {}) {
  const {
    includeAuth = true,
    allowTurnstile = true,
    forceTurnstileToken = false,
    hasBody = false
  } = options

  const headers = {}
  if (hasBody) {
    headers['Content-Type'] = 'application/json'
  }

  if (includeAuth) {
    const jwt = getStoredJwt()
    if (jwt) {
      headers['Authorization'] = `Bearer ${jwt}`
    }
  }

  // 严格遵守规则五：turnstile_enabled !== true 时不携带 Turnstile 头
  // 仅当 turnstileGlobalEnabled === true、首次 /api/config 探测且本地已有缓存凭证、或显式交换 token 时携带
  const shouldAttachTurnstile =
    allowTurnstile &&
    (turnstileGlobalEnabled === true || forceTurnstileToken || turnstileGlobalEnabled === null)

  if (shouldAttachTurnstile) {
    const verified = getTurnstileVerified()
    const rawToken = (() => {
      try {
        return localStorage.getItem(STORAGE_KEYS.TURNSTILE_TOKEN) || ''
      } catch {
        return ''
      }
    })()

    if (forceTurnstileToken && rawToken) {
      headers['X-Turnstile-Token'] = rawToken
    } else if (verified) {
      headers['X-Turnstile-Verified'] = verified
    } else if (turnstileGlobalEnabled === true && rawToken) {
      headers['X-Turnstile-Token'] = rawToken
    }
  }

  return headers
}

async function fetchWithTimeout(url, init, timeoutMs) {
  if (!timeoutMs) return fetch(url, init)
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

export async function requestApi(method, path, body = null, options = {}) {
  const {
    apiIndex = 0,
    baseUrl = null,
    includeAuth = true,
    allowTurnstile = true,
    forceTurnstileToken = false,
    autoRedirect401 = true,
    autoReverify403 = true,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    _retried403 = false
  } = options

  const bases = getApiBases()
  const resolvedBase = baseUrl !== null ? baseUrl : (bases[apiIndex] ?? bases[0] ?? '')
  const url = `${resolvedBase}${path}`
  const hasBody = body !== null && body !== undefined
  const headers = buildHeaders({ includeAuth, allowTurnstile, forceTurnstileToken, hasBody })

  try {
    const res = await fetchWithTimeout(
      url,
      {
        method,
        headers,
        body: hasBody ? JSON.stringify(body) : undefined,
        credentials: 'include'
      },
      timeoutMs
    )

    if (res.status === 401) {
      clearStoredJwt()
      if (autoRedirect401) {
        redirectToAdminLogin(apiIndex)
      }
      return {
        ok: false,
        status: 401,
        error: 'Unauthorized',
        baseUrl: resolvedBase
      }
    }

    if (res.status === 403) {
      clearTurnstileStorage()
      if (autoReverify403 && !_retried403 && typeof reverifyHandler === 'function') {
        const verifiedOk = await reverifyHandler(apiIndex)
        if (verifiedOk) {
          return requestApi(method, path, body, { ...options, _retried403: true })
        }
      }
      return {
        ok: false,
        status: 403,
        error: 'Turnstile verification required',
        baseUrl: resolvedBase
      }
    }

    let json = null
    try {
      json = await res.json()
    } catch {
      json = null
    }

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        code: json?.code ?? res.status,
        message: json?.message || null,
        error: json?.error || json?.message || `HTTP ${res.status}`,
        baseUrl: resolvedBase
      }
    }

    if (json && typeof json === 'object' && json.turnstile_verified) {
      try {
        localStorage.setItem(STORAGE_KEYS.TURNSTILE_VERIFIED, json.turnstile_verified)
        localStorage.removeItem(STORAGE_KEYS.TURNSTILE_TOKEN)
      } catch {
        // ignore
      }
    }

    return {
      ok: true,
      status: res.status,
      data: json,
      baseUrl: resolvedBase
    }
  } catch (err) {
    const isAbort = err?.name === 'AbortError'
    const msg = String(err?.message || 'Network Error')
    const corsError = !isAbort && /failed to fetch|networkerror|cors|load failed/i.test(msg)
    return {
      ok: false,
      status: 0,
      timeout: isAbort,
      corsError,
      error: isAbort ? 'Request Timeout' : msg,
      baseUrl: resolvedBase
    }
  }
}

export const http = {
  get(path, options = {}) {
    return requestApi('GET', path, null, options)
  },
  post(path, body, options = {}) {
    return requestApi('POST', path, body, options)
  },
  async getAll(path, options = {}) {
    const bases = getApiBases()
    const tasks = bases.map((baseUrl, index) =>
      requestApi('GET', path, null, { ...options, baseUrl, apiIndex: index })
    )
    return Promise.all(tasks)
  }
}
