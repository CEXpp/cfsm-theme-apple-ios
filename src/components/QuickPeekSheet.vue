<template>
  <Transition name="ios-fade">
    <div v-if="server" class="peek-backdrop" @click.self="$emit('close')">
      <Transition name="ios-sheet" appear>
        <section class="peek-sheet ios-glass-elevated" role="dialog" aria-modal="true">
          <div class="peek-grabber" aria-hidden="true"></div>

          <header class="peek-header">
            <div class="peek-title-wrap">
              <img
                class="peek-flag"
                :src="getFlagIconUrl(server.region, server._apiIndex || 0)"
                :alt="server.region || 'XX'"
              />
              <div>
                <h3 class="peek-name">{{ server.name || server.id }}</h3>
                <p class="peek-os">{{ server.os || 'Linux' }} · {{ server.cpu_info || server.arch || 'Server' }}</p>
              </div>
            </div>
            <button type="button" class="peek-close" @click="$emit('close')">✕</button>
          </header>

          <!-- 实时四宫格（直接复用首页已有 subscribe=all 连接的数据，不新开 WS 或 REST） -->
          <div class="peek-metrics-grid tabular">
            <div class="peek-metric-card">
              <span class="pm-label">{{ t.cpu }}</span>
              <strong class="pm-big">{{ clampPercent(server.cpu).toFixed(1) }}%</strong>
              <small>{{ server.cpu_cores || '-' }} Cores · Load {{ server.load_avg || '0.00' }}</small>
            </div>

            <div class="peek-metric-card">
              <span class="pm-label">{{ t.memory }}</span>
              <strong class="pm-big">{{ ramPct }}%</strong>
              <small>{{ formatMegabytes(server.ram_used) }} / {{ formatMegabytes(server.ram_total) }}</small>
            </div>

            <div class="peek-metric-card">
              <span class="pm-label">{{ t.disk }}</span>
              <strong class="pm-big">{{ diskPct }}%</strong>
              <small>{{ formatMegabytes(server.disk_used) }} / {{ formatMegabytes(server.disk_total) }}</small>
            </div>

            <div class="peek-metric-card">
              <span class="pm-label">{{ t.network }}</span>
              <strong class="pm-speeds">
                <span class="c-green">↓ {{ formatSpeed(server.net_in_speed) }}</span>
                <span class="c-blue">↑ {{ formatSpeed(server.net_out_speed) }}</span>
              </strong>
              <small>TCP {{ server.tcp_conn || 0 }} · UDP {{ server.udp_conn || 0 }}</small>
            </div>
          </div>

          <!-- 三态延迟标量一览（false 隐藏，null 显示超时，0 正常展示） -->
          <div v-if="probeItems.length > 0" class="peek-probes tabular">
            <div v-for="item in probeItems" :key="item.key" class="peek-probe-pill">
              <span class="pp-name">{{ item.label }}</span>
              <strong :class="{ 'is-timeout': item.ping.state === 'timeout' }">
                {{ item.ping.state === 'ok' ? `${Math.round(item.ping.value)} ms` : t.timeout }}
              </strong>
              <small v-if="item.loss.state === 'ok'">{{ item.loss.value }}%</small>
              <small v-else-if="item.loss.state === 'timeout'" class="is-timeout">{{ t.timeout }}</small>
            </div>
          </div>

          <button type="button" class="peek-full-btn" @click="$emit('open-detail', server)">
            <span>{{ t.openFullDetail }}</span>
            <span>›</span>
          </button>
        </section>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
import { computed } from 'vue'
import { PROBE_DEFS } from '../utils/constants'
import { appConfigState } from '../utils/api'
import { useI18n } from '../utils/i18n'
import { clampPercent, formatMegabytes, formatSpeed, parseProbeTriState } from '../utils/format'
import { getFlagIconUrl } from '../utils/osIcon'
import { getProbeDisplayName } from '../composables/useServerCardData'

const props = defineProps({
  server: { type: Object, default: null }
})

defineEmits(['close', 'open-detail'])

const { t } = useI18n()

const ramPct = computed(() => {
  const total = Number(props.server?.ram_total) || 0
  return total > 0 ? clampPercent(((Number(props.server?.ram_used) || 0) / total) * 100).toFixed(1) : '0.0'
})

const diskPct = computed(() => {
  const total = Number(props.server?.disk_total) || 0
  return total > 0 ? clampPercent(((Number(props.server?.disk_used) || 0) / total) * 100).toFixed(1) : '0.0'
})

const probeItems = computed(() => {
  const s = props.server
  if (!s) return []
  const cfg = appConfigState.value
  const list = []
  for (const def of PROBE_DEFS) {
    const pTri = parseProbeTriState(s[def.pingField])
    const lTri = parseProbeTriState(s[def.lossField])
    if (pTri.state === 'disabled' && lTri.state === 'disabled') continue
    if (s[def.pingField] === false || s[def.lossField] === false) continue
    list.push({
      key: def.key,
      label: getProbeDisplayName(def, cfg),
      ping: pTri,
      loss: lTri
    })
  }
  return list
})
</script>

<style scoped>
.peek-backdrop {
  position: fixed;
  inset: 0;
  z-index: 210;
  background: rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
}

.peek-sheet {
  width: min(540px, 100%);
  border-radius: 30px;
  padding: 14px 20px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.peek-grabber {
  width: 38px;
  height: 5px;
  border-radius: 999px;
  background: var(--ios-fill);
  margin: 0 auto;
}

.peek-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.peek-title-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.peek-flag {
  width: 24px;
  height: 18px;
  border-radius: 4px;
  object-fit: cover;
}

.peek-name {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
}

.peek-os {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--ios-label-secondary);
}

.peek-close {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: none;
  background: var(--ios-fill);
  color: var(--ios-label);
  cursor: pointer;
}

.peek-metrics-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.peek-metric-card {
  background: var(--ios-card-inner);
  border-radius: 18px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.pm-label {
  font-size: 11.5px;
  color: var(--ios-label-secondary);
  font-weight: 600;
}

.pm-big {
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.pm-speeds {
  display: flex;
  flex-direction: column;
  font-size: 13px;
  gap: 2px;
}

.peek-metric-card small {
  font-size: 11px;
  color: var(--ios-label-tertiary);
}

.c-green { color: var(--ios-green); }
.c-blue { color: var(--ios-blue); }

.peek-probes {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(115px, 1fr));
  gap: 8px;
}

.peek-probe-pill {
  background: var(--ios-card-inner);
  border-radius: 12px;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
}

.pp-name {
  font-size: 11px;
  color: var(--ios-label-secondary);
}

.is-timeout {
  color: var(--ios-red);
}

.peek-full-btn {
  width: 100%;
  padding: 13px 16px;
  border-radius: 16px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
}

@media (max-width: 520px) {
  .peek-metrics-grid {
    grid-template-columns: 1fr;
  }
}
</style>
