<template>
  <div class="detail-page">
    <!-- iOS 顶部毛玻璃导航栏 -->
    <header class="ios-detail-nav ios-glass">
      <div class="ios-container detail-nav-inner">
        <button type="button" class="ios-back-btn" @click="goBack">
          <svg viewBox="0 0 12 20" width="11" height="18" fill="none" stroke="currentColor" stroke-width="2.4">
            <path d="M10 2L2 10l8 8" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <span>{{ t.backToHome }}</span>
        </button>

        <div class="detail-nav-center">
          <img
            v-if="server"
            class="detail-nav-flag"
            :src="getFlagIconUrl(server.region, apiIndex)"
            :alt="server.region || 'XX'"
            @error="onFlagErr"
          />
          <span class="detail-nav-title">{{ server?.name || serverId }}</span>
        </div>

        <div class="detail-nav-right">
          <span class="detail-ws-pill" :class="{ live: wsConnected, paused: wsPaused }">
            <i class="ws-dot"></i>
            <span>{{ wsConnected ? t.liveConnected : (wsPaused ? t.livePaused : t.liveDisconnected) }}</span>
          </span>
          <a :href="adminHref" class="ios-icon-btn nav-sm-btn" :title="t.adminPanel">⚙</a>
        </div>
      </div>
    </header>

    <main class="ios-container detail-main">
      <div v-if="loading && !server" class="detail-loading-box ios-glass">
        <div class="ios-spinner"></div>
      </div>

      <div v-else-if="pageError && !server" class="detail-error-box ios-glass">
        <h3>{{ t.loadFailed }}</h3>
        <p>{{ pageError }}</p>
        <button type="button" class="ios-primary-btn" @click="loadDetailAndHistory">{{ t.retry }}</button>
      </div>

      <template v-else-if="server">
        <!-- 顶部实时概览小组件卡片组 -->
        <section class="detail-hero-grid tabular">
          <!-- 设备身份与在线状态大卡 -->
          <div class="hero-identity-card ios-glass">
            <div class="hi-top">
              <div class="hi-os-box">
                <img :src="getOSIconUrl(server.os, apiIndex)" :alt="server.os || 'OS'" @error="onOsErr" />
              </div>
              <div class="hi-titles">
                <div class="hi-name-line">
                  <h1>{{ server.name || server.id }}</h1>
                  <span class="hi-online-badge" :class="online ? 'on' : 'off'">
                    {{ online ? t.online : t.offline }}
                  </span>
                </div>
                <p>{{ server.os || 'Unknown OS' }} · {{ server.arch || '-' }}</p>
              </div>
            </div>

            <div class="hi-pills">
              <span v-if="String(server.ip_v4) === '1'" class="hi-chip">IPv4</span>
              <span v-if="String(server.ip_v6) === '1'" class="hi-chip v6">IPv6</span>
              <span v-for="(tag, idx) in serverTags" :key="idx" class="hi-chip muted">#{{ tag }}</span>
              <span v-if="priceText" class="hi-chip">{{ priceText }}</span>
              <span v-if="expireInfo" class="hi-chip" :class="{ urgent: expireInfo.urgent }">
                {{ expireInfo.text }}
              </span>
            </div>
          </div>

          <!-- 实时 CPU / 内存 / 存储 / 网络 四磁贴 -->
          <div class="hero-stat-tile ios-glass">
            <span class="hst-label">{{ t.cpu }}</span>
            <strong class="hst-value" style="color: var(--ios-pink)">{{ clampPercent(server.cpu).toFixed(1) }}%</strong>
            <small>{{ server.cpu_cores || '-' }} Cores · Load {{ server.load_avg || '0.00' }}</small>
          </div>

          <div class="hero-stat-tile ios-glass">
            <span class="hst-label">{{ t.memory }}</span>
            <strong class="hst-value" style="color: var(--ios-green)">{{ ramPercentText }}%</strong>
            <small>{{ formatMegabytes(server.ram_used) }} / {{ formatMegabytes(server.ram_total) }}</small>
          </div>

          <div class="hero-stat-tile ios-glass">
            <span class="hst-label">{{ t.disk }}</span>
            <strong class="hst-value" style="color: var(--ios-teal)">{{ diskPercentText }}%</strong>
            <small>{{ formatMegabytes(server.disk_used) }} / {{ formatMegabytes(server.disk_total) }}</small>
          </div>

          <div class="hero-stat-tile ios-glass">
            <span class="hst-label">{{ t.network }}</span>
            <strong class="hst-speeds">
              <span class="c-green">↓ {{ formatSpeed(server.net_in_speed) }}</span>
              <span class="c-blue">↑ {{ formatSpeed(server.net_out_speed) }}</span>
            </strong>
            <small>TCP {{ server.tcp_conn || 0 }} · UDP {{ server.udp_conn || 0 }} · Proc {{ server.processes || 0 }}</small>
          </div>
        </section>

        <!-- 实时三网与自定义节点延迟/丢包胶囊面板（严格区分 false / null / 0 三态） -->
        <section v-if="visibleProbes.length > 0" class="detail-probes-card ios-glass tabular">
          <h2 class="section-heading">{{ t.carrierLatency }}</h2>
          <div class="probes-grid">
            <div v-for="p in visibleProbes" :key="p.key" class="probe-tile">
              <div class="pt-head">
                <span class="pt-dot" :style="{ background: p.color }"></span>
                <span class="pt-name">{{ p.label }}</span>
              </div>
              <div class="pt-body">
                <strong :class="{ 'is-timeout': p.pingTri.state === 'timeout' }">
                  {{ p.pingTri.state === 'ok' ? `${Math.round(p.pingTri.value)} ms` : t.timeout }}
                </strong>
                <span class="pt-loss" :class="{ 'is-timeout': p.lossTri.state === 'timeout' }">
                  <template v-if="p.lossTri.state === 'ok'">{{ p.lossTri.value }}%</template>
                  <template v-else-if="p.lossTri.state === 'timeout'">{{ t.timeout }}</template>
                </span>
              </div>
            </div>
          </div>
        </section>

        <!-- 历史曲线区：严格仅允许 9 档 hours，默认 0.167（10 分钟），仅用户主动点击切换时查询 -->
        <section class="detail-history-section">
          <div class="history-toolbar">
            <h2 class="section-heading">{{ t.historyCharts }}</h2>

            <div class="ios-segmented time-range-seg tabular">
              <button
                v-for="opt in TIME_RANGE_OPTIONS"
                :key="opt.hours"
                type="button"
                class="ios-seg-btn"
                :class="{ active: selectedHours === opt.hours }"
                @click="onSelectHours(opt.hours)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>

          <div v-if="dbUpgradeWarning" class="ios-db-banner ios-glass">
            {{ t.dbUpgradeNeeded }}
          </div>

          <div class="charts-grid">
            <!-- 1. CPU 历史曲线 -->
            <IosChartCard
              :title="t.cpu"
              :subtitle="`${clampPercent(server.cpu).toFixed(1)}%`"
              :timestamps="chartTimestamps"
              :series="cpuSeries"
              :y-max-fixed="100"
              :format-y="(v) => `${v.toFixed(0)}%`"
              :hours-range="selectedHours"
            />

            <!-- 2. 内存与 Swap 历史曲线 -->
            <IosChartCard
              :title="`${t.memory} & ${t.swap}`"
              :subtitle="`${ramPercentText}%`"
              :timestamps="chartTimestamps"
              :series="memorySeries"
              :y-max-fixed="100"
              :format-y="(v) => `${v.toFixed(0)}%`"
              :hours-range="selectedHours"
            />

            <!-- 3. 网络吞吐历史曲线 -->
            <IosChartCard
              :title="t.network"
              :subtitle="`↓ ${formatSpeed(server.net_in_speed)} · ↑ ${formatSpeed(server.net_out_speed)}`"
              :timestamps="chartTimestamps"
              :series="networkSeries"
              :format-y="(v) => formatSpeed(v)"
              :hours-range="selectedHours"
            />

            <!-- 4. 系统负载历史曲线 -->
            <IosChartCard
              :title="t.loadAvg"
              :subtitle="server.load_avg || '0.00'"
              :timestamps="chartTimestamps"
              :series="loadSeries"
              :format-y="(v) => v.toFixed(2)"
              :hours-range="selectedHours"
            />

            <!-- 5. 存储占用曲线 -->
            <IosChartCard
              :title="t.disk"
              :subtitle="`${diskPercentText}%`"
              :timestamps="chartTimestamps"
              :series="diskUsageSeries"
              :y-max-fixed="100"
              :format-y="(v) => `${v.toFixed(0)}%`"
              :hours-range="selectedHours"
            />

            <!-- 6. 磁盘 IO 图表：严格遵守规则四，disk 对象缺失时不渲染！ -->
            <IosChartCard
              v-if="hasDiskIoChart"
              :title="t.diskIo"
              :subtitle="diskIoSubtitle"
              :timestamps="chartTimestamps"
              :series="diskIoSeries"
              :format-y="(v) => formatSpeed(v)"
              :hours-range="selectedHours"
            />

            <!-- 7. GPU 图表：只用 gpu_info（JSON.parse），无 GPU 时不渲染 -->
            <IosChartCard
              v-if="gpuSeries.length > 0"
              :title="t.gpu"
              :subtitle="gpuSubtitle"
              :timestamps="chartTimestamps"
              :series="gpuSeries"
              :y-max-fixed="100"
              :format-y="(v) => `${v.toFixed(0)}%`"
              :hours-range="selectedHours"
            />

            <!-- 8. 连接数与进程曲线 -->
            <IosChartCard
              :title="`${t.connections} & ${t.processes}`"
              :subtitle="`TCP ${server.tcp_conn || 0} / UDP ${server.udp_conn || 0}`"
              :timestamps="chartTimestamps"
              :series="connSeries"
              :format-y="(v) => `${Math.round(v)}`"
              :hours-range="selectedHours"
            />

            <!-- 9. 三网与节点延迟曲线（全部复用同一个 /api/history/all 响应，无额外请求！） -->
            <IosChartCard
              v-if="pingChartSeries.length > 0"
              :title="t.carrierLatency"
              :timestamps="chartTimestamps"
              :series="pingChartSeries"
              :format-y="(v) => `${Math.round(v)}ms`"
              :hours-range="selectedHours"
              :show-timeout-dots="true"
            />

            <!-- 10. 丢包率曲线（全部复用同一个 /api/history/all 响应；null 保留图例，0% 有效展示） -->
            <IosChartCard
              v-if="lossChartSeries.length > 0"
              :title="t.packetLoss"
              :timestamps="chartTimestamps"
              :series="lossChartSeries"
              :y-max-fixed="100"
              :format-y="(v) => `${v.toFixed(0)}%`"
              :hours-range="selectedHours"
              :show-timeout-dots="true"
            />
          </div>
        </section>

        <!-- iPhone 设置 -> 通用 -> 关于本机 风格分组硬件规格表 -->
        <section class="about-device-section">
          <h2 class="section-heading">{{ t.aboutDevice }}</h2>
          <div class="ios-about-table ios-glass tabular">
            <div class="about-row">
              <span class="about-key">{{ t.osSystem }}</span>
              <span class="about-val">{{ server.os || '—' }}</span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.kernelVersion }}</span>
              <span class="about-val">{{ server.kernel_version || '—' }}</span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.cpuModel }}</span>
              <span class="about-val">{{ server.cpu_info || '—' }} ({{ server.cpu_cores || '-' }} Cores)</span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.architecture }}</span>
              <span class="about-val">{{ server.arch || '—' }}</span>
            </div>
            <div v-if="currentGpus.length > 0" class="about-row">
              <span class="about-key">{{ t.gpu }}</span>
              <span class="about-val">{{ currentGpus.map((g) => g.name || `GPU ${g.id}`).join(' / ') }}</span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.uptime }}</span>
              <span class="about-val">{{ formatUptime(server.boot_time, lang, nowMs) }}</span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.ipReachability }}</span>
              <span class="about-val">
                IPv4: {{ String(server.ip_v4) === '1' ? '✓' : '✕' }} · IPv6: {{ String(server.ip_v6) === '1' ? '✓' : '✕' }}
              </span>
            </div>
            <div class="about-row">
              <span class="about-key">{{ t.trafficMonthly }}</span>
              <span class="about-val">
                ↓ {{ formatBytes(server.net_rx_monthly) }} · ↑ {{ formatBytes(server.net_tx_monthly) }}
                <template v-if="server.traffic_limit"> ({{ server.traffic_limit }})</template>
              </span>
            </div>
            <div v-if="server.reset_day" class="about-row">
              <span class="about-key">{{ t.trafficResetDay }}</span>
              <span class="about-val">{{ t.everyMonthDay.replace('{day}', String(server.reset_day)) }}</span>
            </div>
            <div v-if="priceText" class="about-row">
              <span class="about-key">{{ t.billingCycle }}</span>
              <span class="about-val">{{ priceText }}</span>
            </div>
            <div v-if="server.expire_date" class="about-row">
              <span class="about-key">{{ t.expireDate }}</span>
              <span class="about-val">
                {{ String(server.expire_date).slice(0, 10) }}
                <template v-if="String(server.auto_renewal) === '1'"> · {{ t.autoRenew }}</template>
              </span>
            </div>
          </div>
        </section>
      </template>
    </main>

    <!-- > 24h 未登录提示跳 /admin#/admin -->
    <IosAlertModal
      :show="showLoginPrompt"
      :title="t.adminPanel"
      :message="t.loginRequiredRange"
      :primary-text="t.adminPanel"
      secondary-text="✕"
      @primary="jumpToAdmin"
      @secondary="showLoginPrompt = false"
    />

    <!-- frontend_ws_timeout_minutes 到期确认 -->
    <IosAlertModal
      :show="showWsTimeoutModal"
      :title="t.wsTimeoutTitle"
      :message="timeoutMessage"
      :primary-text="t.wsContinue"
      :secondary-text="t.wsStop"
      @primary="confirmContinueWs"
      @secondary="confirmStopWs"
    />

    <IosFooter />
  </div>
