let apiBases = []
let configuredFromMeta = false

const stripTrailingSlash = (value) => String(value || '').trim().replace(/\/+$/, '')

export function initRuntimeConfig() {
  configuredFromMeta = false
  const origin = typeof window !== 'undefined' ? stripTrailingSlash(window.location.origin) : ''

  if (typeof document !== 'undefined') {
    const metaContent = document.querySelector('meta[name="apiBase"]')?.getAttribute('content') || ''
    const parsed = metaContent
      .split(',')
      .map((item) => stripTrailingSlash(item))
      .filter(Boolean)

    if (parsed.length > 0) {
      configuredFromMeta = true
      apiBases = [...new Set(parsed)]
      return apiBases
    }
  }

  apiBases = origin ? [origin] : ['']
  return apiBases
}

export function getApiBases() {
  if (apiBases.length === 0) {
    return initRuntimeConfig()
  }
  return apiBases
}

export function hasMultipleApiBases() {
  return getApiBases().length > 1
}

export function hasConfiguredMetaApiBase() {
  return configuredFromMeta
}

export function isSameOriginBase(baseUrl) {
  if (typeof window === 'undefined' || !baseUrl) return true
  try {
    const u = new URL(baseUrl, window.location.origin)
    return u.origin === window.location.origin
  } catch {
    return true
  }
}

export function getWsBaseByIndex(index = 0) {
  const bases = getApiBases()
  const target = bases[index] || bases[0] || (typeof window !== 'undefined' ? window.location.origin : '')
  try {
    const u = new URL(target, typeof window !== 'undefined' ? window.location.origin : 'http://localhost')
    const proto = u.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${u.host}`
  } catch {
    const proto = typeof window !== 'undefined' && window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = typeof window !== 'undefined' ? window.location.host : 'localhost'
    return `${proto}//${host}`
  }
}

/**
 * 管理入口固定跳转到 /admin#/admin
 * 同源部署返回 '/admin#/admin'；纯静态跨域托管返回对应源站的 '<origin>/admin#/admin'
 */
export function getAdminEntryUrl(apiIndex = 0) {
  const bases = getApiBases()
  const base = bases[apiIndex] || bases[0] || ''
  if (!base || isSameOriginBase(base)) {
    return '/admin#/admin'
  }
  return `${base}/admin#/admin`
}

/**
 * 静态图标路径：同源直接用 /flags/<code>.svg 与 /os-icons/<file>；
 * 纯静态跨域部署（如 GitHub Pages）自动回源到第一个 Worker origin 下的默认皮肤静态目录
 */
export function resolveDefaultStaticPath(pathStr, apiIndex = 0) {
  const clean = '/' + String(pathStr || '').replace(/^\/+/, '')
  const bases = getApiBases()
  const base = bases[apiIndex] || bases[0] || ''
  if (!base || isSameOriginBase(base)) {
    return clean
  }
  return `${base}${clean}`
}
