<template>
  <header class="ios-status-header">
    <div class="ios-status-bar ios-container">
      <!-- 左侧 iPhone 状态栏时间 -->
      <div class="status-side status-left tabular">
        <span class="status-clock">{{ clockText }}</span>
      </div>

      <!-- 中央 iPhone 灵动岛 (Dynamic Island) -->
      <div
        class="dynamic-island-wrap"
        ref="islandWrapRef"
      >
        <div
          class="dynamic-island"
          :class="{ expanded: isExpanded, connected: wsConnected, paused: wsPaused }"
          role="button"
          tabindex="0"
          @click="toggleExpand"
          @keydown.enter.prevent="toggleExpand"
          @keydown.space.prevent="toggleExpand"
        >
          <!-- 收起态胶囊 -->
          <div class="di-compact">
            <div class="di-left-cluster">
              <span class="di-pulse-dot" :class="statusClass"></span>
              <span class="di-waveform" aria-hidden="true">
                <i></i><i></i><i></i><i></i>
              </span>
              <span class="di-node-ratio tabular">{{ stats.online }}/{{ stats.total }}</span>
            </div>

            <div class="di-camera-lens" aria-hidden="true"></div>

            <div class="di-right-cluster tabular">
              <span class="di-arrow-down">↓</span>
              <span class="di-speed-val">{{ formatSpeed(stats.globalSpeedIn) }}</span>
            </div>
          </div>

          <!-- 展开态实时活动面板 (iOS Live Activity) -->
          <div v-if="isExpanded" class="di-expanded-body" @click.stop>
            <div class="di-exp-top">
              <div class="di-exp-brand">
                <span class="di-live-badge" :class="statusClass">
                  {{ statusLabel }}
                </span>
                <span class="di-exp-title">{{ siteTitle }}</span>
              </div>
              <button class="di-collapse-btn" type="button" @click="isExpanded = false" aria-label="Close">
                ✕
              </button>
            </div>

            <div class="di-exp-grid">
              <div class="di-metric-tile">
                <span class="di-metric-label">{{ t.online }} / {{ t.totalNodes }}</span>
                <span class="di-metric-value tabular">
                  <b class="text-green">{{ stats.online }}</b>
                  <small class="di-slash">/</small>
                  <span>{{ stats.total }}</span>
                  <small v-if="stats.offline > 0" class="di-offline-chip">{{ stats.offline }} {{ t.offline }}</small>
                </span>
              </div>

              <div class="di-metric-tile">
                <span class="di-metric-label">{{ t.network }}</span>
                <span class="di-metric-value di-dual-speed tabular">
                  <span class="text-green">↓ {{ formatSpeed(stats.globalSpeedIn) }}</span>
                  <span class="text-blue">↑ {{ formatSpeed(stats.globalSpeedOut) }}</span>
                </span>
              </div>

              <div class="di-metric-tile">
                <span class="di-metric-label">{{ t.trafficTotal }}</span>
                <span class="di-metric-value di-dual-traffic tabular">
                  <span>RX {{ formatBytes(stats.globalNetRx) }}</span>
                  <span>TX {{ formatBytes(stats.globalNetTx) }}</span>
                </span>
              </div>

              <div v-if="showFinance && portfolio.pricedCount > 0" class="di-metric-tile">
                <span class="di-metric-label">{{ t.estMonthlyCost }} · {{ t.estRemainingVal }}</span>
                <span class="di-metric-value di-dual-traffic tabular">
                  <span>¥{{ portfolio.monthlyCNY.toFixed(1) }}</span>
                  <span class="text-teal">¥{{ portfolio.remainingCNY.toFixed(0) }}</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧 iPhone 信号 / 5G / 电池图标 -->
      <div class="status-side status-right" aria-hidden="true">
        <svg class="ios-signal-svg" viewBox="0 0 18 12" width="16" height="11">
          <rect x="0" y="8" width="3" height="4" rx="1" fill="currentColor" />
          <rect x="4.5" y="5.5" width="3" height="6.5" rx="1" fill="currentColor" />
          <rect x="9" y="3" width="3" height="9" rx="1" fill="currentColor" />
          <rect x="13.5" y="0" width="3" height="12" rx="1" :opacity="wsConnected ? 1 : 0.32" fill="currentColor" />
        </svg>
        <svg class="ios-wifi-svg" viewBox="0 0 16 12" width="15" height="11">
          <path d="M8 9.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8Zm-3.3-2a4.8 4.8 0 0 1 6.6 0l1.2-1.2a6.5 6.5 0 0 0-9 0l1.2 1.2Zm-2.6-2.6a8.5 8.5 0 0 1 11.8 0l1.2-1.2a10.2 10.2 0 0 0-14.2 0l1.2 1.2Z" fill="currentColor"/>
        </svg>
        <div class="ios-battery">
          <div class="ios-battery-body">
            <div class="ios-battery-fill" :style="{ width: onlineRatioPct + '%' }"></div>
          </div>
          <div class="ios-battery-cap"></div>
        </div>
      </div>
    </div>
  </header>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../utils/i18n'
