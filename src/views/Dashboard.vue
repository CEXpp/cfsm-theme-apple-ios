<template>
  <div class="dashboard-page">
    <!-- 顶部 iPhone 状态栏 + 灵动岛实时总览 -->
    <DynamicIsland
      :site-title="displaySiteTitle"
      :stats="stats"
      :servers="servers"
      :ws-connected="wsConnected"
      :ws-paused="wsPausedByVisibility"
      :show-finance="sysConfig.show_price && themeOptions.showFinancePill"
      :now-ms="nowTick"
    />

    <main class="ios-container dashboard-main">
      <!-- iOS 大标题导航栏 + 工具按钮 -->
      <section class="ios-large-navbar">
        <div class="nav-title-area">
          <h1 class="ios-large-title">{{ displaySiteTitle }}</h1>
          <p class="ios-subtitle tabular">
            <span class="sub-dot" :class="{ live: wsConnected }"></span>
            <span>{{ wsConnected ? t.liveConnected : (wsPausedByVisibility ? t.livePaused : t.liveDisconnected) }}</span>
            <span>·</span>
            <span>{{ stats.online }} {{ t.online }} / {{ stats.total }} {{ t.totalNodes }}</span>
          </p>
        </div>

        <div class="nav-toolbar">
          <!-- 视图切换器（小组件 / 磁贴 / 列表） -->
          <div class="ios-segmented view-seg">
            <button
              type="button"
              class="ios-seg-btn"
              :class="{ active: themeOptions.layout === 'widget' }"
              @click="updateThemeOption('layout', 'widget')"
            >
              {{ t.viewWidget }}
            </button>
            <button
              type="button"
              class="ios-seg-btn"
              :class="{ active: themeOptions.layout === 'compact' }"
              @click="updateThemeOption('layout', 'compact')"
            >
              {{ t.viewCompact }}
            </button>
            <button
              type="button"
              class="ios-seg-btn"
              :class="{ active: themeOptions.layout === 'list' }"
              @click="updateThemeOption('layout', 'list')"
            >
              {{ t.viewList }}
            </button>
          </div>

          <!-- Spotlight 搜索开关 -->
          <button
            type="button"
            class="ios-icon-btn"
            :title="t.searchPlaceholder"
            @click="toggleSearch"
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9">
              <circle cx="9" cy="9" r="5.5" />
              <path d="M13.2 13.2L17 17" stroke-linecap="round" />
            </svg>
          </button>

          <!-- iOS 控制中心按钮 -->
          <button
            type="button"
            class="ios-icon-btn"
            :title="t.controlCenter"
            @click="controlCenterOpen = true"
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8">
              <rect x="2.5" y="4" width="15" height="4.5" rx="2.25" />
              <circle cx="13" cy="6.25" r="1.4" fill="currentColor" />
              <rect x="2.5" y="11.5" width="15" height="4.5" rx="2.25" />
              <circle cx="7" cy="13.75" r="1.4" fill="currentColor" />
            </svg>
          </button>

          <!-- 管理入口固定跳 /admin#/admin -->
          <a
            :href="adminEntryHref"
            class="ios-icon-btn"
            :title="t.adminPanel"
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8">
              <circle cx="10" cy="7" r="3.2" />
              <path d="M4.2 16.5c1.1-2.7 3.2-4 5.8-4s4.7 1.3 5.8 4" stroke-linecap="round" />
            </svg>
            <span v-if="hasWorkersUpdate" class="ios-badge-dot" :title="t.workersUpdateAvailable"></span>
          </a>
        </div>
      </section>

      <!-- iOS Spotlight 搜索栏 -->
      <Transition name="ios-fade">
        <div v-if="searchOpen" class="ios-search-bar ios-glass">
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8">
            <circle cx="9" cy="9" r="5.5" />
            <path d="M13.2 13.2L17 17" stroke-linecap="round" />
          </svg>
          <input
            ref="searchInputRef"
            v-model.trim="searchQuery"
            type="search"
            :placeholder="t.searchPlaceholder"
          />
          <button v-if="searchQuery" type="button" class="search-clear" @click="searchQuery = ''">✕</button>
        </div>
      </Transition>

      <!-- CORS 跨域拦截提示条 -->
      <div v-if="corsErrorSites.length > 0" class="ios-cors-banner ios-glass">
        <div>
          <strong>{{ t.corsWarningTitle }}</strong>
          <p>{{ t.corsWarningDesc }} ({{ corsErrorSites.join(', ') }})</p>
        </div>
      </div>

      <!-- 国家/地区横向胶囊筛选器 -->
      <nav v-if="regionFilters.length > 0" class="ios-filter-scroll" aria-label="Region Filters">
        <button
          type="button"
          class="ios-filter-pill"
          :class="{ active: activeRegion === 'ALL' }"
          @click="activeRegion = 'ALL'"
        >
          <span>{{ t.allDevices }}</span>
          <em class="tabular">{{ servers.length }}</em>
        </button>

        <button
          v-for="reg in regionFilters"
          :key="reg.code"
          type="button"
          class="ios-filter-pill"
          :class="{ active: activeRegion === reg.code }"
          @click="activeRegion = activeRegion === reg.code ? 'ALL' : reg.code"
        >
          <img
            class="pill-flag"
            :src="getFlagIconUrl(reg.code, 0)"
            :alt="reg.code"
            loading="lazy"
            @error="onFlagErr"
          />
          <span>{{ reg.code }}</span>
          <em class="tabular">{{ reg.count }}</em>
        </button>
      </nav>

      <!-- 首次加载态 / 错误态 / 空态 -->
      <div v-if="loading && servers.length === 0" class="ios-skeleton-grid">
        <div v-for="n in 6" :key="n" class="ios-skeleton-card ios-glass"></div>
      </div>

      <div v-else-if="loadError && servers.length === 0" class="ios-empty-state ios-glass">
        <h3>{{ t.loadFailed }}</h3>
        <p>{{ loadError }}</p>
        <button type="button" class="ios-primary-btn" @click="retryInitialLoad">{{ t.retry }}</button>
      </div>

      <div v-else-if="groupedServers.length === 0" class="ios-empty-state ios-glass">
        <h3>{{ t.noServersTitle }}</h3>
        <p>{{ t.noServersDesc }}</p>
      </div>

      <!-- 按服务器分组展示 -->
      <div v-else class="ios-groups-stack">
        <section
          v-for="group in groupedServers"
          :key="group.name"
          class="ios-server-section"
        >
          <header v-if="showGroupHeaders" class="ios-group-header">
            <h2 class="ios-group-title">{{ group.name }}</h2>
            <span class="ios-group-count tabular">{{ group.items.length }}</span>
          </header>

          <!-- iOS 设置分组列表模式 -->
          <ServerSettingsList
            v-if="themeOptions.layout === 'list'"
            :servers="group.items"
            :sys-config="sysConfig"
            :now-ms="nowTick"
            @select="navigateToDetail"
            @peek="openPeek"
          />

          <!-- iOS 桌面小组件网格 / 紧凑磁贴网格模式 -->
          <div
            v-else
            class="ios-cards-grid"
            :class="{ 'is-compact': themeOptions.layout === 'compact' }"
          >
            <ServerWidgetCard
              v-for="srv in group.items"
              :key="srv.id"
              :server="srv"
              :sys-config="sysConfig"
              :now-ms="nowTick"
              :mode="themeOptions.layout"
              :gauge-style="themeOptions.cardStyle"
              :show-gpu="themeOptions.showGpuOnCard"
              :show-conn="themeOptions.showConnOnCard"
              :three-net-rows="themeOptions.threeNetRows"
              @select="navigateToDetail"
              @peek="openPeek"
            />
          </div>
        </section>
      </div>
    </main>

    <!-- 控制中心弹窗 -->
    <ControlCenterModal
      :open="controlCenterOpen"
      @close="controlCenterOpen = false"
    />

    <!-- 首页 Haptic Touch 快速预览弹窗（复用首页已有 subscribe=all 实时流） -->
    <QuickPeekSheet
      :server="activePeekServer"
      @close="peekServerId = ''"
      @open-detail="navigateToDetail"
    />

    <!-- frontend_ws_timeout_minutes 到期确认弹窗 -->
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
import { ref, computed, nextTick, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import DynamicIsland from '../components/DynamicIsland.vue'
import ServerWidgetCard from '../components/ServerWidgetCard.vue'
import ServerSettingsList from '../components/ServerSettingsList.vue'
import ControlCenterModal from '../components/ControlCenterModal.vue'
import QuickPeekSheet from '../components/QuickPeekSheet.vue'
import IosAlertModal from '../components/IosAlertModal.vue'
import IosFooter from '../components/IosFooter.vue'

import { useMonitorStore } from '../composables/useMonitorStore'
import { useTheme } from '../composables/useTheme'
import { useI18n } from '../utils/i18n'
import { appConfigState } from '../utils/api'
import { getAdminEntryUrl, hasMultipleApiBases } from '../utils/config'
import { getFallbackFlagUrl, getFlagIconUrl } from '../utils/osIcon'

const router = useRouter()
const { t } = useI18n()
const { themeOptions, updateThemeOption } = useTheme()

const {
  servers,
  stats,
  regionStats,
  sysConfig,
  corsErrorSites,
  loading,
  loadError,
  wsConnected,
  wsPausedByVisibility,
  showWsTimeoutModal,
  nowTick,
  activateDashboard,
  deactivateDashboard,
  retryInitialLoad,
  confirmContinueWs,
  confirmStopWs
} = useMonitorStore()

const controlCenterOpen = ref(false)
const searchOpen = ref(false)
const searchQuery = ref('')
const searchInputRef = ref(null)
const activeRegion = ref('ALL')
const peekServerId = ref('')

const displaySiteTitle = computed(() => {
  const fromConfig = String(appConfigState.value?.site_title || '').trim()
  if (fromConfig && !hasMultipleApiBases()) return fromConfig
  if (typeof document !== 'undefined' && document.title) return document.title
  return fromConfig || 'Server Monitor'
})

const adminEntryHref = computed(() => getAdminEntryUrl(0))

const hasWorkersUpdate = computed(() => {
  const cur = String(appConfigState.value?.version || '').trim()
  const latest = String(appConfigState.value?.last_workers_version || '').trim()
  return Boolean(cur && latest && cur !== latest)
})

const timeoutMessage = computed(() => {
  const mins = appConfigState.value?.frontend_ws_timeout_minutes || 0
  return t.value.wsTimeoutDesc.replace('{minutes}', String(mins))
})

const regionFilters = computed(() => {
  const entries = Object.entries(regionStats.value || {})
    .filter(([code, count]) => code && count > 0)
    .map(([code, count]) => ({ code: code.toUpperCase(), count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
  return entries
})

const filteredServers = computed(() => {
  const q = searchQuery.value.toLowerCase()
  return servers.value.filter((s) => {
    if (activeRegion.value !== 'ALL') {
      const code = String(s.region || 'XX').toUpperCase()
      if (code !== activeRegion.value) return false
    }
    if (q) {
      const hay = [s.name, s.os, s.server_group, s.tags, s.region, s.cpu_info]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
})

const groupedServers = computed(() => {
  const map = new Map()
  const sorted = [...filteredServers.value].sort((a, b) => (Number(a.sort_order) || 0) - (Number(b.sort_order) || 0))
  for (const srv of sorted) {
    const grp = String(srv.server_group || '').trim() || t.value.defaultGroup
    if (!map.has(grp)) map.set(grp, [])
    map.get(grp).push(srv)
  }
  return Array.from(map.entries()).map(([name, items]) => ({ name, items }))
})

const showGroupHeaders = computed(() => {
  if (groupedServers.value.length > 1) return true
  if (groupedServers.value.length === 1) {
    return groupedServers.value[0].name !== t.value.defaultGroup
  }
  return false
})

const activePeekServer = computed(() => {
  if (!peekServerId.value) return null
  return servers.value.find((s) => String(s.id) === String(peekServerId.value)) || null
})

function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (searchOpen.value) {
    nextTick(() => searchInputRef.value?.focus())
  } else {
    searchQuery.value = ''
  }
}

function openPeek(srv) {
  peekServerId.value = String(srv.id)
}

function navigateToDetail(srv) {
  peekServerId.value = ''
  const idx = Number(srv?._apiIndex) || 0
  if (hasMultipleApiBases() && idx > 0) {
    router.push({ path: `/server/${srv.id}`, query: { apiIndex: String(idx) } })
  } else {
    router.push(`/server/${srv.id}`)
  }
}

function onFlagErr(ev) {
  const fallback = getFallbackFlagUrl(0)
  if (ev.target.src !== fallback) ev.target.src = fallback
}

onMounted(() => {
  activateDashboard().catch(() => {
    // 错误已在 loadError 暴露渲染
  })
})

onUnmounted(() => {
  deactivateDashboard()
})
</script>

<style scoped>
.dashboard-page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.dashboard-main {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-top: 6px;
}

.ios-large-navbar {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.ios-large-title {
  margin: 0;
  font-size: clamp(26px, 3.4vw, 34px);
  font-weight: 800;
  letter-spacing: -0.028em;
  line-height: 1.12;
}

.ios-subtitle {
  margin: 5px 0 0;
  font-size: 13px;
  color: var(--ios-label-secondary);
  display: flex;
  align-items: center;
  gap: 6px;
}

.sub-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ios-orange);
}

.sub-dot.live {
  background: var(--ios-green);
}

.nav-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.ios-badge-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--ios-red);
}

/* Spotlight Search */
.ios-search-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  border-radius: 14px;
  color: var(--ios-label-secondary);
}

.ios-search-bar input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--ios-label);
  font-family: inherit;
  font-size: 14px;
  outline: none;
}

