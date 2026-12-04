<template>
  <Transition name="ios-fade">
    <div v-if="open" class="cc-backdrop" @click.self="$emit('close')">
      <Transition name="ios-sheet" appear>
        <aside class="cc-panel ios-glass-elevated" role="dialog" aria-modal="true">
          <div class="cc-header">
            <div>
              <h2 class="cc-title">{{ t.controlCenter }}</h2>
              <p class="cc-subtitle">iPhone Control Center · Cupertino UI</p>
            </div>
            <button type="button" class="cc-done-btn" @click="$emit('close')">✕</button>
          </div>

          <!-- 外观与语言双磁贴 -->
          <div class="cc-bento-row">
            <div class="cc-tile">
              <div class="cc-tile-label">{{ t.appearance }}</div>
              <div class="ios-segmented cc-full-seg">
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: appearanceMode === 'auto' }"
                  @click="setAppearance('auto')"
                >
                  {{ t.themeAuto }}
                </button>
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: appearanceMode === 'light' }"
                  @click="setAppearance('light')"
                >
                  {{ t.themeLight }}
                </button>
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: appearanceMode === 'dark' }"
                  @click="setAppearance('dark')"
                >
                  {{ t.themeDark }}
                </button>
              </div>
            </div>

            <div class="cc-tile">
              <div class="cc-tile-label">{{ t.language }}</div>
              <div class="ios-segmented cc-full-seg">
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: lang === 'zh' }"
                  @click="setLanguage('zh')"
                >
                  简体中文
                </button>
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: lang === 'en' }"
                  @click="setLanguage('en')"
                >
                  English
                </button>
              </div>
            </div>
          </div>

          <!-- 指标样式 & 三网行数 -->
          <div class="cc-bento-row">
            <div class="cc-tile">
              <div class="cc-tile-label">{{ t.cardGaugeStyle }}</div>
              <div class="ios-segmented cc-full-seg">
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: themeOptions.cardStyle === 'rings' }"
                  @click="updateThemeOption('cardStyle', 'rings')"
                >
                  {{ t.gaugeRings }}
                </button>
                <button
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: themeOptions.cardStyle === 'bars' }"
                  @click="updateThemeOption('cardStyle', 'bars')"
                >
                  {{ t.gaugeBars }}
                </button>
              </div>
            </div>

            <div class="cc-tile">
              <div class="cc-tile-label">{{ t.threeNetRows }}</div>
              <div class="ios-segmented cc-full-seg">
                <button
                  v-for="n in [3, 4, 6, 8]"
                  :key="n"
                  type="button"
                  class="ios-seg-btn"
                  :class="{ active: themeOptions.threeNetRows === n }"
                  @click="updateThemeOption('threeNetRows', n)"
                >
                  {{ n }}
                </button>
              </div>
            </div>
          </div>

          <!-- iPhone 强调色色板 -->
          <div class="cc-tile">
            <div class="cc-tile-label">{{ t.accentColor }}</div>
            <div class="cc-swatches">
              <button
                v-for="item in accentList"
                :key="item.key"
                type="button"
                class="cc-swatch-btn"
                :class="{ active: themeOptions.accent === item.key }"
                @click="updateThemeOption('accent', item.key)"
              >
                <span class="cc-swatch-dot" :style="{ background: item.light }"></span>
                <span class="cc-swatch-name">{{ lang === 'zh' ? item.labelZh : item.labelEn }}</span>
              </button>
            </div>
          </div>

          <!-- iOS 设置分组开关 -->
          <div class="cc-tile cc-switches-group">
            <div class="cc-switch-row">
              <span>{{ t.showGpuOnCard }}</span>
              <button
                type="button"
                class="ios-switch"
                :class="{ on: themeOptions.showGpuOnCard }"
                @click="updateThemeOption('showGpuOnCard', !themeOptions.showGpuOnCard)"
              >
                <span class="ios-switch-thumb"></span>
              </button>
            </div>

            <div class="cc-switch-row">
              <span>{{ t.showConnOnCard }}</span>
              <button
                type="button"
                class="ios-switch"
                :class="{ on: themeOptions.showConnOnCard }"
                @click="updateThemeOption('showConnOnCard', !themeOptions.showConnOnCard)"
              >
                <span class="ios-switch-thumb"></span>
              </button>
            </div>

            <div class="cc-switch-row">
              <span>{{ t.showFinancePill }}</span>
              <button
                type="button"
                class="ios-switch"
                :class="{ on: themeOptions.showFinancePill }"
                @click="updateThemeOption('showFinancePill', !themeOptions.showFinancePill)"
              >
                <span class="ios-switch-thumb"></span>
              </button>
            </div>
          </div>

          <!-- 保存到服务端 POST /api/theme_options -->
          <div class="cc-save-zone">
            <template v-if="canPersistToServer">
              <button
                type="button"
                class="cc-save-btn"
                :disabled="savingThemeOptions"
                @click="handleSave"
              >
                {{ savingThemeOptions ? t.saving : (savedFlash ? `✓ ${t.savedSuccess}` : t.saveToCloud) }}
              </button>
              <p v-if="saveError" class="cc-error-msg">{{ saveError }}</p>
            </template>
            <template v-else>
              <p class="cc-guest-hint">{{ t.loginToSaveHint }}</p>
            </template>

            <a :href="adminUrl" class="cc-admin-link">
              <span>{{ t.adminPanel }} (`/admin#/admin`)</span>
              <span v-if="hasWorkersUpdate" class="cc-update-pill">{{ t.workersUpdateAvailable }}</span>
              <span v-else>›</span>
            </a>
          </div>
        </aside>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
