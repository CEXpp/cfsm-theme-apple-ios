<template>
  <article
    class="ios-widget-card ios-glass"
    :class="{ compact: mode === 'compact', 'is-offline': !online }"
    @click="$emit('select', server)"
  >
    <!-- 顶部栏：OS 圆角图标 + 名称/国旗 + 固定宽度在线状态胶囊 -->
    <div class="wc-header">
      <div class="wc-identity">
        <div class="wc-os-squircle">
          <img :src="osIcon" :alt="osName" loading="lazy" @error="onOsImgError" />
        </div>
        <div class="wc-title-group">
          <div class="wc-name-row">
            <img class="wc-flag" :src="flagIcon" :alt="regionCode" loading="lazy" @error="onFlagImgError" />
            <h3 class="wc-name" :title="server.name">{{ server.name || server.id }}</h3>
          </div>
          <div class="wc-sub-meta">
            <span>{{ osName }}</span>
            <span v-if="server.cpu_cores" class="tabular">· {{ server.cpu_cores }}C</span>
            <span v-if="ipv4Active" class="wc-ip-chip">v4</span>
            <span v-if="ipv6Active" class="wc-ip-chip v6">v6</span>
          </div>
        </div>
      </div>

      <div class="wc-header-actions">
        <button
          v-if="mode !== 'compact'"
          type="button"
          class="wc-peek-btn"
          :title="t.quickPeek"
          @click.stop="$emit('peek', server)"
        >
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="10" cy="10" r="3" />
            <path d="M2.2 10C3.8 6.3 6.7 4.5 10 4.5s6.2 1.8 7.8 5.5c-1.6 3.7-4.5 5.5-7.8 5.5S3.8 13.7 2.2 10Z" />
          </svg>
        </button>
        <span class="wc-status-pill" :class="online ? 'online' : 'offline'">
          <i class="wc-status-dot"></i>
          <span>{{ online ? t.online : t.offline }}</span>
        </span>
      </div>
    </div>

    <!-- 标签胶囊（紧凑模式隐藏） -->
    <div v-if="mode !== 'compact' && tags.length > 0" class="wc-tags">
      <span v-for="(tag, idx) in tags.slice(0, 4)" :key="idx" class="wc-tag-pill">{{ tag }}</span>
    </div>

    <!-- 核心指标：健身圆环模式 vs iOS 电池液态条模式 -->
    <div v-if="gaugeStyle === 'rings' && mode !== 'compact'" class="wc-rings-section">
      <!-- Apple Watch 风格三环同心圆 -->
      <div class="wc-activity-rings" aria-hidden="true">
        <svg viewBox="0 0 100 100" width="84" height="84">
          <!-- 背景轨 -->
          <circle cx="50" cy="50" r="41" class="ring-track ring-cpu-track" />
          <circle cx="50" cy="50" r="31" class="ring-track ring-ram-track" />
          <circle cx="50" cy="50" r="21" class="ring-track ring-disk-track" />
          <!-- 进度弧 -->
          <circle
            cx="50"
            cy="50"
            r="41"
            class="ring-fg ring-cpu"
            :stroke-dasharray="circumference(41)"
            :stroke-dashoffset="dashOffset(41, cpuPct)"
          />
          <circle
            cx="50"
            cy="50"
            r="31"
            class="ring-fg ring-ram"
            :stroke-dasharray="circumference(31)"
            :stroke-dashoffset="dashOffset(31, ramPct)"
          />
          <circle
            cx="50"
            cy="50"
            r="21"
            class="ring-fg ring-disk"
            :stroke-dasharray="circumference(21)"
            :stroke-dashoffset="dashOffset(21, diskPct)"
          />
        </svg>
      </div>

      <div class="wc-ring-legend tabular">
        <div class="wc-ring-item">
          <span class="wc-ring-label"><i class="dot-cpu"></i>{{ t.cpu }}</span>
          <strong class="wc-ring-pct">{{ cpuPct.toFixed(1) }}%</strong>
          <small class="wc-ring-sub">Load {{ load1m }}</small>
        </div>
        <div class="wc-ring-item">
          <span class="wc-ring-label"><i class="dot-ram"></i>{{ t.memory }}</span>
          <strong class="wc-ring-pct">{{ ramPct.toFixed(1) }}%</strong>
          <small class="wc-ring-sub">{{ ramText }}</small>
        </div>
        <div class="wc-ring-item">
          <span class="wc-ring-label"><i class="dot-disk"></i>{{ t.disk }}</span>
          <strong class="wc-ring-pct">{{ diskPct.toFixed(1) }}%</strong>
          <small class="wc-ring-sub">{{ diskText }}</small>
        </div>
      </div>
    </div>

    <!-- 液态进度条 / 紧凑磁贴模式 -->
    <div v-else class="wc-bars-section tabular">
      <div class="wc-bar-row">
        <div class="wc-bar-meta">
          <span>{{ t.cpu }}</span>
          <strong>{{ cpuPct.toFixed(1) }}%</strong>
        </div>
        <div class="wc-bar-track">
          <div class="wc-bar-fill fill-cpu" :style="{ width: cpuPct + '%' }"></div>
        </div>
      </div>

      <div class="wc-bar-row">
        <div class="wc-bar-meta">
          <span>{{ t.memory }}<em v-if="swapTotal > 0 && mode !== 'compact'" class="wc-swap-inline"> · Swap {{ swapPct.toFixed(0) }}%</em></span>
          <strong>{{ ramPct.toFixed(1) }}%</strong>
        </div>
        <div class="wc-bar-track">
          <div class="wc-bar-fill fill-ram" :style="{ width: ramPct + '%' }"></div>
        </div>
      </div>

      <div class="wc-bar-row">
        <div class="wc-bar-meta">
          <span>{{ t.disk }}</span>
          <strong>{{ diskPct.toFixed(1) }}%</strong>
        </div>
        <div class="wc-bar-track">
          <div class="wc-bar-fill fill-disk" :style="{ width: diskPct + '%' }"></div>
        </div>
      </div>
    </div>

    <!-- 实时网速与流量配额胶囊 -->
    <div class="wc-net-box tabular">
      <div class="wc-speed-pair">
        <span class="wc-speed-in">
          <i class="arrow-in">↓</i>
          <b>{{ speedInText }}</b>
        </span>
        <span class="wc-speed-out">
          <i class="arrow-out">↑</i>
          <b>{{ speedOutText }}</b>
        </span>
      </div>

      <div v-if="sysConfig.show_tf && mode !== 'compact'" class="wc-traffic-row">
        <div class="wc-traffic-meta">
          <span>{{ t.trafficMonthly }}</span>
          <span>{{ trafficInfo.text }}</span>
        </div>
        <div v-if="trafficInfo.hasQuota" class="wc-mini-quota-track">
          <div
            class="wc-mini-quota-fill"
            :style="{ width: trafficInfo.pct + '%', background: getUsageSemanticColor(trafficInfo.pct) }"
          ></div>
        </div>
      </div>
    </div>

    <!-- 可选 GPU 状态条 & 连接数进程数（仅非紧凑模式） -->
    <div v-if="mode !== 'compact' && showGpu && gpuList.length > 0" class="wc-extra-strip tabular">
      <span class="wc-strip-badge">GPU</span>
      <span class="wc-strip-name">{{ gpuList[0].name || 'GPU 0' }}</span>
      <strong class="wc-strip-val">
        {{ gpuList[0].info !== null && gpuList[0].info !== undefined ? `${Number(gpuList[0].info).toFixed(1)}%` : 'N/A' }}
      </strong>
    </div>

    <div v-if="mode !== 'compact' && showConn" class="wc-conn-strip tabular">
      <span>{{ t.connections }}: <b>{{ Number(server.tcp_conn) || 0 }} / {{ Number(server.udp_conn) || 0 }}</b></span>
      <span>{{ t.processes }}: <b>{{ Number(server.processes) || 0 }}</b></span>
    </div>

    <!-- 首页卡片三网延时/丢包小图（严格只使用 servers[].ping / servers[].loss 窗口数组） -->
    <div
      v-if="mode !== 'compact' && threeNetSparkRows.length > 0"
      class="wc-latency-panel tabular"
    >
      <div
        v-for="row in threeNetSparkRows"
        :key="row.key"
        class="wc-lat-row"
      >
        <div class="wc-lat-head">
          <span class="wc-lat-name">{{ row.label }}</span>
          <div class="wc-lat-stats">
            <span
              class="wc-lat-ping"
              :class="{ 'is-timeout': row.latestPing.state === 'timeout' }"
              :style="row.latestPing.state === 'ok' ? { color: getPingLatencyColor(row.latestPing.value) } : undefined"
            >
              {{ row.latestPing.state === 'ok' ? `${Math.round(row.latestPing.value)}ms` : t.timeout }}
            </span>
            <span v-if="row.lossSummary.state === 'ok'" class="wc-lat-loss">
              {{ row.lossSummary.value }}%
            </span>
            <span v-else-if="row.lossSummary.state === 'timeout'" class="wc-lat-loss is-timeout">
              --
            </span>
          </div>
        </div>

        <div class="wc-spark-bars">
          <span
            v-for="(pt, bIdx) in row.bars"
            :key="bIdx"
            class="wc-spark-bar"
            :style="sparkBarStyle(pt)"
            :title="sparkBarTooltip(row.label, pt)"
          ></span>
        </div>
      </div>
    </div>

    <!-- 紧凑模式下展示单行标量延迟胶囊 -->
    <div v-else-if="mode === 'compact' && scalarPingPills.length > 0" class="wc-compact-pings tabular">
      <span v-for="p in scalarPingPills.slice(0, 3)" :key="p.key" class="wc-cp-pill">
        <em>{{ p.label }}</em>
        <b :class="{ 'is-timeout': p.ping.state === 'timeout' }">
          {{ p.ping.state === 'ok' ? `${Math.round(p.ping.value)}ms` : t.timeout }}
        </b>
      </span>
    </div>

    <!-- 底部元信息栏：运行时间 + 价格 + 到期倒计时 -->
    <div class="wc-footer tabular">
      <span class="wc-uptime" :title="updatedAgoLabel">⏱ {{ uptimeLabel }}</span>

      <div class="wc-billing-pills">
        <span v-if="sysConfig.show_price && priceLabel" class="wc-meta-pill price-pill">
          {{ priceLabel }}
        </span>
        <span
          v-if="sysConfig.show_expire && expireInfo"
          class="wc-meta-pill expire-pill"
          :class="{ urgent: expireInfo.urgent }"
          :title="expireInfo.dateStr"
        >
          {{ expireInfo.text }}
        </span>
      </div>
    </div>
  </article>
