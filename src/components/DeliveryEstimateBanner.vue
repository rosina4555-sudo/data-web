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
  <!-- Compact notice above the hero. One clear line; tap to see the last order times. -->
  <details class="group overflow-hidden rounded-2xl border border-brand/15 bg-surface text-left shadow-[0_6px_18px_-12px_rgba(11,46,32,0.35)]">
    <summary class="flex cursor-pointer list-none items-center gap-2.5 px-3 py-2 select-none sm:px-4 sm:py-2.5 [&::-webkit-details-marker]:hidden">
      <span class="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
        <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[9px] leading-none font-bold tracking-[0.16em] text-muted uppercase sm:text-[10px]">Estimated delivery</span>
        <span class="font-heading mt-0.5 block truncate text-sm leading-tight font-bold text-brand-dark sm:text-base">{{ statusLabel }}</span>
      </span>
      <span class="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold tracking-wide text-emerald-700 uppercase sm:text-[10px]">
        <span class="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
        Live
      </span>
      <svg class="h-4 w-4 shrink-0 text-muted transition-transform duration-200 group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </summary>

    <div class="border-t border-brand/10 bg-bg/60 px-3 py-2.5 text-[11px] leading-relaxed sm:px-4">
      <p class="text-muted">
        Based on the most recently completed order for
        <span class="font-semibold text-brand-dark">{{ scopeLabel }}</span>.
      </p>
      <dl class="mt-2 grid grid-cols-2 gap-3">
        <div>
          <dt class="text-[9px] font-bold tracking-widest text-muted/70 uppercase">Last placed</dt>
          <dd class="mt-0.5 text-xs font-semibold text-ink">{{ hasDelivery ? placedLabel : '—' }}</dd>
        </div>
        <div>
          <dt class="text-[9px] font-bold tracking-widest text-muted/70 uppercase">Last delivered</dt>
          <dd class="mt-0.5 text-xs font-semibold text-ink">{{ hasDelivery ? deliveredLabel : '—' }}</dd>
        </div>
      </dl>
      <p class="mt-2 text-[10px] text-muted/70">Updates every 2 minutes · Last checked: {{ checkedLabel }}</p>
    </div>
  </details>
</template>
