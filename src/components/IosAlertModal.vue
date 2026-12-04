<template>
  <Transition name="ios-fade">
    <div v-if="show" class="ios-alert-backdrop">
      <Transition name="ios-sheet" appear>
        <div class="ios-alert-box ios-glass-elevated" role="alertdialog" aria-modal="true">
          <div class="ios-alert-content">
            <h3 class="ios-alert-title">{{ title }}</h3>
            <p class="ios-alert-desc">{{ message }}</p>
            <slot />
          </div>

          <div class="ios-alert-actions" :class="{ single: !secondaryText }">
            <button
              v-if="secondaryText"
              type="button"
              class="ios-alert-btn secondary"
              @click="$emit('secondary')"
            >
              {{ secondaryText }}
            </button>
            <button
              type="button"
              class="ios-alert-btn primary"
              @click="$emit('primary')"
            >
              {{ primaryText }}
            </button>
          </div>
        </div>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
defineProps({
  show: { type: Boolean, default: false },
  title: { type: String, default: '' },
  message: { type: String, default: '' },
  primaryText: { type: String, default: 'OK' },
  secondaryText: { type: String, default: '' }
})

defineEmits(['primary', 'secondary'])
</script>

<style scoped>
.ios-alert-backdrop {
  position: fixed;
  inset: 0;
  z-index: 260;
  background: rgba(0, 0, 0, 0.34);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.ios-alert-box {
  width: min(320px, 100%);
  border-radius: 22px;
  overflow: hidden;
  text-align: center;
}

.ios-alert-content {
  padding: 22px 18px 18px;
}

.ios-alert-title {
  margin: 0 0 6px;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: -0.015em;
}

.ios-alert-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.48;
  color: var(--ios-label-secondary);
}

.ios-alert-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  border-top: 0.5px solid var(--ios-separator);
}

.ios-alert-actions.single {
  grid-template-columns: 1fr;
}

.ios-alert-btn {
  border: none;
  background: transparent;
  padding: 13px 10px;
  font-family: inherit;
  font-size: 15px;
  cursor: pointer;
  color: var(--ios-accent);
}

.ios-alert-btn.secondary {
  font-weight: 500;
  border-right: 0.5px solid var(--ios-separator);
  color: var(--ios-label-secondary);
}

.ios-alert-btn.primary {
  font-weight: 700;
}

.ios-alert-btn:active {
  background: var(--ios-fill-secondary);
}
</style>
