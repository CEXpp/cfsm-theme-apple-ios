import { ref, computed } from 'vue'
import { STORAGE_KEYS } from './constants.js'

const MESSAGES = {
  zh: {
    allDevices: '全部设备',
    online: '在线',
    offline: '离线',
    totalNodes: '节点总数',
    liveConnected: '实时连接',
    livePaused: '后台静默',
    liveDisconnected: '连接已断',
    searchPlaceholder: '搜索服务器名称、系统、分组或标签…',
    viewWidget: '小组件',
    viewCompact: '磁贴',
    viewList: '列表',
    controlCenter: '控制中心',
    adminPanel: '管理后台',
    appearance: '外观模式',
    themeAuto: '自动',
    themeLight: '浅色',
    themeDark: '深色',
    language: '界面语言',
    accentColor: 'iPhone 强调色',
    cardGaugeStyle: '指标展示样式',
    gaugeRings: '健身圆环',
    gaugeBars: '液态进度条',
    threeNetRows: '三网卡片行数',
    displayToggles: '卡片附加模块',
    showGpuOnCard: '显示 GPU 状态条',
    showConnOnCard: '显示连接数与进程',
    showFinancePill: '灵动岛显示资产估算',
    saveToCloud: '保存到服务端 (theme_options)',
    saving: '正在同步…',
    savedSuccess: '已同步至服务端',
    loginToSaveHint: '当前为访客浏览，修改仅在当前页面生效；管理员登录后可永久保存至服务端。',
    cpu: '处理器',
    memory: '内存',
    swap: '交换分区',
    disk: '存储空间',
    diskIo: '磁盘 I/O',
    gpu: '图形处理器',
    network: '网络速率',
    trafficMonthly: '月度流量',
    trafficTotal: '累计流量',
    carrierLatency: '三网与节点延迟',
    packetLoss: '丢包率',
    timeout: '超时',
    unconfigured: '未启用',
    uptime: '运行时间',
    loadAvg: '系统负载',
    processes: '进程数',
    connections: 'TCP / UDP',
    free: '免费',
    expired: '已到期',
    daysLeft: '天后到期',
    autoRenew: '自动续费',
    backToHome: '所有设备',
    quickPeek: '快速预览',
    openFullDetail: '查看完整历史曲线与硬件详情',
    aboutDevice: '关于本机',
    osSystem: '操作系统',
    kernelVersion: '内核版本',
    cpuModel: '处理器型号',
    architecture: '系统架构',
    bootTime: '启动时间',
    ipReachability: '网络协议栈',
    billingCycle: '计费周期',
    expireDate: '到期日期',
    trafficResetDay: '流量重置日',
    everyMonthDay: '每月 {day} 日',
    historyCharts: '历史性能趋势',
    loginRequiredRange: '查看 24 小时以上历史需要管理员登录',
    noServersTitle: '暂无可显示的服务器',
    noServersDesc: '当前筛选条件下没有匹配节点，或尚未添加探针设备。',
    corsWarningTitle: '跨域连接被拦截 (CORS)',
    corsWarningDesc: '请在对应 Cloudflare Worker 的环境变量中添加 CORS_ALLOWED_ORIGINS（纯 origin，英文逗号分隔，不带路径或结尾斜杠）。',
    wsTimeoutTitle: '实时监控已达设定时长',
    wsTimeoutDesc: '为保护 Cloudflare Workers 与 D1 免费额度，单次实时连接已满 {minutes} 分钟并暂停。是否继续保持实时推送？',
    wsContinue: '继续实时连接',
    wsStop: '保持静态展示',
    humanVerifyTitle: '安全验证',
    humanVerifyDesc: '请完成 Cloudflare Turnstile 人机验证以继续访问监控面板',
    verifyFailed: '人机验证未通过',
    retryVerify: '重新验证',
    dbUpgradeNeeded: '后端数据库结构需要升级，请前往管理后台执行升级。',
    loadFailed: '数据加载失败',
    retry: '重试',
    workersUpdateAvailable: 'Workers 有新版本可用',
    estMonthlyCost: '月均支出',
    estRemainingVal: '剩余价值',
    defaultGroup: '默认分组',
    unknownRegion: '未知区域'
  },
  en: {
    allDevices: 'All Devices',
    online: 'Online',
    offline: 'Offline',
    totalNodes: 'Total Nodes',
    liveConnected: 'Live',
    livePaused: 'Paused',
    liveDisconnected: 'Offline',
    searchPlaceholder: 'Search name, OS, group or tag…',
    viewWidget: 'Widgets',
    viewCompact: 'Compact',
    viewList: 'List',
    controlCenter: 'Control Center',
    adminPanel: 'Admin',
    appearance: 'Appearance',
    themeAuto: 'Auto',
    themeLight: 'Light',
    themeDark: 'Dark',
    language: 'Language',
    accentColor: 'iPhone Accent',
    cardGaugeStyle: 'Card Gauge Style',
    gaugeRings: 'Activity Rings',
    gaugeBars: 'Liquid Bars',
    threeNetRows: 'Latency Rows',
    displayToggles: 'Card Modules',
    showGpuOnCard: 'Show GPU Strip',
    showConnOnCard: 'Show TCP/UDP & Procs',
    showFinancePill: 'Dynamic Island Asset Value',
    saveToCloud: 'Save to Server (theme_options)',
    saving: 'Saving…',
    savedSuccess: 'Saved to Server',
    loginToSaveHint: 'Browsing as guest — previews apply locally. Sign in at Admin to persist to server.',
    cpu: 'CPU',
    memory: 'Memory',
    swap: 'Swap',
    disk: 'Storage',
    diskIo: 'Disk I/O',
    gpu: 'GPU',
    network: 'Network',
    trafficMonthly: 'Monthly Quota',
    trafficTotal: 'Total Traffic',
    carrierLatency: 'Carrier Latency',
    packetLoss: 'Packet Loss',
    timeout: 'Timeout',
    unconfigured: 'Disabled',
    uptime: 'Uptime',
    loadAvg: 'Load Avg',
    processes: 'Processes',
    connections: 'TCP / UDP',
    free: 'Free',
    expired: 'Expired',
    daysLeft: 'd left',
    autoRenew: 'Auto-Renew',
    backToHome: 'Devices',
    quickPeek: 'Quick Look',
    openFullDetail: 'Open Full History & Device Specs',
    aboutDevice: 'About This Server',
    osSystem: 'Operating System',
    kernelVersion: 'Kernel',
    cpuModel: 'Processor',
    architecture: 'Architecture',
    bootTime: 'Boot Time',
    ipReachability: 'IP Stack',
    billingCycle: 'Billing',
    expireDate: 'Expires',
    trafficResetDay: 'Reset Day',
    everyMonthDay: 'Day {day} monthly',
    historyCharts: 'Telemetry History',
    loginRequiredRange: 'Sign in at Admin to inspect > 24h history',
    noServersTitle: 'No Servers Found',
    noServersDesc: 'No servers match the active filter or none are registered yet.',
    corsWarningTitle: 'Cross-Origin Request Blocked (CORS)',
    corsWarningDesc: 'Add CORS_ALLOWED_ORIGINS (pure origins, comma-separated, no trailing slash) in each Cloudflare Worker environment.',
    wsTimeoutTitle: 'Live Stream Timeout Reached',
    wsTimeoutDesc: 'To conserve Cloudflare Workers & D1 quota, the live stream paused after {minutes} minutes. Continue streaming?',
    wsContinue: 'Continue Live',
    wsStop: 'Stay Static',
    humanVerifyTitle: 'Security Check',
    humanVerifyDesc: 'Complete Cloudflare Turnstile verification to view server telemetry.',
    verifyFailed: 'Verification Failed',
    retryVerify: 'Try Again',
    dbUpgradeNeeded: 'Database schema upgrade required. Please upgrade in Admin.',
    loadFailed: 'Failed to Load Telemetry',
    retry: 'Retry',
    workersUpdateAvailable: 'Workers update available',
    estMonthlyCost: 'Monthly Est.',
    estRemainingVal: 'Remaining Value',
    defaultGroup: 'Default',
    unknownRegion: 'Unknown'
  }
}