import { formatBytes, formatSpeed, estimatePortfolioCNY } from '../utils/format'

const props = defineProps({
  siteTitle: { type: String, default: 'Server Monitor' },
  stats: {
    type: Object,
    default: () => ({ total: 0, online: 0, offline: 0, globalSpeedIn: 0, globalSpeedOut: 0, globalNetRx: 0, globalNetTx: 0 })
  },
  servers: { type: Array, default: () => [] },
  wsConnected: { type: Boolean, default: false },
  wsPaused: { type: Boolean, default: false },
  showFinance: { type: Boolean, default: true },
  nowMs: { type: Number, default: () => Date.now() }
})

const { t } = useI18n()
const isExpanded = ref(false)
const islandWrapRef = ref(null)

const clockText = computed(() => {
  const d = new Date(props.nowMs)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
})

const statusClass = computed(() => {
  if (props.wsConnected) return 'is-live'
  if (props.wsPaused) return 'is-paused'
  return 'is-offline'
})

const statusLabel = computed(() => {
  if (props.wsConnected) return t.value.liveConnected
  if (props.wsPaused) return t.value.livePaused
  return t.value.liveDisconnected
})

const onlineRatioPct = computed(() => {
  const total = Number(props.stats?.total) || 0
  if (total <= 0) return 100
  return Math.max(12, Math.min(100, Math.round(((Number(props.stats?.online) || 0) / total) * 100)))
})

const portfolio = computed(() => estimatePortfolioCNY(props.servers, props.nowMs))

function toggleExpand() {
  isExpanded.value = !isExpanded.value
}

function handleOutsideClick(ev) {
  if (!isExpanded.value) return
  if (islandWrapRef.value && !islandWrapRef.value.contains(ev.target)) {
    isExpanded.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleOutsideClick)
})

onUnmounted(() => {
  document.removeEventListener('click', handleOutsideClick)
})
</script>

<style scoped>
.ios-status-header {
  position: sticky;
  top: 0;
  z-index: 90;
  padding-top: max(8px, env(safe-area-inset-top));
  padding-bottom: 6px;
  pointer-events: none;
}

.ios-status-bar {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  min-height: 40px;
}

.status-side {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  font-size: 13px;
  font-weight: 600;
  color: var(--ios-label);
  min-width: 84px;
}

.status-right {
  justify-content: flex-end;
}

.status-clock {
  letter-spacing: -0.01em;
}

.ios-battery {
  display: inline-flex;
  align-items: center;
  gap: 1.5px;
}

.ios-battery-body {
  width: 23px;
  height: 11.5px;
  border-radius: 3.5px;
  border: 1px solid currentColor;
  padding: 1.5px;
  opacity: 0.88;
}

.ios-battery-fill {
  height: 100%;
  border-radius: 1.5px;
  background: var(--ios-green);
  transition: width 0.3s ease;
}

.ios-battery-cap {
  width: 1.5px;
  height: 4px;
  border-radius: 0 1px 1px 0;
  background: currentColor;
  opacity: 0.6;
}

.dynamic-island-wrap {
  pointer-events: auto;
  display: flex;
  justify-content: center;
  flex: 1;
}

