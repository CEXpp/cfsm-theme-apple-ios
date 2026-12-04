<template>
  <footer class="ios-footer">
    <div class="ios-container ios-footer-inner">
      <p class="ios-powered">
        Powered by
        <a
          href="https://github.com/huilang-me/CF-Server-Monitor/"
          target="_blank"
          rel="noopener noreferrer"
          :title="versionTitle"
          class="ios-powered-link"
        >CF Server Monitor</a>
      </p>
      <div class="ios-home-indicator" aria-hidden="true"></div>
    </div>
  </footer>
</template>

<script setup>
import { computed } from 'vue'
import { appConfigState } from '../utils/api'

const versionTitle = computed(() => {
  const v = String(appConfigState.value?.version || '').trim()
  return v ? `CF Server Monitor ${v}` : 'CF Server Monitor'
})
</script>

<style scoped>
.ios-footer {
  margin-top: auto;
  padding: 28px 0 max(16px, env(safe-area-inset-bottom));
}

.ios-footer-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

.ios-powered {
  margin: 0;
  font-size: 12px;
  color: var(--ios-label-secondary);
  letter-spacing: -0.01em;
}

.ios-powered-link {
  color: var(--ios-accent);
  text-decoration: none;
  font-weight: 600;
}

.ios-powered-link:hover {
  text-decoration: underline;
}

.ios-home-indicator {
  width: 134px;
  height: 5px;
  border-radius: 999px;
  background: var(--ios-label);
  opacity: 0.16;
}
</style>
