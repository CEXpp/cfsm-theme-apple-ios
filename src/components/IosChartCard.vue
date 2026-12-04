<template>
  <section class="ios-chart-card ios-glass" :class="{ expanded: isExpanded }">
    <header class="icc-header">
      <div class="icc-title-block">
        <h3 class="icc-title">{{ title }}</h3>
        <span v-if="subtitle" class="icc-subtitle tabular">{{ subtitle }}</span>
      </div>

      <div class="icc-actions">
        <button
          type="button"
          class="icc-expand-btn"
          :title="isExpanded ? 'Collapse' : 'Expand'"
          @click="toggleExpand"
        >
          <svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8">
            <path v-if="!isExpanded" d="M12 3h5v5M8 17H3v-5M17 3l-6 6M3 17l6-6" stroke-linecap="round" stroke-linejoin="round" />
            <path v-else d="M4 12h4v4M16 8h-4V4M12 8l5-5M8 12l-5 5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </header>

    <!-- 可交互图例胶囊（注意：timeout 的序列绝不隐藏，点击可开关曲线可见性） -->
    <div v-if="series.length > 0" class="icc-legend tabular">
      <button
        v-for="s in series"
        :key="s.key"
        type="button"
        class="icc-legend-pill"
        :class="{ muted: hiddenKeys.has(s.key) }"
        @click="toggleSeriesKey(s.key)"
      >
        <i class="icc-legend-dot" :style="{ background: s.color }"></i>
        <span>{{ s.label }}</span>
        <strong v-if="s.latestText" :class="{ 'is-timeout': s.isTimeout }">{{ s.latestText }}</strong>
      </button>
    </div>

    <!-- Apple Stocks 风格十字准星读数条 -->
    <div v-if="hoverInfo" class="icc-scrubber-bar tabular">
      <span class="icc-scrub-time">{{ hoverInfo.timeLabel }}</span>
      <div class="icc-scrub-values">
        <span
          v-for="item in hoverInfo.items"
          :key="item.key"
          class="icc-scrub-item"
        >
          <i :style="{ background: item.color }"></i>
          <em>{{ item.label }}:</em>
          <b :class="{ 'is-timeout': item.isTimeout }">{{ item.text }}</b>
        </span>
      </div>
    </div>

    <div class="icc-canvas-wrap" ref="wrapRef">
      <canvas
        ref="canvasRef"
        @mousemove="onPointerMove"
        @mouseleave="onPointerLeave"
        @touchstart.passive="onTouchMove"
        @touchmove.passive="onTouchMove"
        @touchend="onPointerLeave"
      ></canvas>
    </div>
  </section>
</template>

<script setup>
import { ref, reactive, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useI18n } from '../utils/i18n'

const props = defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
  timestamps: { type: Array, default: () => [] },
  /**
   * series: Array<{
   *   key: string,
   *   label: string,
   *   color: string,
   *   values: Array<number | null>, // null = timeout / 断点（spanGaps: false，绝不画成 0！）
   *   latestText?: string,
   *   isTimeout?: boolean,
   *   fill?: boolean
   * }>
   */
  series: { type: Array, default: () => [] },
  yMaxFixed: { type: Number, default: null },
  formatY: { type: Function, default: (v) => `${Number(v).toFixed(1)}` },
  hoursRange: { type: Number, default: 0.167 },
  showTimeoutDots: { type: Boolean, default: false }
})

const { t } = useI18n()

const wrapRef = ref(null)
const canvasRef = ref(null)
const isExpanded = ref(false)
const hiddenKeys = reactive(new Set())
const hoverIndex = ref(-1)
const hoverInfo = ref(null)

let resizeObserver = null
let rafId = null

function toggleExpand() {
  isExpanded.value = !isExpanded.value
  nextTick(() => scheduleDraw())
}

function toggleSeriesKey(key) {
  if (hiddenKeys.has(key)) {
    hiddenKeys.delete(key)
  } else {
    hiddenKeys.add(key)
  }
  scheduleDraw()
}

function formatAxisTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  if (props.hoursRange <= 1) {
    return `${hm}:${pad(d.getSeconds())}`
  }
  if (props.hoursRange <= 24) {
    return hm
  }
  return `${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${hm}`
}

