<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '../../services/api'
import { currency } from '../../utils/format'
import { toast } from '../../services/toast'

const dayInput = (d) => d.toISOString().slice(0, 10)
const today = dayInput(new Date())

const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'week', label: '7 days' },
  { id: 'month', label: '30 days' },
  { id: 'all', label: 'All time' },
]

const SOURCES = [
  { id: 'all', label: 'All sources' },
  { id: 'main', label: 'Main' },
  { id: 'storefront', label: 'Storefront' },
  { id: 'partner', label: 'Partner' },
]

const SOURCE_LABELS = { main: 'Main', storefront: 'Storefront', partner: 'Partner' }

const preset = ref('today')
const from = ref(today)
const to = ref(today)
const source = ref('all')
const loading = ref(true)
const error = ref('')
const data = ref({
  period: null,
  totals: { revenue: '0.00', cost: '0.00', profit: '0.00', sales: 0 },
  by_source: [],
  by_provider: [],
})

const rangeParams = () =>
  preset.value === 'all'
    ? { from: 'all', to: today, source: source.value }
    : { from: from.value, to: to.value, source: source.value }

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const res = await adminApi.getProfit(rangeParams())
    const payload = res.data || res
    data.value = {
      period: payload.period || null,
      totals: payload.totals || { revenue: '0.00', cost: '0.00', profit: '0.00', sales: 0 },
      by_source: payload.by_source || [],
      by_provider: payload.by_provider || [],
    }
  } catch (err) {
    error.value = err?.message || 'Could not load profit.'
  } finally {
    loading.value = false
  }
}

const applyPreset = (id) => {
  preset.value = id
  const now = new Date()
  if (id === 'today') {
    from.value = today
    to.value = today
  } else if (id === 'yesterday') {
    const y = dayInput(new Date(now.getTime() - 864e5))
    from.value = y
    to.value = y
  } else if (id === 'week') {
    from.value = dayInput(new Date(now.getTime() - 6 * 864e5))
    to.value = today
  } else if (id === 'month') {
    from.value = dayInput(new Date(now.getTime() - 29 * 864e5))
    to.value = today
  }
  load()
}

const applyCustom = () => {
  if (!from.value || !to.value) return
  if (from.value > to.value) {
    toast('From date cannot be after the to date.', 'error')
    const p = data.value.period
    if (p) {
      from.value = p.from
      to.value = p.to
    }
    return
  }
  const span = Math.round((new Date(to.value) - new Date(from.value)) / 864e5) + 1
  if (span > 366) {
    toast('Pick a range up to 366 days, or use All time.', 'error')
    return
  }
  preset.value = null
  load()
}

const setSource = (id) => {
  source.value = id
  load()
}

const margin = (row) => {
  const rev = Number(row.revenue || 0)
  if (!rev) return '—'
  return ((Number(row.profit || 0) / rev) * 100).toFixed(1) + '%'
}

const totals = computed(() => data.value.totals || {})
const providers = computed(() => data.value.by_provider || [])

onMounted(load)
</script>