.dynamic-island {
  background: #000000;
  color: #F5F5F7;
  border-radius: 22px;
  padding: 6px 14px;
  min-width: 248px;
  max-width: 92vw;
  box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28), inset 0 0.5px 0 rgba(255, 255, 255, 0.16);
  cursor: pointer;
  user-select: none;
  transition: all 0.42s var(--ios-spring);
  overflow: hidden;
}

.dynamic-island:hover {
  transform: scale(1.015);
}

.dynamic-island.expanded {
  width: min(560px, 94vw);
  border-radius: 30px;
  padding: 12px 18px 16px;
  cursor: default;
  transform: none;
  box-shadow: 0 24px 56px rgba(0, 0, 0, 0.45), inset 0 0.5px 0 rgba(255, 255, 255, 0.2);
}

.di-compact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 24px;
}

.di-left-cluster,
.di-right-cluster {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
}

.di-right-cluster {
  min-width: 88px;
  justify-content: flex-end;
}

.di-speed-val {
  min-width: 68px;
  text-align: right;
}

.di-camera-lens {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 35%, #1d2b44 0%, #090d16 60%, #050507 100%);
  border: 1px solid rgba(255, 255, 255, 0.08);
  flex-shrink: 0;
}

.di-pulse-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #FF453A;
  flex-shrink: 0;
}

.di-pulse-dot.is-live {
  background: #30D158;
  box-shadow: 0 0 8px rgba(48, 209, 88, 0.85);
}

.di-pulse-dot.is-paused {
  background: #FF9F0A;
}

.di-waveform {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 12px;
}

.di-waveform i {
  display: block;
  width: 2px;
  border-radius: 2px;
  background: #30D158;
  height: 4px;
  transition: height 0.25s ease;
}

.dynamic-island.connected .di-waveform i:nth-child(1) { animation: iosWave 1.1s ease-in-out infinite 0s; }
.dynamic-island.connected .di-waveform i:nth-child(2) { animation: iosWave 1.1s ease-in-out infinite 0.18s; }
.dynamic-island.connected .di-waveform i:nth-child(3) { animation: iosWave 1.1s ease-in-out infinite 0.36s; }
.dynamic-island.connected .di-waveform i:nth-child(4) { animation: iosWave 1.1s ease-in-out infinite 0.54s; }

.dynamic-island:not(.connected) .di-waveform i {
  background: rgba(255, 255, 255, 0.35);
}

@keyframes iosWave {
  0%, 100% { height: 4px; }
  50% { height: 11px; }
}

.di-node-ratio {
  color: rgba(255, 255, 255, 0.92);
}

.di-arrow-down {
  color: #30D158;
  font-weight: 700;
}

.di-expanded-body {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 0.5px solid rgba(255, 255, 255, 0.14);
}

.di-exp-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.di-exp-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.di-live-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 69, 58, 0.22);
  color: #FF453A;
}

.di-live-badge.is-live {
  background: rgba(48, 209, 88, 0.22);
  color: #30D158;
}

.di-live-badge.is-paused {
  background: rgba(255, 159, 10, 0.22);
  color: #FF9F0A;
}

.di-exp-title {
  font-size: 13px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.9);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.di-collapse-btn {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: none;
  background: rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.8);
  font-size: 11px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.di-exp-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.di-metric-tile {
  background: rgba(255, 255, 255, 0.08);
  border-radius: 16px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.di-metric-label {
  font-size: 11px;
  color: rgba(235, 235, 245, 0.56);
}

.di-metric-value {
  font-size: 13px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.di-slash {
  opacity: 0.45;
  margin: 0 2px;
}

.di-offline-chip {
  font-size: 11px;
  color: #FF453A;
  background: rgba(255, 69, 58, 0.16);
  padding: 1px 6px;
  border-radius: 999px;
}

.text-green { color: #30D158; }
.text-blue { color: #0A84FF; }
.text-teal { color: #64D2FF; }

@media (max-width: 560px) {
  .status-side {
    min-width: 52px;
  }
  .ios-wifi-svg {
    display: none;
  }
  .dynamic-island {
    min-width: 206px;
    padding: 6px 11px;
  }
  .di-exp-grid {
    grid-template-columns: 1fr;
  }
}
</style>