</template>

<script setup>
import { useI18n } from '../utils/i18n'
import { getFallbackFlagUrl, getUnknownOSIconUrl } from '../utils/osIcon'
import {
  useServerCardData,
  getPingLatencyColor,
  getUsageSemanticColor
} from '../composables/useServerCardData'

const props = defineProps({
  server: { type: Object, required: true },
  sysConfig: { type: Object, required: true },
  nowMs: { type: Number, required: true },
  mode: { type: String, default: 'widget' }, // 'widget' | 'compact'
  gaugeStyle: { type: String, default: 'rings' }, // 'rings' | 'bars'
  showGpu: { type: Boolean, default: true },
  showConn: { type: Boolean, default: true },
  threeNetRows: { type: Number, default: 4 }
})

defineEmits(['select', 'peek'])

const { t } = useI18n()

const {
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
} = useServerCardData(
  () => props.server,
  () => props.sysConfig,
  () => props.nowMs,
  () => props.threeNetRows
)

function circumference(r) {
  return (2 * Math.PI * r).toFixed(2)
}

function dashOffset(r, pct) {
  const c = 2 * Math.PI * r
  const clamped = Math.max(2, Math.min(100, Number(pct) || 0))
  return (c * (1 - clamped / 100)).toFixed(2)
}

function sparkBarStyle(pt) {
  if (pt.pingState === 'disabled') {
    return {
      height: '32%',
      background: 'var(--ios-fill)',
      opacity: 0.35
    }
  }
  if (pt.pingState === 'timeout') {
    return {
      height: '42%',
      background: 'var(--ios-red)',
      opacity: 0.85
    }
  }
  const ms = Number(pt.pingVal) || 0
  const heightPct = Math.max(36, Math.min(100, Math.round(36 + (Math.min(ms, 260) / 260) * 64)))
  const hasHighLoss = pt.lossState === 'ok' && pt.lossVal >= 10
  return {
    height: `${heightPct}%`,
    background: hasHighLoss ? 'var(--ios-orange)' : getPingLatencyColor(ms),
    opacity: 0.92
  }
}