import { ref, computed } from 'vue'
import { ACCENT_PRESETS } from '../utils/constants'
import { useTheme } from '../composables/useTheme'
import { useI18n } from '../utils/i18n'
import { getAdminEntryUrl } from '../utils/config'
import { appConfigState } from '../utils/api'

defineProps({
  open: { type: Boolean, default: false }
})

defineEmits(['close'])

const {
  appearanceMode,
  themeOptions,
  savingThemeOptions,
  canPersistToServer,
  setAppearance,
  updateThemeOption,
  persistThemeOptionsToServer
} = useTheme()

const { lang, t, setLanguage } = useI18n()

const accentList = Object.values(ACCENT_PRESETS)
const adminUrl = computed(() => getAdminEntryUrl(0))
const savedFlash = ref(false)
const saveError = ref('')

const hasWorkersUpdate = computed(() => {
  const cur = String(appConfigState.value?.version || '').trim()
  const latest = String(appConfigState.value?.last_workers_version || '').trim()
  return Boolean(cur && latest && cur !== latest)
})

async function handleSave() {
  saveError.value = ''
  savedFlash.value = false
  try {
    await persistThemeOptionsToServer()
    savedFlash.value = true
    setTimeout(() => {
      savedFlash.value = false
    }, 2400)
  } catch (err) {
    saveError.value = err?.message || 'Save failed'
  }
}
</script>

<style scoped>
.cc-backdrop {
  position: fixed;
  inset: 0;
  z-index: 200;
  background: rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  justify-content: flex-end;
  align-items: flex-start;
  padding: 58px 20px 20px;
}

.cc-panel {
  width: min(440px, 100%);
  max-height: calc(100vh - 78px);
  overflow-y: auto;
  border-radius: 30px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.cc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.cc-title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  letter-spacing: -0.02em;
}

.cc-subtitle {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--ios-label-secondary);
}

.cc-done-btn {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: none;
  background: var(--ios-fill);
  color: var(--ios-label);
  font-size: 13px;
  cursor: pointer;
}

.cc-bento-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.cc-tile {
  background: var(--ios-card-inner);
  border-radius: 20px;
  padding: 12px 14px;
}

.cc-tile-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ios-label-secondary);
  margin-bottom: 8px;
}

.cc-full-seg {
  width: 100%;
  display: flex;
}

.cc-full-seg .ios-seg-btn {
  flex: 1;
  padding: 6px 4px;
  font-size: 12px;
}

.cc-swatches {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.cc-swatch-btn {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 12px;
  border: 1px solid transparent;
  background: var(--ios-card-bg);
  color: var(--ios-label);
  font-family: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;
}

.cc-swatch-btn.active {
  border-color: var(--ios-accent);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
}

.cc-swatch-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  flex-shrink: 0;
}

.cc-swatch-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cc-switches-group {
  padding: 4px 14px;
}

.cc-switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 0;
  font-size: 14px;
  font-weight: 500;
}

.cc-switch-row + .cc-switch-row {
  border-top: 0.5px solid var(--ios-separator);
}

.cc-save-zone {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 2px;
}

.cc-save-btn {
  width: 100%;
  padding: 12px 16px;
  border-radius: 14px;
  border: none;
  background: var(--ios-accent);
  color: #FFFFFF;
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.2s ease, transform 0.16s ease;
}

.cc-save-btn:active {
  transform: scale(0.98);
}

.cc-save-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.cc-error-msg {
  margin: 0;
  font-size: 12px;
  color: var(--ios-red);
  text-align: center;
}

.cc-guest-hint {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ios-label-secondary);
  background: var(--ios-card-inner);
  padding: 10px 12px;
  border-radius: 12px;
}

.cc-admin-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 11px 14px;
  border-radius: 14px;
  background: var(--ios-card-inner);
  color: var(--ios-accent);
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
}

.cc-update-pill {
  font-size: 11px;
  background: var(--ios-orange);
  color: #FFFFFF;
  padding: 2px 8px;
  border-radius: 999px;
}

@media (max-width: 560px) {
  .cc-backdrop {
    padding: 12px;
    align-items: flex-end;
  }
  .cc-bento-row {
    grid-template-columns: 1fr;
  }
  .cc-swatches {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