.search-clear {
  border: none;
  background: var(--ios-fill);
  color: var(--ios-label-secondary);
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-size: 11px;
  cursor: pointer;
}

/* CORS Warning */
.ios-cors-banner {
  border-radius: 16px;
  padding: 12px 16px;
  border-color: rgba(255, 59, 48, 0.35);
}

.ios-cors-banner strong {
  color: var(--ios-red);
  font-size: 13.5px;
}

.ios-cors-banner p {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--ios-label-secondary);
}

/* Region Filter Pills */
.ios-filter-scroll {
  display: flex;
  align-items: center;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 4px;
  scrollbar-width: none;
}

.ios-filter-scroll::-webkit-scrollbar {
  display: none;
}

.ios-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  border: 0.5px solid var(--ios-card-border);
  background: var(--ios-card-bg);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  color: var(--ios-label);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s var(--ios-spring);
}

.ios-filter-pill.active {
  background: var(--ios-accent);
  color: #FFFFFF;
  border-color: transparent;
}

.ios-filter-pill em {
  font-style: normal;
  font-size: 11px;
  opacity: 0.72;
}

.pill-flag {
  width: 15px;
  height: 11px;
  border-radius: 2px;
  object-fit: cover;
}

/* Cards Grid & Groups */
.ios-groups-stack {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.ios-server-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ios-group-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 4px;
}