export const currentLang = ref('zh')

function detectBrowserLang() {
  if (typeof navigator === 'undefined') return 'zh'
  const nav = String(navigator.language || '').toLowerCase()
  return nav.startsWith('zh') ? 'zh' : 'en'
}

export function resolveLang(pref) {
  const val = String(pref || 'auto').trim().toLowerCase()
  if (val.startsWith('zh')) return 'zh'
  if (val.startsWith('en')) return 'en'
  return detectBrowserLang()
}

export function initLanguageFromConfig(defaultLanguage) {
  const sessionOverride = typeof sessionStorage !== 'undefined'
    ? sessionStorage.getItem(STORAGE_KEYS.LANG_SESSION)
    : null
  const effective = sessionOverride ? resolveLang(sessionOverride) : resolveLang(defaultLanguage)
  currentLang.value = effective
  if (typeof document !== 'undefined') {
    document.documentElement.lang = effective === 'zh' ? 'zh-CN' : 'en'
  }
}

export function setLanguage(lang) {
  const resolved = resolveLang(lang)
  currentLang.value = resolved
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(STORAGE_KEYS.LANG_SESSION, resolved)
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = resolved === 'zh' ? 'zh-CN' : 'en'
  }
}

export function useI18n() {
  const t = computed(() => MESSAGES[currentLang.value] || MESSAGES.zh)
  return {
    lang: currentLang,
    t,
    setLanguage
  }
}