function sparkBarTooltip(label, pt) {
  const d = pt.ts ? new Date(pt.ts) : null
  const hm = d ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''
  const pStr = pt.pingState === 'ok' ? `${Math.round(pt.pingVal)}ms` : (pt.pingState === 'timeout' ? t.value.timeout : '—')
  const lStr = pt.lossState === 'ok' ? `${pt.lossVal}%` : ''
  return [hm, label, pStr, lStr].filter(Boolean).join(' · ')
}

function onOsImgError(ev) {
  const fallback = getUnknownOSIconUrl(apiIndex.value)
  if (ev.target.src !== fallback) {
    ev.target.src = fallback
  }
}

function onFlagImgError(ev) {
  const fallback = getFallbackFlagUrl(apiIndex.value)
  if (ev.target.src !== fallback) {
    ev.target.src = fallback
  }
}
</script>

<style scoped>
.ios-widget-card {
  border-radius: var(--ios-radius-xl);
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  cursor: pointer;
  transition: transform 0.24s var(--ios-spring), box-shadow 0.24s ease;
}

.ios-widget-card:hover {
  transform: translateY(-2px);
  box-shadow: inset 0 0.5px 0 var(--ios-card-highlight), var(--ios-shadow-card-hover);
}

.ios-widget-card:active {
  transform: scale(0.988);
}

