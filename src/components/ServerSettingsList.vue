<template>
  <div class="ios-settings-group ios-glass">
    <div
      v-for="srv in servers"
      :key="srv.id"
      class="ios-list-row"
      @click="$emit('select', srv)"
    >
      <!-- 左侧：OS Squircle + 国旗 + 名称 -->
      <div class="lr-main">
        <div class="lr-os-icon">
          <img
            :src="getOSIconUrl(srv.os, srv._apiIndex || 0)"
            :alt="getShortOSName(srv.os)"
            loading="lazy"
            @error="(e) => onOsErr(e, srv._apiIndex || 0)"
          />
        </div>
        <div class="lr-info">
          <div class="lr-title-line">
            <img
              class="lr-flag"
              :src="getFlagIconUrl(srv.region, srv._apiIndex || 0)"
              :alt="srv.region || 'XX'"
              loading="lazy"
              @error="(e) => onFlagErr(e, srv._apiIndex || 0)"
            />
            <span class="lr-name">{{ srv.name || srv.id }}</span>
            <span class="lr-dot" :class="isServerOnline(srv, nowMs) ? 'on' : 'off'"></span>
          </div>
          <div class="lr-sub-line">
            <span>{{ getShortOSName(srv.os) }}</span>
            <span v-if="srv.cpu_cores" class="tabular">· {{ srv.cpu_cores }}C</span>
            <span class="tabular">· ⏱ {{ formatUptime(srv.boot_time, lang, nowMs) }}</span>
          </div>
        </div>
      </div>

      <!-- 中部：固定列宽 CPU / RAM / Disk 指标条 -->
      <div class="lr-gauges tabular">
        <div class="lr-gauge-col">
          <span class="lr-g-label">CPU</span>
          <div class="lr-g-bar">
            <i :style="{ width: clampPercent(srv.cpu) + '%', background: 'var(--ios-pink)' }"></i>
          </div>
          <strong class="lr-g-val">{{ clampPercent(srv.cpu).toFixed(0) }}%</strong>
        </div>

        <div class="lr-gauge-col">
          <span class="lr-g-label">RAM</span>
          <div class="lr-g-bar">
            <i :style="{ width: calcRamPct(srv) + '%', background: 'var(--ios-green)' }"></i>
          </div>
          <strong class="lr-g-val">{{ calcRamPct(srv).toFixed(0) }}%</strong>
        </div>

        <div class="lr-gauge-col">
          <span class="lr-g-label">DSK</span>
          <div class="lr-g-bar">
            <i :style="{ width: calcDiskPct(srv) + '%', background: 'var(--ios-teal)' }"></i>
          </div>
          <strong class="lr-g-val">{{ calcDiskPct(srv).toFixed(0) }}%</strong>
        </div>
      </div>

      <!-- 右部：实时网速 + 价格/到期 + iOS 右箭头 -->
      <div class="lr-right tabular">
        <div class="lr-speeds">
          <span class="sp-in">↓ {{ formatSpeed(srv.net_in_speed) }}</span>
          <span class="sp-out">↑ {{ formatSpeed(srv.net_out_speed) }}</span>
        </div>

        <div v-if="sysConfig.show_price || sysConfig.show_expire" class="lr-badges">
          <span v-if="sysConfig.show_price && formatServerPrice(srv, lang)" class="lr-chip">
            {{ formatServerPrice(srv, lang) }}
          </span>
          <span
            v-if="sysConfig.show_expire && formatExpireInfo(srv, lang, nowMs)"
            class="lr-chip"
            :class="{ urgent: formatExpireInfo(srv, lang, nowMs)?.urgent }"
          >
            {{ formatExpireInfo(srv, lang, nowMs)?.text }}
          </span>
        </div>

        <button
          type="button"
          class="lr-peek-btn"
          :title="t.quickPeek"
          @click.stop="$emit('peek', srv)"
        >
          ⓘ
        </button>
        <span class="lr-chevron" aria-hidden="true">›</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from '../utils/i18n'
