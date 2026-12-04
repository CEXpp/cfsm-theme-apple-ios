import { ref, computed } from 'vue'
import { ACCENT_PRESETS, DEFAULT_THEME_OPTIONS, STORAGE_KEYS } from '../utils/constants.js'
import { saveRemoteThemeOptions, appConfigState } from '../utils/api.js'
import { getStoredJwt } from '../utils/http.js'

const appearanceMode = ref('auto') // 'auto' | 'light' | 'dark'
const resolvedScheme = ref('light') // 'light' | 'dark'
const themeOptions = ref({ ...DEFAULT_THEME_OPTIONS })
const savingThemeOptions = ref(false)

let mediaQuery = null
let listenerBound = false

function detectSystemScheme() {
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  }
  return 'light'
}

function syncDomAppearance() {
  const scheme = appearanceMode.value === 'auto' ? detectSystemScheme() : appearanceMode.value
  resolvedScheme.value = scheme

  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.setAttribute('data-scheme', scheme)
  document.body.classList.toggle('ios-dark', scheme === 'dark')
  document.body.classList.toggle('ios-light', scheme === 'light')

  const preset = ACCENT_PRESETS[themeOptions.value.accent] || ACCENT_PRESETS.blue
  const activeHex = scheme === 'dark' ? preset.dark : preset.light
  root.style.setProperty('--ios-accent', activeHex)
}

function bindSystemMediaListener() {
  if (listenerBound || typeof window === 'undefined' || !window.matchMedia) return
  listenerBound = true
  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  const onChange = () => {
    if (appearanceMode.value === 'auto') {
      syncDomAppearance()
    }
  }
  if (mediaQuery.addEventListener) {
    mediaQuery.addEventListener('change', onChange)
  } else if (mediaQuery.addListener) {
    mediaQuery.addListener(onChange)
  }
}

export function normalizeUserThemeOptions(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const layout = ['widget', 'compact', 'list'].includes(src.layout) ? src.layout : DEFAULT_THEME_OPTIONS.layout
  const accent = ACCENT_PRESETS[src.accent] ? src.accent : DEFAULT_THEME_OPTIONS.accent
  const cardStyle = ['rings', 'bars'].includes(src.cardStyle) ? src.cardStyle : DEFAULT_THEME_OPTIONS.cardStyle
  const threeNetRows = [3, 4, 6, 8].includes(Number(src.threeNetRows))
    ? Number(src.threeNetRows)
    : DEFAULT_THEME_OPTIONS.threeNetRows

  return {
    layout,
    accent,
    cardStyle,
    showGpuOnCard: src.showGpuOnCard !== false,
    showConnOnCard: src.showConnOnCard !== false,
    showFinancePill: src.showFinancePill !== false,
    threeNetRows
  }
}

export function initThemeFromConfig(config) {
  bindSystemMediaListener()

  // 合并服务端保存的 theme_options（所有缺失键均有默认值）
  themeOptions.value = normalizeUserThemeOptions(config?.theme_options)

  // 外观由后台 preferred_theme 驱动；当前会话内允许临时预览切换
  const sessionAppearance = typeof sessionStorage !== 'undefined'
    ? sessionStorage.getItem(STORAGE_KEYS.THEME_MODE_SESSION)
    : null
  const pref = sessionAppearance || config?.preferred_theme || 'auto'
  appearanceMode.value = ['auto', 'light', 'dark'].includes(pref) ? pref : 'auto'

  syncDomAppearance()
}

export function useTheme() {
  const canPersistToServer = computed(() => {
    return Boolean(getStoredJwt() || appConfigState.value?.authorization === true)
  })

  function setAppearance(mode) {
    if (!['auto', 'light', 'dark'].includes(mode)) return
    appearanceMode.value = mode
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(STORAGE_KEYS.THEME_MODE_SESSION, mode)
    }
    syncDomAppearance()
  }

  function updateThemeOption(key, value) {
    themeOptions.value = normalizeUserThemeOptions({
      ...themeOptions.value,
      [key]: value
    })
    syncDomAppearance()
  }

  async function persistThemeOptionsToServer() {
    savingThemeOptions.value = true
    try {
      const payload = normalizeUserThemeOptions(themeOptions.value)
      const saved = await saveRemoteThemeOptions(payload, 0)
      themeOptions.value = normalizeUserThemeOptions(saved)
      syncDomAppearance()
      return true
    } finally {
      savingThemeOptions.value = false
    }
  }

  return {
    appearanceMode,
    resolvedScheme,
    themeOptions,
    savingThemeOptions,
    canPersistToServer,
    setAppearance,
    updateThemeOption,
    persistThemeOptionsToServer
  }
}