.ios-widget-card.compact {
  border-radius: 22px;
  padding: 14px;
  gap: 10px;
}

.wc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.wc-identity {
  display: flex;
  align-items: center;
  gap: 11px;
  min-width: 0;
  flex: 1;
}

.wc-os-squircle {
  width: 40px;
  height: 40px;
  border-radius: 11px;
  background: var(--ios-card-inner);
  border: 0.5px solid var(--ios-card-border);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 7px;
}

.compact .wc-os-squircle {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  padding: 6px;
}

.wc-os-squircle img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.wc-title-group {
  min-width: 0;
  flex: 1;
}

.wc-name-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.wc-flag {
  width: 16px;
  height: 12px;
  border-radius: 2.5px;
  object-fit: cover;
  flex-shrink: 0;
  box-shadow: 0 0 0 0.5px rgba(0, 0, 0, 0.12);
}

.wc-name {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.015em;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.compact .wc-name {
  font-size: 14px;
}

.wc-sub-meta {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--ios-label-secondary);
  white-space: nowrap;
  overflow: hidden;
}

.wc-ip-chip {
  font-size: 10px;
  font-weight: 700;
  padding: 0.5px 4.5px;
  border-radius: 5px;
  background: rgba(0, 122, 255, 0.12);
  color: var(--ios-blue);
}

.wc-ip-chip.v6 {
  background: rgba(175, 82, 222, 0.12);
  color: var(--ios-purple);
}

.wc-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.wc-peek-btn {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: none;
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}

.wc-peek-btn:hover {
  background: var(--ios-fill);
  color: var(--ios-accent);
}

/* 固定最小宽度，确保在线/离线切换绝对不引起卡片宽度或布局跳动 */
.wc-status-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 60px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 600;
}

.wc-status-pill.online {
  background: rgba(52, 199, 89, 0.14);
  color: var(--ios-green);
}

.wc-status-pill.offline {
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}

.wc-status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.wc-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.wc-tag-pill {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
}

/* Apple Watch Activity Rings */
.wc-rings-section {
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--ios-card-inner);
  border-radius: 18px;
  padding: 12px;
}

.wc-activity-rings {
  flex-shrink: 0;
  display: flex;
}

.wc-activity-rings svg {
  transform: rotate(-90deg);
}

.ring-track {
  fill: none;
  stroke-width: 7.5;
  opacity: 0.16;
}

.ring-cpu-track { stroke: var(--ios-pink); }
.ring-ram-track { stroke: var(--ios-green); }
.ring-disk-track { stroke: var(--ios-teal); }

.ring-fg {
  fill: none;
  stroke-width: 7.5;
  stroke-linecap: round;
  transition: stroke-dashoffset 0.55s var(--ios-spring);
}

.ring-cpu { stroke: var(--ios-pink); }
.ring-ram { stroke: var(--ios-green); }
.ring-disk { stroke: var(--ios-teal); }

.wc-ring-legend {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}