</template>

<script setup>
import { ref, shallowRef, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import IosChartCard from '../components/IosChartCard.vue'
import IosAlertModal from '../components/IosAlertModal.vue'
import IosFooter from '../components/IosFooter.vue'

import { DEFAULT_HISTORY_HOURS, PROBE_DEFS } from '../utils/constants'
import {
  appConfigState,
  fetchServerHistory,
  fetchSingleServer,
  getCachedConfig,
  openMonitorSocket
} from '../utils/api'
import { getAdminEntryUrl } from '../utils/config'
import { useI18n } from '../utils/i18n'
import {
  clampPercent,
  formatBytes,
  formatExpireInfo,
  formatMegabytes,
  formatServerPrice,
  formatSpeed,
  formatUptime,
  hasValidDiskIo,
  isServerOnline,
  mergeServerPatch,
  normalizeTimestamp,
  parseGpuList,
  parseProbeTriState,
  readDiskIo
} from '../utils/format'
import { getFallbackFlagUrl, getFlagIconUrl, getOSIconUrl, getUnknownOSIconUrl } from '../utils/osIcon'
import { getProbeDisplayName } from '../composables/useServerCardData'

const TIME_RANGE_OPTIONS = [
  { hours: 0.167, label: '10m' },
  { hours: 0.5, label: '30m' },
  { hours: 1, label: '1h' },
  { hours: 6, label: '6h' },
  { hours: 12, label: '12h' },
  { hours: 24, label: '24h' },
  { hours: 48, label: '2d' },
  { hours: 96, label: '4d' },
  { hours: 168, label: '7d' }
]

const route = useRoute()
const router = useRouter()
const { lang, t } = useI18n()

const serverId = computed(() => String(route.params.id || '').trim())
const apiIndex = computed(() => {
  const idx = Number.parseInt(String(route.query.apiIndex ?? '0'), 10)
  return Number.isInteger(idx) && idx >= 0 ? idx : 0
})
const adminHref = computed(() => getAdminEntryUrl(apiIndex.value))

const server = ref(null)
const historyRows = shallowRef([])
const selectedHours = ref(DEFAULT_HISTORY_HOURS) // 默认 0.167 (10 分钟)
const loading = ref(true)
const pageError = ref('')
const dbUpgradeWarning = ref(false)
const showLoginPrompt = ref(false)

const wsConnected = ref(false)
const wsPaused = ref(false)
const showWsTimeoutModal = ref(false)
const nowMs = ref(Date.now())

let detailSocket = null
let wsStoppedByUser = false
let hiddenWhileMounted = false
let pendingPatch = null
let pendingRealtimePoints = []
let flushTimer = null

const timeoutMessage = computed(() => {
  const mins = appConfigState.value?.frontend_ws_timeout_minutes || 0
  return t.value.wsTimeoutDesc.replace('{minutes}', String(mins))
})

const online = computed(() => isServerOnline(server.value, nowMs.value))

const ramPercentText = computed(() => {
  const total = Number(server.value?.ram_total) || 0
  return total > 0 ? clampPercent(((Number(server.value?.ram_used) || 0) / total) * 100).toFixed(1) : '0.0'
})

const diskPercentText = computed(() => {
  const total = Number(server.value?.disk_total) || 0
  return total > 0 ? clampPercent(((Number(server.value?.disk_used) || 0) / total) * 100).toFixed(1) : '0.0'
})

const serverTags = computed(() =>
  String(server.value?.tags || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean)
)

const priceText = computed(() => formatServerPrice(server.value, lang.value))
const expireInfo = computed(() => formatExpireInfo(server.value, lang.value, nowMs.value))
const currentGpus = computed(() => parseGpuList(server.value?.gpu_info))

// 探测线路可见性（严格遵守三态：false 或未返回(undefined) -> 不显示；null -> 超时但保留显示；0 -> 正常显示）
const visibleProbes = computed(() => {
  const s = server.value
  if (!s) return []
  const cfg = appConfigState.value
  const list = []

  for (const def of PROBE_DEFS) {
    const pTri = parseProbeTriState(s[def.pingField])
    const lTri = parseProbeTriState(s[def.lossField])

    // 未配置/未返回 (disabled: false 或 undefined) 时不显示；null(timeout) 与 0+(ok) 必须保留展示
    if (pTri.state === 'disabled') {
      continue
    }

    list.push({
      ...def,
      label: getProbeDisplayName(def, cfg),
      pingTri: pTri,
      lossTri: lTri
    })
  }
  return list
})

// 历史曲线时间轴与各维度序列（全部派生自单次 /api/history/all 返回的 historyRows）
const chartTimestamps = computed(() =>
  historyRows.value.map((r) => normalizeTimestamp(r.timestamp ?? r.ts ?? r.last_updated, 0))
)

const cpuSeries = computed(() => [
  {
    key: 'cpu',
    label: t.value.cpu,
    color: '#FF2D55',
    values: historyRows.value.map((r) => (r.cpu !== undefined && r.cpu !== null ? clampPercent(r.cpu) : null)),
    latestText: `${clampPercent(server.value?.cpu).toFixed(1)}%`
  }
])

const memorySeries = computed(() => {
  const ramTotal = Number(server.value?.ram_total) || 0
  const swapTotal = Number(server.value?.swap_total) || 0
  const list = [
    {
      key: 'ram',
      label: t.value.memory,
      color: '#34C759',
      values: historyRows.value.map((r) => {
        const tot = Number(r.ram_total) || ramTotal
        if (tot <= 0 || r.ram_used === undefined || r.ram_used === null) return null
        return clampPercent(((Number(r.ram_used) || 0) / tot) * 100)
      }),
      latestText: `${ramPercentText.value}%`
    }
  ]

  if (swapTotal > 0) {
    const curSwapPct = clampPercent(((Number(server.value?.swap_used) || 0) / swapTotal) * 100).toFixed(1)
    list.push({
      key: 'swap',
      label: t.value.swap,
      color: '#FF9500',
      values: historyRows.value.map((r) => {
        const tot = Number(r.swap_total) || swapTotal
        if (tot <= 0 || r.swap_used === undefined || r.swap_used === null) return null
        return clampPercent(((Number(r.swap_used) || 0) / tot) * 100)
      }),
      latestText: `${curSwapPct}%`
    })
  }
  return list
})

const networkSeries = computed(() => [
  {
    key: 'net_in',
    label: '↓ RX',
    color: '#34C759',
    values: historyRows.value.map((r) => (r.net_in_speed !== undefined && r.net_in_speed !== null ? Number(r.net_in_speed) || 0 : null)),
    latestText: formatSpeed(server.value?.net_in_speed)
  },
  {
    key: 'net_out',
    label: '↑ TX',
    color: '#007AFF',
    values: historyRows.value.map((r) => (r.net_out_speed !== undefined && r.net_out_speed !== null ? Number(r.net_out_speed) || 0 : null)),
    latestText: formatSpeed(server.value?.net_out_speed)
  }
])

const loadSeries = computed(() => {
  const parseIdx = (raw, i) => {
    if (!raw) return null
    const parts = String(raw).trim().split(/\s+/)
    const v = Number.parseFloat(parts[i])
    return Number.isFinite(v) ? v : null
  }
  return [
    { key: 'load1', label: '1m', color: '#007AFF', fill: false, values: historyRows.value.map((r) => parseIdx(r.load_avg, 0)) },
    { key: 'load5', label: '5m', color: '#FF9500', fill: false, values: historyRows.value.map((r) => parseIdx(r.load_avg, 1)) },
    { key: 'load15', label: '15m', color: '#AF52DE', fill: false, values: historyRows.value.map((r) => parseIdx(r.load_avg, 2)) }
  ]
})

const diskUsageSeries = computed(() => {
  const diskTotal = Number(server.value?.disk_total) || 0
  return [
    {
      key: 'disk',
      label: t.value.disk,
      color: '#5AC8FA',
      values: historyRows.value.map((r) => {
        const tot = Number(r.disk_total) || diskTotal
        if (tot <= 0 || r.disk_used === undefined || r.disk_used === null) return null
        return clampPercent(((Number(r.disk_used) || 0) / tot) * 100)
      }),
      latestText: `${diskPercentText.value}%`
    }
  ]
})

// 磁盘 IO：仅当 server.disk 或历史行中存在有效 disk 对象时才渲染图表（规则四）
const hasDiskIoChart = computed(() => {
  if (hasValidDiskIo(server.value)) return true
  return historyRows.value.some((r) => hasValidDiskIo(r))
})

const diskIoSubtitle = computed(() => {
  const io = readDiskIo(server.value)
  if (!io) return ''
  return `R ${formatSpeed(io.read_bps)} · W ${formatSpeed(io.write_bps)} · Util ${io.util.toFixed(1)}%`
})

const diskIoSeries = computed(() => [
  {
    key: 'dio_read',
    label: 'Read B/s',
    color: '#34C759',
    values: historyRows.value.map((r) => (hasValidDiskIo(r) ? readDiskIo(r).read_bps : null))
  },
  {
    key: 'dio_write',
    label: 'Write B/s',
    color: '#FF9500',
    values: historyRows.value.map((r) => (hasValidDiskIo(r) ? readDiskIo(r).write_bps : null))
  }
])

// GPU：只读取 gpu_info（历史行为 JSON 字符串，先 JSON.parse）
const gpuSeries = computed(() => {
  const idMap = new Map()
  for (const g of currentGpus.value) {
    idMap.set(String(g.id ?? '0'), g.name || `GPU ${g.id ?? 0}`)
  }
  for (const r of historyRows.value) {
    for (const g of parseGpuList(r.gpu_info)) {
      const gid = String(g.id ?? '0')
      if (!idMap.has(gid)) idMap.set(gid, g.name || `GPU ${gid}`)
    }
  }
  if (idMap.size === 0) return []

  const palette = ['#AF52DE', '#007AFF', '#34C759', '#FF9500']
  return Array.from(idMap.entries()).map(([gid, gName], idx) => {
    const curGpu = currentGpus.value.find((g) => String(g.id ?? '0') === gid)
    const curVal = curGpu && Number.isFinite(Number(curGpu.info)) ? `${Number(curGpu.info).toFixed(1)}%` : ''
    return {
      key: `gpu_${gid}`,
      label: gName,
      color: palette[idx % palette.length],
      values: historyRows.value.map((r) => {
        const list = parseGpuList(r.gpu_info)
        const found = list.find((item) => String(item.id ?? '0') === gid)
        if (!found || found.info === null || found.info === undefined) return null
        const num = Number(found.info)
        return Number.isFinite(num) ? clampPercent(num) : null
      }),
      latestText: curVal
    }
  })
})

const gpuSubtitle = computed(() =>
  currentGpus.value
    .map((g) => (g.info !== null && g.info !== undefined ? `${Number(g.info).toFixed(1)}%` : 'N/A'))
    .join(' / ')
)

const connSeries = computed(() => [
  {
    key: 'tcp',
    label: 'TCP',
    color: '#5856D6',
    fill: false,
    values: historyRows.value.map((r) => (r.tcp_conn !== undefined && r.tcp_conn !== null ? Number(r.tcp_conn) : null))
  },
  {
    key: 'udp',
    label: 'UDP',
    color: '#FF2D55',
    fill: false,
    values: historyRows.value.map((r) => (r.udp_conn !== undefined && r.udp_conn !== null ? Number(r.udp_conn) : null))
  },
  {
    key: 'proc',
    label: t.value.processes,
    color: '#5AC8FA',
    fill: false,
    values: historyRows.value.map((r) => (r.processes !== undefined && r.processes !== null ? Number(r.processes) : null))
  }
])

// 延迟与丢包历史曲线：严格处理三态（false 不画且不在 visibleProbes；null 返回 null 触发断点且保留在图例；0 返回数值 0）
const pingChartSeries = computed(() =>
  visibleProbes.value.map((p) => ({
    key: `ping_${p.key}`,
    label: p.label,
    color: p.color,
    fill: false,
    isTimeout: p.pingTri.state === 'timeout',
    latestText: p.pingTri.state === 'ok' ? `${Math.round(p.pingTri.value)}ms` : (p.pingTri.state === 'timeout' ? t.value.timeout : ''),
    values: historyRows.value.map((r) => {
      if (!Object.prototype.hasOwnProperty.call(r, p.pingField)) return undefined
      const tri = parseProbeTriState(r[p.pingField])
      if (tri.state === 'ok') return tri.value
      if (tri.state === 'timeout') return null
      return undefined
    })
  }))
)

const lossChartSeries = computed(() =>
  visibleProbes.value.map((p) => ({
    key: `loss_${p.key}`,
    label: p.label,
    color: p.color,
    fill: false,
    isTimeout: p.lossTri.state === 'timeout',
    latestText: p.lossTri.state === 'ok' ? `${p.lossTri.value}%` : (p.lossTri.state === 'timeout' ? t.value.timeout : ''),
    values: historyRows.value.map((r) => {
      if (!Object.prototype.hasOwnProperty.call(r, p.lossField)) return undefined
      const tri = parseProbeTriState(r[p.lossField])
      if (tri.state === 'ok') return tri.value
      if (tri.state === 'timeout') return null
      return undefined
    })
  }))
)

function flushDetailLiveUpdates() {
  nowMs.value = Date.now()
  if (pendingPatch && server.value) {
    server.value = mergeServerPatch(server.value, pendingPatch)
    pendingPatch = null
  }
  if (pendingRealtimePoints.length > 0 && selectedHours.value <= 1) {
    const windowMs = selectedHours.value * 3600 * 1000
    const cutoff = Date.now() - windowMs
    const mergedRows = [...historyRows.value, ...pendingRealtimePoints]
      .filter((r) => normalizeTimestamp(r.timestamp, 0) >= cutoff)
      .slice(-480)
    historyRows.value = mergedRows
  }
  pendingRealtimePoints = []
}

function closeDetailSocket() {
  if (detailSocket) {
    detailSocket.close()
    detailSocket = null
  }
  wsConnected.value = false
}

function startDetailSocket() {
  if (!serverId.value || wsStoppedByUser) return
  if (typeof document !== 'undefined' && document.hidden) {
    wsPaused.value = true
    closeDetailSocket()
    return
  }

  closeDetailSocket()
  wsPaused.value = false

  const cfg = getCachedConfig()
  // 单页详情页必须使用 subscribe=<id>，绝不使用 subscribe=all
  detailSocket = openMonitorSocket({
    subscribe: serverId.value,
    apiIndex: apiIndex.value,
    timeoutMinutes: cfg?.frontend_ws_timeout_minutes || 0,
    onBatchUpdate: (msg) => {
      const updates = Array.isArray(msg?.updates) ? msg.updates : []
      for (const u of updates) {
        if (String(u.serverId) !== serverId.value) continue
        const samples = Array.isArray(u.samples) ? u.samples : []
        for (const s of samples) {
          const metrics = s?.data || s?.payload || s?.metrics
          if (!metrics || typeof metrics !== 'object') continue
          const ts = normalizeTimestamp(s.ts ?? s.timestamp ?? metrics.timestamp, Date.now())
          pendingPatch = mergeServerPatch(pendingPatch || {}, {
            ...metrics,
            timestamp: ts,
            last_updated: normalizeTimestamp(metrics.last_updated ?? u.reportTs, ts)
          })
          pendingRealtimePoints.push({
            ...(server.value || {}),
            ...metrics,
            timestamp: ts
          })
        }
      }
    },
    onStatusChange: ({ connected }) => {
      wsConnected.value = connected
    },
    onLifetimeTimeout: () => {
      closeDetailSocket()
      showWsTimeoutModal.value = true
    }
  })
}

async function fetchHistoryForHours(hours) {
  dbUpgradeWarning.value = false
  try {
    const rows = await fetchServerHistory(serverId.value, hours, apiIndex.value)
    historyRows.value = [...rows].sort(
      (a, b) => normalizeTimestamp(a.timestamp, 0) - normalizeTimestamp(b.timestamp, 0)
    )
    return true
  } catch (err) {
    if (err?.status === 401 && hours > 24) {
      showLoginPrompt.value = true
      return false
    }
    if (err?.status === 409 || err?.messageKey === 'databaseUpgradeRequired') {
      dbUpgradeWarning.value = true
      return false
    }
    throw err
  }
}

async function loadDetailAndHistory() {
  if (!serverId.value) return
  loading.value = true
  pageError.value = ''
  pendingPatch = null
  pendingRealtimePoints = []

  try {
    const [detailData] = await Promise.all([
      fetchSingleServer(serverId.value, apiIndex.value),
      fetchHistoryForHours(selectedHours.value)
    ])
    server.value = detailData

    // 回放详情响应附带的最近一批采样点
    if (Array.isArray(detailData?.latestReportUpdates)) {
      for (const u of detailData.latestReportUpdates) {
        for (const s of u?.samples || []) {
          const m = s?.data || s?.payload || s?.metrics
          if (m) {
            server.value = mergeServerPatch(server.value, m)
          }
        }
      }
    }

    startDetailSocket()
  } catch (err) {
    pageError.value = err?.message || 'Failed to load server detail'
  } finally {
    loading.value = false
  }
}

// 仅在用户主动点击切换时间范围时发一次 /api/history/all 请求
async function onSelectHours(hours) {
  if (selectedHours.value === hours) return
  const prevHours = selectedHours.value
  selectedHours.value = hours
  try {
    const ok = await fetchHistoryForHours(hours)
    if (!ok) {
      selectedHours.value = prevHours
    }
  } catch {
    selectedHours.value = prevHours
  }
}

async function handleVisibilityChange() {
  if (document.hidden) {
    hiddenWhileMounted = true
    wsPaused.value = true
    closeDetailSocket()
    return
  }

  // 页面重新可见：按规则三“先按当前页面类型补一次 REST 再重连 WS”
  if (hiddenWhileMounted && !wsStoppedByUser && !showWsTimeoutModal.value) {
    hiddenWhileMounted = false
    wsPaused.value = false
    try {
      const fresh = await fetchSingleServer(serverId.value, apiIndex.value)
      if (fresh) {
        server.value = mergeServerPatch(server.value || {}, fresh)
      }
      await fetchHistoryForHours(selectedHours.value)
    } catch {
      // 保留最后一次静态数据
    }
    if (!document.hidden) {
      startDetailSocket()
    }
  }
}

function confirmContinueWs() {
  showWsTimeoutModal.value = false
  wsStoppedByUser = false
  startDetailSocket()
}

function confirmStopWs() {
  showWsTimeoutModal.value = false
  wsStoppedByUser = true
  closeDetailSocket()
}

function goBack() {
  router.push('/')
}

function jumpToAdmin() {
  window.location.assign(adminHref.value)
}

function onFlagErr(ev) {
  const fallback = getFallbackFlagUrl(apiIndex.value)
  if (ev.target.src !== fallback) ev.target.src = fallback
}

function onOsErr(ev) {
  const fallback = getUnknownOSIconUrl(apiIndex.value)
  if (ev.target.src !== fallback) ev.target.src = fallback
}

watch(
  () => [route.params.id, route.query.apiIndex],
  () => {
    selectedHours.value = DEFAULT_HISTORY_HOURS
    wsStoppedByUser = false
    loadDetailAndHistory()
  }
)

onMounted(() => {
  loadDetailAndHistory()
  flushTimer = setInterval(flushDetailLiveUpdates, 1000)
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  if (flushTimer) clearInterval(flushTimer)
  closeDetailSocket()
})
</script>

<style scoped>
.detail-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.ios-detail-nav {
  position: sticky;
  top: 0;
  z-index: 80;
  border-left: none;
  border-right: none;
  border-top: none;
}

.detail-nav-inner {
  height: 52px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.ios-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  color: var(--ios-accent);
  font-family: inherit;
  font-size: 15.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}

.detail-nav-center {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.detail-nav-flag {
  width: 18px;
  height: 13px;
  border-radius: 2.5px;
  object-fit: cover;
}

.detail-nav-title {
  font-size: 16px;
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.detail-nav-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.detail-ws-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}

.detail-ws-pill.live {
  background: rgba(52, 199, 89, 0.14);
  color: var(--ios-green);
}

.detail-ws-pill.paused {
  background: rgba(255, 149, 0, 0.14);
  color: var(--ios-orange);
}

.ws-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.nav-sm-btn {
  width: 32px;
  height: 32px;
  font-size: 15px;
}

.detail-main {
  flex: 1;
  padding-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.detail-loading-box,
.detail-error-box {
  border-radius: var(--ios-radius-xl);
  padding: 48px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 12px;
}

.ios-spinner {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 3px solid var(--ios-fill);
  border-top-color: var(--ios-accent);
  animation: spin 0.75s linear infinite;
}

@keyframes spin {
  to { transform: rotate(360deg); }
}

.ios-primary-btn {
  padding: 10px 22px;
  border-radius: 12px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-weight: 600;
  cursor: pointer;
}

/* Hero Grid */
.detail-hero-grid {
  display: grid;
  grid-template-columns: 1.5fr repeat(4, minmax(140px, 1fr));
  gap: 12px;
}

.hero-identity-card {
  border-radius: var(--ios-radius-lg);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 12px;
}

.hi-top {
  display: flex;
  align-items: center;
  gap: 12px;
}

.hi-os-box {
  width: 46px;
  height: 46px;
  border-radius: 13px;
  background: var(--ios-card-inner);
  padding: 8px;
  flex-shrink: 0;
}

.hi-os-box img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.hi-name-line {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.hi-name-line h1 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.hi-online-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.hi-online-badge.on {
  background: rgba(52, 199, 89, 0.14);
  color: var(--ios-green);
}

.hi-online-badge.off {
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}

.hi-titles p {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--ios-label-secondary);
}

.hi-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.hi-chip {
  font-size: 11px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(0, 122, 255, 0.12);
  color: var(--ios-blue);
}

.hi-chip.v6 {
  background: rgba(175, 82, 222, 0.12);
  color: var(--ios-purple);
}

.hi-chip.muted {
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
}

.hi-chip.urgent {
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}

.hero-stat-tile {
  border-radius: var(--ios-radius-lg);
  padding: 15px 16px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
}

.hst-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ios-label-secondary);
}

.hst-value {
  font-size: 24px;
  font-weight: 800;
  letter-spacing: -0.025em;
}

.hst-speeds {
  display: flex;
  flex-direction: column;
  font-size: 13.5px;
  gap: 2px;
}

.hero-stat-tile small {
  font-size: 11px;
  color: var(--ios-label-tertiary);
}

.c-green { color: var(--ios-green); }
.c-blue { color: var(--ios-blue); }

/* Probes Card */
.section-heading {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.detail-probes-card {
  border-radius: var(--ios-radius-lg);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.probes-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 10px;
}

.probe-tile {
  background: var(--ios-card-inner);
  border-radius: 14px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pt-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ios-label-secondary);
}

.pt-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.pt-body {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px;
}

.pt-body strong {
  font-size: 16px;
  font-weight: 700;
}

.pt-loss {
  font-size: 11.5px;
  color: var(--ios-label-secondary);
}

.is-timeout {
  color: var(--ios-red);
}

/* History Section */
.detail-history-section {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.history-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.time-range-seg {
  overflow-x: auto;
  max-width: 100%;
}

.ios-db-banner {
  border-radius: 14px;
  padding: 10px 14px;
  font-size: 13px;
  color: var(--ios-orange);
}

.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

/* About Device Table */
.about-device-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ios-about-table {
  border-radius: var(--ios-radius-lg);
  overflow: hidden;
  padding: 0 18px;
}

.about-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 13px 0;
  font-size: 13.5px;
}

.about-row + .about-row {
  border-top: 0.5px solid var(--ios-separator);
}

.about-key {
  color: var(--ios-label);
  font-weight: 500;
  flex-shrink: 0;
}

.about-val {
  color: var(--ios-label-secondary);
  text-align: right;
  word-break: break-word;
}

@media (max-width: 1060px) {
  .detail-hero-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .hero-identity-card {
    grid-column: 1 / -1;
  }
}

@media (max-width: 760px) {
  .charts-grid {
    grid-template-columns: 1fr;
  }
  .detail-ws-pill span {
    display: none;
  }
}
</style>
