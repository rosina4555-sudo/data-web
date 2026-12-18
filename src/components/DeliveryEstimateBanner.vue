<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { formatDateTime } from '../utils/format'

const props = defineProps({
  fetcher: { type: Function, required: true },
  scopeLabel: { type: String, default: 'This store' },
  refreshMs: { type: Number, default: 120000 },
})

const data = ref(null)
const loading = ref(true)
const lastChecked = ref(null)
let timer = null

const load = async () => {
  try {
    const res = await props.fetcher()
    data.value = res?.data ?? null
    lastChecked.value = new Date().toISOString()
  } catch {
    // Keep the last known value visible; this strip is informational.
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await load()
  timer = setInterval(load, props.refreshMs)
})

onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
})

const hasDelivery = computed(() => !!(data.value?.placed_at && data.value?.delivered_at))

const durationLabel = computed(() => {
  const secs = Number(data.value?.delivery_seconds)
  if (!Number.isFinite(secs) || secs < 0) return '—'
  if (secs < 60) return `${Math.max(1, Math.round(secs))} sec`
  const mins = Math.round(secs / 60)
  if (mins < 60) return `${mins} min`
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return rem ? `${hrs} hr ${rem} min` : `${hrs} hr`
})

const estimateLabel = computed(() => {
  const mins = Number(data.value?.estimated_minutes)
  if (!Number.isFinite(mins) || mins <= 0) return durationLabel.value
  if (mins === 1) return 'about 1 minute'
  if (mins < 60) return `about ${mins} minutes`
  const hrs = Math.floor(mins / 60)
  const rem = mins % 60
  return rem ? `about ${hrs} hr ${rem} min` : `about ${hrs} hr`
})

const statusLabel = computed(() => {
  if (loading.value && !data.value) return 'Checking recent orders…'
  if (!hasDelivery.value) return 'No completed orders yet'
  return estimateLabel.value
})

const placedLabel = computed(() => (data.value?.placed_at ? formatDateTime(data.value.placed_at) : '—'))
const deliveredLabel = computed(() => (data.value?.delivered_at ? formatDateTime(data.value.delivered_at) : '—'))
const checkedLabel = computed(() => (lastChecked.value ? formatDateTime(lastChecked.value) : '—'))
</script>

<template>
  <!-- Delivery estimate notice: dark green panel with gold mark, sits above the hero. Tap for last order times. -->
  <details class="group relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#09261a] via-[#0d3d2a] to-brand text-white shadow-[0_10px_24px_-14px_rgba(11,46,32,0.7)]">
    <span
      class="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(115deg,transparent_0,transparent_10px,rgba(255,255,255,0.05)_10px,rgba(255,255,255,0.05)_11px)]"
      aria-hidden="true"
    ></span>
    <span class="pointer-events-none absolute inset-y-0 left-0 w-1 bg-accent" aria-hidden="true"></span>

    <summary class="relative flex cursor-pointer list-none items-center gap-2.5 py-2.5 pr-3 pl-4 select-none sm:gap-3 sm:py-3 sm:pr-4 sm:pl-5 [&::-webkit-details-marker]:hidden">
      <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent text-[#0b2e20] shadow-[0_4px_10px_-4px_rgba(0,0,0,0.5)] sm:h-10 sm:w-10">
        <svg class="h-4.5 w-4.5 sm:h-5 sm:w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      </span>

      <span class="min-w-0 flex-1">
        <span class="block text-[9px] leading-none font-bold tracking-[0.18em] text-accent uppercase sm:text-[10px]">Estimated delivery</span>
        <span class="font-heading mt-1 block truncate text-sm leading-tight font-bold text-white sm:text-base">
          {{ statusLabel }}
        </span>
      </span>

      <span class="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-accent/40 bg-accent/15 px-2 py-0.5 text-[9px] font-bold tracking-wide text-white uppercase sm:text-[10px]">
        <span class="text-[11px] leading-none" aria-hidden="true">🔥</span>
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-300"></span>
        Live
      </span>
      <svg class="h-4 w-4 shrink-0 text-white/70 transition-transform duration-200 group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>

    <div class="relative border-t border-white/10 bg-black/25 px-4 py-2.5 text-[11px] leading-relaxed sm:px-5 sm:py-3">
      <p class="text-white/70">
        Based on the most recently completed order for
        <span class="font-semibold text-white">{{ scopeLabel }}</span>.
      </p>
      <dl class="mt-2 grid grid-cols-2 gap-3">
        <div class="rounded-xl bg-white/5 px-2.5 py-2">
          <dt class="text-[9px] font-bold tracking-widest text-accent/90 uppercase">Last placed</dt>
          <dd class="mt-0.5 text-xs font-semibold text-white">{{ hasDelivery ? placedLabel : '—' }}</dd>
        </div>
        <div class="rounded-xl bg-white/5 px-2.5 py-2">
          <dt class="text-[9px] font-bold tracking-widest text-accent/90 uppercase">Last delivered</dt>
          <dd class="mt-0.5 text-xs font-semibold text-white">{{ hasDelivery ? deliveredLabel : '—' }}</dd>
        </div>
      </dl>
      <p class="mt-2 text-[10px] text-white/50">Updates every 2 minutes · Last checked: {{ checkedLabel }}</p>
    </div>
  </details>
</template>
