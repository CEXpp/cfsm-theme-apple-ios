export const ONLINE_THRESHOLD_MS = 5 * 60 * 1000 // 5 分钟（300,000 ms）

export const WS_RECONNECT = Object.freeze({
  INITIAL_DELAY_MS: 1000,
  MAX_DELAY_MS: 30000,
  MAX_ATTEMPTS: 10
})

export const ALLOWED_HISTORY_HOURS = Object.freeze([
  0.167,
  0.5,
  1,
  6,
  12,
  24,
  48,
  96,
  168
])

export const DEFAULT_HISTORY_HOURS = 0.167

export const STORAGE_KEYS = Object.freeze({
  JWT_TOKEN: 'jwt_token',
  TURNSTILE_TOKEN: 'turnstile_token',
  TURNSTILE_VERIFIED: 'turnstile_verified',
  THEME_MODE_SESSION: 'cfsm_ios_appearance',
  LANG_SESSION: 'cfsm_ios_lang'
})

export const DEFAULT_THEME_OPTIONS = Object.freeze({
  layout: 'widget',       // 'widget' | 'compact' | 'list'
  accent: 'blue',         // 'blue' | 'green' | 'indigo' | 'orange' | 'pink' | 'titanium'
  cardStyle: 'rings',     // 'rings' | 'bars'
  showGpuOnCard: true,
  showConnOnCard: true,
  showFinancePill: true,
  threeNetRows: 4         // 3 | 4 | 6 | 8
})

export const ACCENT_PRESETS = Object.freeze({
  blue: { key: 'blue', labelZh: 'iOS 经典蓝', labelEn: 'iOS Blue', light: '#007AFF', dark: '#0A84FF' },
  green: { key: 'green', labelZh: '翡翠活力绿', labelEn: 'iOS Green', light: '#34C759', dark: '#30D158' },
  indigo: { key: 'indigo', labelZh: '深空靛蓝', labelEn: 'Indigo', light: '#5856D6', dark: '#5E5CE6' },
  orange: { key: 'orange', labelZh: '星光活力橙', labelEn: 'iOS Orange', light: '#FF9500', dark: '#FF9F0A' },
  pink: { key: 'pink', labelZh: '霓虹樱桃粉', labelEn: 'iOS Pink', light: '#FF2D55', dark: '#FF375F' },
  titanium: { key: 'titanium', labelZh: '原色钛金属', labelEn: 'Natural Titanium', light: '#6E6E73', dark: '#98989D' }
})

export const PROBE_DEFS = Object.freeze([
  { key: 'ct', pingField: 'ping_ct', lossField: 'loss_ct', configNameKey: 'custom_ct_name', fallback: 'CT', color: '#007AFF' },
  { key: 'cu', pingField: 'ping_cu', lossField: 'loss_cu', configNameKey: 'custom_cu_name', fallback: 'CU', color: '#FF9500' },
  { key: 'cm', pingField: 'ping_cm', lossField: 'loss_cm', configNameKey: 'custom_cm_name', fallback: 'CM', color: '#34C759' },
  { key: 'bd', pingField: 'ping_bd', lossField: 'loss_bd', configNameKey: 'custom_bd_name', fallback: 'BGP', color: '#AF52DE' },
  { key: 'node_1', pingField: 'ping_node_1', lossField: 'loss_node_1', configNameKey: 'node_1_name', fallback: 'Node 1', color: '#FF2D55' },
  { key: 'node_2', pingField: 'ping_node_2', lossField: 'loss_node_2', configNameKey: 'node_2_name', fallback: 'Node 2', color: '#5AC8FA' },
  { key: 'node_3', pingField: 'ping_node_3', lossField: 'loss_node_3', configNameKey: 'node_3_name', fallback: 'Node 3', color: '#5856D6' },
  { key: 'node_4', pingField: 'ping_node_4', lossField: 'loss_node_4', configNameKey: 'node_4_name', fallback: 'Node 4', color: '#FFCC00' }
])
