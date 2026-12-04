<template>
  <div class="ts-screen">
    <div class="ts-card ios-glass-elevated">
      <div class="ts-shield-icon" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="34" height="34" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M16 3L5 7.5v7.8c0 7.2 4.7 12.6 11 14.7 6.3-2.1 11-7.5 11-14.7V7.5L16 3Z" stroke-linejoin="round" />
          <path d="M11.5 16.2l3 3 6.2-6.4" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
      </div>

      <h2 class="ts-title">{{ t.humanVerifyTitle }}</h2>
      <p class="ts-desc">{{ t.humanVerifyDesc }}</p>

      <div ref="widgetContainerRef" class="ts-widget-host"></div>

      <p v-if="errorMsg" class="ts-err">{{ errorMsg }}</p>

      <button
        v-if="errorMsg"
        type="button"
        class="ts-retry-btn"
        @click="mountWidget"
      >
        {{ t.retryVerify }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue'
import { useI18n } from '../utils/i18n'
import { setTurnstileToken, clearTurnstileStorage } from '../utils/http'
import { loadTurnstileScript, exchangeTurnstileToken } from '../utils/api'

const props = defineProps({
  siteKey: { type: String, required: true },
  apiIndex: { type: Number, default: 0 }
})

const emit = defineEmits(['verified'])

const { t } = useI18n()
const widgetContainerRef = ref(null)
const errorMsg = ref('')
let widgetId = null

async function mountWidget() {
  errorMsg.value = ''
  if (!props.siteKey) {
    errorMsg.value = 'Missing turnstile_site_key'
    return
  }

  try {
    const turnstile = await loadTurnstileScript()
    if (!widgetContainerRef.value || !turnstile) {
      errorMsg.value = t.value.verifyFailed
      return
    }

    if (widgetId !== null && typeof turnstile.remove === 'function') {
      try { turnstile.remove(widgetId) } catch { /* ignore */ }
      widgetId = null
    }
    widgetContainerRef.value.innerHTML = ''

    widgetId = turnstile.render(widgetContainerRef.value, {
      sitekey: props.siteKey,
      callback: async (token) => {
        setTurnstileToken(token)
        const ok = await exchangeTurnstileToken(props.apiIndex)
        if (ok) {
          emit('verified', true)
        } else {
          clearTurnstileStorage()
          errorMsg.value = t.value.verifyFailed
        }
      },
      'error-callback': () => {
        clearTurnstileStorage()
        errorMsg.value = t.value.verifyFailed
      },
      'expired-callback': () => {
        clearTurnstileStorage()
        errorMsg.value = t.value.verifyFailed
      }
    })
  } catch (err) {
    errorMsg.value = err?.message || t.value.verifyFailed
  }
}

onMounted(() => {
  mountWidget()
})

onUnmounted(() => {
  if (widgetId !== null && typeof window !== 'undefined' && window.turnstile?.remove) {
    try { window.turnstile.remove(widgetId) } catch { /* ignore */ }
  }
})
</script>

<style scoped>
.ts-screen {
  position: fixed;
  inset: 0;
  z-index: 300;
  background: rgba(0, 0, 0, 0.26);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.ts-card {
  width: min(380px, 100%);
  border-radius: 28px;
  padding: 28px 22px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 12px;
}

.ts-shield-icon {
  width: 60px;
  height: 60px;
  border-radius: 18px;
  background: rgba(0, 122, 255, 0.12);
  color: var(--ios-accent);
  display: flex;
  align-items: center;
  justify-content: center;
}

.ts-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.ts-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--ios-label-secondary);
}

.ts-widget-host {
  min-height: 68px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-top: 4px;
}

.ts-err {
  margin: 0;
  font-size: 12.5px;
  color: var(--ios-red);
}

.ts-retry-btn {
  padding: 10px 20px;
  border-radius: 12px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}
</style>