import {
  clampPercent,
  formatExpireInfo,
  formatServerPrice,
  formatSpeed,
  formatUptime,
  isServerOnline
} from '../utils/format'
import {
  getFallbackFlagUrl,
  getFlagIconUrl,
  getOSIconUrl,
  getShortOSName,
  getUnknownOSIconUrl
} from '../utils/osIcon'

defineProps({
  servers: { type: Array, default: () => [] },
  sysConfig: { type: Object, required: true },
  nowMs: { type: Number, required: true }
})

defineEmits(['select', 'peek'])

const { lang, t } = useI18n()

function calcRamPct(srv) {
  const total = Number(srv?.ram_total) || 0
  return total > 0 ? clampPercent(((Number(srv?.ram_used) || 0) / total) * 100) : 0
}

function calcDiskPct(srv) {
  const total = Number(srv?.disk_total) || 0
  return total > 0 ? clampPercent(((Number(srv?.disk_used) || 0) / total) * 100) : 0
}

function onOsErr(ev, idx) {
  const fallback = getUnknownOSIconUrl(idx)
  if (ev.target.src !== fallback) ev.target.src = fallback
}

function onFlagErr(ev, idx) {
  const fallback = getFallbackFlagUrl(idx)
  if (ev.target.src !== fallback) ev.target.src = fallback
}
</script>

<style scoped>
.ios-settings-group {
  border-radius: var(--ios-radius-lg);
  overflow: hidden;
}

.ios-list-row {
  display: grid;
  grid-template-columns: minmax(200px, 1.3fr) minmax(240px, 1.2fr) minmax(210px, 1fr);
  align-items: center;
  gap: 16px;
  padding: 13px 18px;
  cursor: pointer;
  position: relative;
  transition: background-color 0.16s ease;
}

.ios-list-row:hover {
  background: var(--ios-card-inner);
}

.ios-list-row + .ios-list-row::before {
  content: "";
  position: absolute;
  top: 0;
  left: 66px;
  right: 0;
  height: 0.5px;
  background: var(--ios-separator);
}

.lr-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.lr-os-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: var(--ios-card-inner);
  padding: 6px;
  flex-shrink: 0;
}

.lr-os-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.lr-info {
  min-width: 0;
}

.lr-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.lr-flag {
  width: 15px;
  height: 11px;
  border-radius: 2px;
  object-fit: cover;
  flex-shrink: 0;
}

.lr-name {
  font-size: 14.5px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lr-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}

.lr-dot.on { background: var(--ios-green); }
.lr-dot.off { background: var(--ios-red); }

.lr-sub-line {
  font-size: 11.5px;
  color: var(--ios-label-secondary);
  margin-top: 2px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.lr-gauges {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 12px;
}

.lr-gauge-col {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
}

.lr-g-label {
  color: var(--ios-label-tertiary);
  font-weight: 600;
  width: 26px;
}

.lr-g-bar {
  flex: 1;
  height: 5px;
  border-radius: 999px;
  background: var(--ios-fill);
  overflow: hidden;
}

.lr-g-bar i {
  display: block;
  height: 100%;
  border-radius: 999px;
  transition: width 0.45s var(--ios-spring);
}

.lr-g-val {
  width: 32px;
  text-align: right;
  font-weight: 600;
}

.lr-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.lr-speeds {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  font-size: 11.5px;
  font-weight: 600;
  min-width: 88px;
}

.sp-in { color: var(--ios-green); }
.sp-out { color: var(--ios-blue); }

.lr-badges {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
}

.lr-chip {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
  white-space: nowrap;
}

.lr-chip.urgent {
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
}

.lr-peek-btn {
  border: none;
  background: transparent;
  color: var(--ios-accent);
  font-size: 16px;
  cursor: pointer;
  padding: 2px 4px;
}

.lr-chevron {
  font-size: 19px;
  color: var(--ios-label-tertiary);
  font-weight: 500;
}

@media (max-width: 920px) {
  .ios-list-row {
    grid-template-columns: 1fr auto;
    gap: 10px;
  }
  .lr-gauges {
    grid-column: 1 / -1;
  }
  .lr-badges {
    display: none;
  }
}
</style>