<template>
  <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="font-heading text-sm font-bold text-brand-dark">Profit calculator</h2>
        <p class="mt-0.5 text-[11px] font-medium text-muted">
          Profit is counted on payment, not on delivery. Provider cost comes from each order's provider price.
        </p>
        <p v-if="data.period" class="mt-0.5 text-[11px] font-medium text-muted">
          {{ data.period.from }} → {{ data.period.to }}
        </p>
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="clay-sm flex flex-wrap gap-1 rounded-xl bg-surface p-1">
          <button
            v-for="p in PRESETS"
            :key="p.id"
            type="button"
            class="whitespace-nowrap rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition"
            :class="preset === p.id ? 'bg-gradient-to-r from-brand to-brand-dark text-white shadow-sm' : 'text-muted hover:text-brand'"
            @click="applyPreset(p.id)"
          >
            {{ p.label }}
          </button>
        </div>
        <div class="flex items-end gap-2">
          <label class="block">
            <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">From</span>
            <input
              v-model="from"
              type="date"
              class="clay-well rounded-xl bg-bg px-2.5 py-1.5 text-xs outline-none"
              @change="applyCustom"
            />
          </label>
          <label class="block">
            <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">To</span>
            <input
              v-model="to"
              type="date"
              class="clay-well rounded-xl bg-bg px-2.5 py-1.5 text-xs outline-none"
              @change="applyCustom"
            />
          </label>
        </div>
      </div>
    </div>

    <div class="mt-3 flex flex-wrap items-center gap-1.5">
      <span class="mr-1 text-[10px] font-bold tracking-widest text-muted uppercase">Source</span>
      <button
        v-for="s in SOURCES"
        :key="s.id"
        type="button"
        class="rounded-lg px-3 py-1.5 text-[11px] font-bold transition"
        :class="source === s.id ? 'bg-brand text-white shadow-sm' : 'bg-brand-soft text-brand hover:bg-brand/15'"
        @click="setSource(s.id)"
      >
        {{ s.label }}
      </button>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-10">
      <div class="h-7 w-7 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
    </div>
    <div v-else-if="error" class="mt-4 flex items-center justify-center gap-3 py-6">
      <p class="text-xs font-semibold text-red-600">{{ error }}</p>
      <button type="button" class="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100" @click="load">Retry</button>
    </div>
    <template v-else>
      <div class="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="rounded-2xl bg-emerald-50/70 p-3.5">
          <p class="text-[10px] font-bold tracking-widest text-emerald-700/70 uppercase">Profit</p>
          <p class="font-heading text-xl font-black text-emerald-700 sm:text-2xl">{{ currency(totals.profit) }}</p>
          <p class="mt-0.5 text-[10px] font-medium text-emerald-700/70">{{ totals.sales || 0 }} paid sale(s)</p>
        </div>
        <div class="rounded-2xl bg-brand-soft/60 p-3.5">
          <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Revenue</p>
          <p class="font-heading text-xl font-black text-brand-dark sm:text-2xl">{{ currency(totals.revenue) }}</p>
        </div>
        <div class="rounded-2xl bg-brand-soft/60 p-3.5">
          <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Provider cost</p>
          <p class="font-heading text-xl font-black text-brand-dark sm:text-2xl">{{ currency(totals.cost) }}</p>
        </div>
        <div class="rounded-2xl bg-brand-soft/60 p-3.5">
          <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Margin</p>
          <p class="font-heading text-xl font-black text-brand-dark sm:text-2xl">{{ margin(totals) }}</p>
        </div>
      </div>

      <div class="mt-5 grid gap-4 lg:grid-cols-2">
        <div class="rounded-2xl border border-brand/10 p-3.5">
          <h3 class="font-heading mb-2.5 text-xs font-bold text-brand-dark">By source</h3>
          <table class="w-full text-left text-xs">
            <thead>
              <tr class="text-[10px] font-bold tracking-widest text-muted uppercase">
                <th class="pb-1.5">Source</th>
                <th class="pb-1.5 text-right">Sales</th>
                <th class="pb-1.5 text-right">Revenue</th>
                <th class="pb-1.5 text-right">Profit</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in data.by_source"
                :key="row.source"
                class="cursor-pointer border-t border-brand/5 transition hover:bg-brand-soft/40"
                :class="{ 'bg-brand-soft/50': source === row.source }"
                @click="setSource(source === row.source ? 'all' : row.source)"
              >
                <td class="py-2 font-bold text-brand-dark">{{ SOURCE_LABELS[row.source] || row.source }}</td>
                <td class="py-2 text-right font-medium text-muted">{{ row.sales }}</td>
                <td class="py-2 text-right font-medium text-brand-dark">{{ currency(row.revenue) }}</td>
                <td class="py-2 text-right font-black text-emerald-700">{{ currency(row.profit) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="rounded-2xl border border-brand/10 p-3.5">
          <h3 class="font-heading mb-2.5 text-xs font-bold text-brand-dark">By provider</h3>
          <ul class="space-y-2.5">
            <li v-for="p in providers" :key="p.provider_id ?? p.name" class="flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <p class="truncate text-xs font-bold text-brand-dark">{{ p.name }}</p>
                <p class="text-[10px] font-medium text-muted">
                  {{ p.sales }} sale(s) · cost {{ currency(p.cost) }} · revenue {{ currency(p.revenue) }} · {{ margin(p) }}
                </p>
              </div>
              <p class="shrink-0 text-xs font-black text-emerald-700">{{ currency(p.profit) }}</p>
            </li>
            <li v-if="!providers.length" class="py-5 text-center text-xs text-muted">No paid sales in this window.</li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>
