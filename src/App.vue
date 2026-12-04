<template>
  <div class="ios-app-shell">
    <!-- 启动阶段骨架屏 -->
    <div v-if="bootState === 'loading'" class="ios-boot-center">
      <div class="ios-spinner" aria-label="Loading"></div>
    </div>

    <!-- 启动配置加载失败：明确暴露错误与跨域提示，绝不静默跳转 -->
    <div v-else-if="bootState === 'error'" class="ios-boot-center">
      <div class="ios-error-panel ios-glass-elevated">
        <div class="err-badge">!</div>
        <h2>{{ t.loadFailed }}</h2>
        <p class="err-detail">{{ bootError }}</p>
        <p class="err-cors-hint">{{ t.corsWarningDesc }}</p>
        <button type="button" class="err-retry-btn" @click="bootstrapApp">
          {{ t.retry }}
        </button>
      </div>
    </div>

    <!-- 首次启动 Turnstile 验证门禁（仅当 turnstile_enabled === true 且未验证时渲染） -->
    <TurnstileOverlay
      v-else-if="bootState === 'turnstile'"
      :site-key="turnstileSiteKey"
      :api-index="turnstileApiIndex"
      @verified="onStartupTurnstileVerified"
    />

    <!-- 主视图路由 -->
    <template v-else-if="bootState === 'ready'">
      <router-view />

      <!-- 会话中途收到 403 时弹出重新验证浮层（避免死循环 reload） -->
      <TurnstileOverlay
        v-if="reverifyPending"
        :site-key="turnstileSiteKey"
        :api-index="reverifyApiIndex"
        @verified="onReverifyCompleted"
      />
    </template>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import TurnstileOverlay from './components/TurnstileOverlay.vue'
import { initRuntimeConfig, hasMultipleApiBases } from './utils/config'
import { loadConfigOnce } from './utils/api'
import { redirectToAdminLogin, registerTurnstileReverifyHandler } from './utils/http'
import { initLanguageFromConfig, useI18n } from './utils/i18n'
import { initThemeFromConfig } from './composables/useTheme'

const { t } = useI18n()

const bootState = ref('loading') // 'loading' | 'turnstile' | 'ready' | 'error'
const bootError = ref('')
const turnstileSiteKey = ref('')
const turnstileApiIndex = ref(0)

const reverifyPending = ref(false)
const reverifyApiIndex = ref(0)
let reverifyResolver = null

function applySiteTitle(cfg) {
  if (typeof document === 'undefined') return
  const remoteTitle = String(cfg?.site_title || '').trim()
  if (remoteTitle && !hasMultipleApiBases()) {
    document.title = remoteTitle
  }
}

async function bootstrapApp() {
  bootState.value = 'loading'
  bootError.value = ''

  try {
    initRuntimeConfig()
    const cfg = await loadConfigOnce()

    initLanguageFromConfig(cfg.default_language)
    initThemeFromConfig(cfg)
    applySiteTitle(cfg)

    // 私有站点且未登录：立即跳转到内置默认后台 /admin#/admin 登录，不在主题内自制登录页
    if (cfg.is_public === false && cfg.authorization !== true) {
      redirectToAdminLogin(0)
      return
    }

    // 全局 Turnstile 启用且尚未持有有效已验证凭证时，先完成验证
    if (cfg.turnstile_enabled === true && !cfg.verified) {
      if (!cfg.turnstile_site_key) {
        bootError.value = 'Turnstile is enabled on backend, but turnstile_site_key is empty.'
        bootState.value = 'error'
        return
      }
      turnstileSiteKey.value = cfg.turnstile_site_key
      turnstileApiIndex.value = cfg.turnstile_api_index || 0
      bootState.value = 'turnstile'
      return
    }

    turnstileSiteKey.value = cfg.turnstile_site_key || ''
    turnstileApiIndex.value = cfg.turnstile_api_index || 0
    bootState.value = 'ready'
  } catch (err) {
    bootError.value = err?.message || 'Unable to load /api/config'
    bootState.value = 'error'
  }
}

function onStartupTurnstileVerified() {
  bootState.value = 'ready'
}

function onReverifyCompleted(ok) {
  reverifyPending.value = false
  if (reverifyResolver) {
    const resolve = reverifyResolver
    reverifyResolver = null
    resolve(Boolean(ok))
  }
}

onMounted(() => {
  registerTurnstileReverifyHandler((apiIndex = 0) => {
    if (!turnstileSiteKey.value) return Promise.resolve(false)
    reverifyApiIndex.value = apiIndex
    reverifyPending.value = true
    return new Promise((resolve) => {
      reverifyResolver = resolve
    })
  })

  bootstrapApp()
})
</script>

<style scoped>
.ios-app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.ios-boot-center {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
}

.ios-spinner {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 3px solid var(--ios-fill);
  border-top-color: var(--ios-accent);
  animation: iosSpin 0.75s linear infinite;
}

@keyframes iosSpin {
  to { transform: rotate(360deg); }
}

.ios-error-panel {
  width: min(440px, 100%);
  border-radius: 28px;
  padding: 28px 24px;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.err-badge {
  width: 48px;
  height: 48px;
  border-radius: 16px;
  background: rgba(255, 59, 48, 0.14);
  color: var(--ios-red);
  font-size: 24px;
  font-weight: 800;
  display: flex;
  align-items: center;
  justify-content: center;
}

.ios-error-panel h2 {
  margin: 4px 0 0;
  font-size: 19px;
}

.err-detail {
  margin: 0;
  font-size: 13.5px;
  color: var(--ios-red);
  word-break: break-word;
}

.err-cors-hint {
  margin: 4px 0 6px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--ios-label-secondary);
  background: var(--ios-card-inner);
  padding: 10px 12px;
  border-radius: 12px;
}

.err-retry-btn {
  padding: 11px 24px;
  border-radius: 14px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
}
</style>