function hexWithAlpha(hex, alpha) {
  const clean = String(hex || '#007AFF').replace('#', '')
  if (clean.length !== 6) return `rgba(0, 122, 255, ${alpha})`
  const r = Number.parseInt(clean.slice(0, 2), 16)
  const g = Number.parseInt(clean.slice(2, 4), 16)
  const b = Number.parseInt(clean.slice(4, 6), 16)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function computePlotGeometry(width, height) {
  const padLeft = 52
  const padRight = 14
  const padTop = 12
  const padBottom = 24
  return {
    padLeft,
    padRight,
    padTop,
    padBottom,
    plotW: Math.max(10, width - padLeft - padRight),
    plotH: Math.max(10, height - padTop - padBottom)
  }
}

function drawChart() {
  const canvas = canvasRef.value
  const wrap = wrapRef.value
  if (!canvas || !wrap) return

  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const width = wrap.clientWidth || 320
  const height = isExpanded.value ? 290 : 196

  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.save()
  ctx.scale(dpr, dpr)
  ctx.clearRect(0, 0, width, height)

  const isDark = document.documentElement.getAttribute('data-scheme') === 'dark'
  const gridColor = isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(60, 60, 67, 0.09)'
  const labelColor = isDark ? 'rgba(235, 235, 245, 0.46)' : 'rgba(60, 60, 67, 0.52)'

  const { padLeft, padTop, plotW, plotH } = computePlotGeometry(width, height)
  const visibleSeries = props.series.filter((s) => !hiddenKeys.has(s.key))
  const count = props.timestamps.length

  // 计算 Y 轴上限
  let maxVal = props.yMaxFixed !== null ? props.yMaxFixed : 0
  if (props.yMaxFixed === null) {
    for (const s of visibleSeries) {
      for (const v of s.values || []) {
        if (typeof v === 'number' && Number.isFinite(v) && v > maxVal) {
          maxVal = v
        }
      }
    }
    maxVal = maxVal <= 0 ? 10 : maxVal * 1.15
  }

  // 绘制横向参考线与 Y 刻度
  const ySteps = 4
  ctx.font = '10.5px -apple-system, BlinkMacSystemFont, "SF Mono", monospace'
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'

  for (let i = 0; i <= ySteps; i++) {
    const ratio = i / ySteps
    const y = padTop + plotH - ratio * plotH
    const val = ratio * maxVal

    ctx.beginPath()
    ctx.strokeStyle = gridColor
    ctx.lineWidth = 0.75
    ctx.moveTo(padLeft, y)
    ctx.lineTo(padLeft + plotW, y)
    ctx.stroke()

    ctx.fillStyle = labelColor
    ctx.fillText(props.formatY(val), padLeft - 7, y)
  }

  if (count === 0) {
    ctx.fillStyle = labelColor
    ctx.textAlign = 'center'
    ctx.fillText('—', padLeft + plotW / 2, padTop + plotH / 2)
    ctx.restore()
    return
  }

  const xAt = (idx) => (count === 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW)
  const yAt = (val) => padTop + plotH - Math.max(0, Math.min(1, val / maxVal)) * plotH

  // 绘制 X 轴时间刻度（首尾对齐防裁切）
  const tickCount = Math.min(count, width < 480 ? 3 : 5)
  ctx.textBaseline = 'top'
  ctx.fillStyle = labelColor
  for (let tIdx = 0; tIdx < tickCount; tIdx++) {
    const dataIdx = tickCount === 1 ? 0 : Math.round((tIdx / (tickCount - 1)) * (count - 1))
    const x = xAt(dataIdx)
    ctx.textAlign = tIdx === 0 ? 'left' : (tIdx === tickCount - 1 ? 'right' : 'center')
    ctx.fillText(formatAxisTime(props.timestamps[dataIdx]), x, padTop + plotH + 7)
  }

  // 绘制每条曲线（spanGaps: false —— 遇到 null 超时点自动断开分段；探测图表在 null 处标出超时提示点）
  for (const s of visibleSeries) {
    const vals = s.values || []
    const segments = []
    let currentSeg = []

    for (let i = 0; i < count; i++) {
      const v = vals[i]
      if (typeof v === 'number' && Number.isFinite(v)) {
        currentSeg.push({ x: xAt(i), y: yAt(v), v, i })
      } else {
        if (currentSeg.length > 0) {
          segments.push(currentSeg)
          currentSeg = []
        }
        // 仅在延迟/丢包图表显式为 null（探测超时）时标出红色超时圆点，绝不当成 0 连线
        if (props.showTimeoutDots && v === null) {
          ctx.beginPath()
          ctx.fillStyle = 'rgba(255, 59, 48, 0.78)'
          ctx.arc(xAt(i), padTop + plotH - 2, 2.4, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
    if (currentSeg.length > 0) segments.push(currentSeg)

    for (const seg of segments) {
      if (seg.length === 1) {
        ctx.beginPath()
        ctx.fillStyle = s.color
        ctx.arc(seg[0].x, seg[0].y, 2.8, 0, Math.PI * 2)
        ctx.fill()
        continue
      }

      // 平滑曲线路径
      const traceSmooth = () => {
        ctx.moveTo(seg[0].x, seg[0].y)
        for (let k = 0; k < seg.length - 1; k++) {
          const p0 = seg[k]
          const p1 = seg[k + 1]
          const cx = (p0.x + p1.x) / 2
          ctx.bezierCurveTo(cx, p0.y, cx, p1.y, p1.x, p1.y)
        }
      }

      if (s.fill !== false && visibleSeries.length <= 2) {
        ctx.beginPath()
        traceSmooth()
        ctx.lineTo(seg[seg.length - 1].x, padTop + plotH)
        ctx.lineTo(seg[0].x, padTop + plotH)
        ctx.closePath()
        const grad = ctx.createLinearGradient(0, padTop, 0, padTop + plotH)
        grad.addColorStop(0, hexWithAlpha(s.color, 0.24))
        grad.addColorStop(1, hexWithAlpha(s.color, 0.0))
        ctx.fillStyle = grad
        ctx.fill()
      }

      ctx.beginPath()
      traceSmooth()
      ctx.strokeStyle = s.color
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()
    }
  }

  // 绘制交互十字准星 Scrubber
  if (hoverIndex.value >= 0 && hoverIndex.value < count) {
    const hx = xAt(hoverIndex.value)
    ctx.beginPath()
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 0, 0, 0.25)'
    ctx.lineWidth = 1
    ctx.setLineDash([3, 3])
    ctx.moveTo(hx, padTop)
    ctx.lineTo(hx, padTop + plotH)
    ctx.stroke()
    ctx.setLineDash([])

    for (const s of visibleSeries) {
      const v = s.values?.[hoverIndex.value]
      if (typeof v === 'number' && Number.isFinite(v)) {
        const hy = yAt(v)
        ctx.beginPath()
        ctx.fillStyle = s.color
        ctx.arc(hx, hy, 4, 0, Math.PI * 2)
        ctx.fill()
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#FFFFFF'
        ctx.stroke()
      }
    }
  }

  ctx.restore()
}

function scheduleDraw() {
  if (rafId) cancelAnimationFrame(rafId)
  rafId = requestAnimationFrame(() => {
    rafId = null
    drawChart()
  })
}

function updateScrubberByClientX(clientX) {
  const canvas = canvasRef.value
  const count = props.timestamps.length
  if (!canvas || count === 0) return

  const rect = canvas.getBoundingClientRect()
  const { padLeft, plotW } = computePlotGeometry(rect.width, rect.height)
  const relX = Math.max(0, Math.min(plotW, clientX - rect.left - padLeft))
  const idx = count === 1 ? 0 : Math.round((relX / plotW) * (count - 1))

  hoverIndex.value = idx
  const items = props.series
    .filter((s) => !hiddenKeys.has(s.key))
    .map((s) => {
      const val = s.values?.[idx]
      const isTimeout = val === null
      const text = typeof val === 'number' && Number.isFinite(val)
        ? props.formatY(val)
        : (isTimeout ? t.value.timeout : '—')
      return {
        key: s.key,
        label: s.label,
        color: s.color,
        isTimeout,
        text
      }
    })

  hoverInfo.value = {
    timeLabel: formatAxisTime(props.timestamps[idx]),
    items
  }
  scheduleDraw()
}

function onPointerMove(ev) {
  updateScrubberByClientX(ev.clientX)
}

function onTouchMove(ev) {
  if (ev.touches && ev.touches.length > 0) {
    updateScrubberByClientX(ev.touches[0].clientX)
  }
}

function onPointerLeave() {
  hoverIndex.value = -1
  hoverInfo.value = null
  scheduleDraw()
}

watch(
  () => [props.timestamps, props.series, props.hoursRange],
  () => scheduleDraw(),
  { deep: true }
)

onMounted(() => {
  scheduleDraw()
  if (typeof ResizeObserver !== 'undefined' && wrapRef.value) {
    resizeObserver = new ResizeObserver(() => scheduleDraw())
    resizeObserver.observe(wrapRef.value)
  }
})

onUnmounted(() => {
  if (resizeObserver) resizeObserver.disconnect()
  if (rafId) cancelAnimationFrame(rafId)
})
</script>

<style scoped>
.ios-chart-card {
  border-radius: var(--ios-radius-lg);
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.ios-chart-card.expanded {
  grid-column: 1 / -1;
}

.icc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.icc-title-block {
  display: flex;
  align-items: baseline;
  gap: 10px;
  flex-wrap: wrap;
}

.icc-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  letter-spacing: -0.01em;
}

.icc-subtitle {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ios-accent);
}

.icc-expand-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: none;
  background: var(--ios-fill-secondary);
  color: var(--ios-label-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.icc-expand-btn:hover {
  background: var(--ios-fill);
  color: var(--ios-label);
}

.icc-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.icc-legend-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 999px;
  border: none;
  background: var(--ios-fill-secondary);
  color: var(--ios-label);
  font-family: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition: opacity 0.18s ease;
}

.icc-legend-pill.muted {
  opacity: 0.38;
}

.icc-legend-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.icc-scrubber-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 5px 10px;
  border-radius: 10px;
  background: var(--ios-card-inner);
  font-size: 11.5px;
}

.icc-scrub-time {
  font-weight: 600;
  color: var(--ios-label-secondary);
}

.icc-scrub-values {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.icc-scrub-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.icc-scrub-item i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
}

.icc-scrub-item em {
  font-style: normal;
  color: var(--ios-label-secondary);
}

.is-timeout {
  color: var(--ios-red);
}

.icc-canvas-wrap {
  width: 100%;
  position: relative;
}

.icc-canvas-wrap canvas {
  display: block;
  width: 100%;
  touch-action: pan-y;
}
</style>