.wc-ring-item {
  display: grid;
  grid-template-columns: 62px 48px 1fr;
  align-items: baseline;
  gap: 6px;
  font-size: 12px;
}

.wc-ring-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--ios-label-secondary);
  font-weight: 500;
  white-space: nowrap;
}

.wc-ring-label i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot-cpu { background: var(--ios-pink); }
.dot-ram { background: var(--ios-green); }
.dot-disk { background: var(--ios-teal); }

.wc-ring-pct {
  font-weight: 700;
  text-align: right;
}

.wc-ring-sub {
  font-size: 11px;
  color: var(--ios-label-tertiary);
  text-align: right;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* Liquid Progress Bars */
.wc-bars-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: var(--ios-card-inner);
  border-radius: 16px;
  padding: 11px 12px;
}

.wc-bar-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wc-bar-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11.5px;
  color: var(--ios-label-secondary);
}

.wc-bar-meta strong {
  color: var(--ios-label);
  font-weight: 600;
}

.wc-swap-inline {
  font-style: normal;
  opacity: 0.72;
}

.wc-bar-track {
  height: 6px;
  border-radius: 999px;
  background: var(--ios-fill);
  overflow: hidden;
}

.wc-bar-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.5s var(--ios-spring);
}

.fill-cpu { background: linear-gradient(90deg, var(--ios-blue), var(--ios-pink)); }
.fill-ram { background: linear-gradient(90deg, var(--ios-teal), var(--ios-green)); }
.fill-disk { background: linear-gradient(90deg, var(--ios-indigo), var(--ios-orange)); }

/* 网速与月流量 */
.wc-net-box {
  background: var(--ios-card-inner);
  border-radius: 16px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.wc-speed-pair {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  font-size: 12.5px;
}

.wc-speed-in,
.wc-speed-out {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.wc-speed-out {
  justify-content: flex-end;
}

.arrow-in {
  font-style: normal;
  font-weight: 700;
  color: var(--ios-green);
}

.arrow-out {
  font-style: normal;
  font-weight: 700;
  color: var(--ios-blue);
}

.wc-traffic-row {
  border-top: 0.5px solid var(--ios-separator);
  padding-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wc-traffic-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--ios-label-secondary);
}

.wc-mini-quota-track {
  height: 4px;
  border-radius: 999px;
  background: var(--ios-fill);
  overflow: hidden;
}

.wc-mini-quota-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.4s ease;
}

/* GPU & Conn 附加条 */
.wc-extra-strip,
.wc-conn-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ios-label-secondary);
  padding: 0 2px;
}

.wc-strip-badge {
  font-size: 10px;
  font-weight: 700;
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(175, 82, 222, 0.14);
  color: var(--ios-purple);
}

.wc-strip-name {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-strip-val,
.wc-conn-strip b {
  color: var(--ios-label);
}

/* 三网延时小图 */
.wc-latency-panel {
  background: var(--ios-card-inner);
  border-radius: 16px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.wc-lat-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.wc-lat-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11.5px;
}

.wc-lat-name {
  font-weight: 600;
  color: var(--ios-label-secondary);
}

.wc-lat-stats {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.wc-lat-ping {
  font-weight: 700;
  min-width: 42px;
  text-align: right;
}

.wc-lat-loss {
  font-size: 10.5px;
  color: var(--ios-label-tertiary);
  min-width: 32px;
  text-align: right;
}

.is-timeout {
  color: var(--ios-red) !important;
}

.wc-spark-bars {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 1fr;
  align-items: end;
  gap: 2.5px;
  height: 15px;
}

.wc-spark-bar {
  display: block;
  width: 100%;
  border-radius: 2px;
  min-height: 4px;
}

.wc-compact-pings {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.wc-cp-pill {
  flex: 1;
  min-width: 0;
  background: var(--ios-card-inner);
  border-radius: 8px;
  padding: 4px 6px;
  font-size: 11px;
  display: flex;
  justify-content: space-between;
  gap: 4px;
}

.wc-cp-pill em {
  font-style: normal;
  color: var(--ios-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 页脚条 */
.wc-footer {
  margin-top: auto;
  padding-top: 4px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 11.5px;
  color: var(--ios-label-secondary);
}

.wc-billing-pills {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.wc-meta-pill {
  padding: 2px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
}

.expire-pill.urgent {
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}
</style>