.ios-group-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.ios-group-count {
  font-size: 12px;
  font-weight: 600;
  padding: 1px 8px;
  border-radius: 999px;
  background: var(--ios-fill);
  color: var(--ios-label-secondary);
}

.ios-cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 16px;
}

.ios-cards-grid.is-compact {
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 12px;
}

/* Skeleton & Empty States */
.ios-skeleton-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 16px;
}

.ios-skeleton-card {
  height: 260px;
  border-radius: var(--ios-radius-xl);
  animation: iosPulse 1.5s ease-in-out infinite;
}

@keyframes iosPulse {
  0%, 100% { opacity: 0.65; }
  50% { opacity: 0.35; }
}

.ios-empty-state {
  border-radius: var(--ios-radius-xl);
  padding: 44px 24px;
  text-align: center;
}

.ios-empty-state h3 {
  margin: 0 0 6px;
  font-size: 18px;
}

.ios-empty-state p {
  margin: 0 0 16px;
  font-size: 13.5px;
  color: var(--ios-label-secondary);
}

.ios-primary-btn {
  padding: 10px 22px;
  border-radius: 12px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 560px) {
  .ios-cards-grid {
    grid-template-columns: 1fr;
  }
  .view-seg .ios-seg-btn {
    padding: 6px 9px;
    font-size: 12px;
  }
}
</style>
