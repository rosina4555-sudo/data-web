<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi } from '../../services/api'
import { currency } from '../../utils/format'
import { toast } from '../../services/toast'
import KpiCard from './KpiCard.vue'
import BarChart from './BarChart.vue'
import ProfitCalculator from './ProfitCalculator.vue'

const loading = ref(true)
const dayInput = (d) => d.toISOString().slice(0, 10)

const PRESETS = [
  { id: 'today', label: 'Today' },
  { id: 'week', label: '1 week' },
  { id: 'month', label: '1 month' },
  { id: 'all', label: 'All time' },
]
const preset = ref('month')
const from = ref(dayInput(new Date(Date.now() - 29 * 864e5)))
const to = ref(dayInput(new Date()))
const overview = ref({})
const daily = ref([])
const byNetwork = ref([])
const byProvider = ref([])
const topPackages = ref([])
const balances = ref([])
const walletsLoading = ref(false)
const loadError = ref('')

// "All time" needs no client-side start date: the API resolves it to the
// first day of data, which the inputs are synced to once the response lands.
const rangeParams = () =>
  preset.value === 'all'
    ? { from: 'all', to: dayInput(new Date()) }
    : { from: from.value, to: to.value }

// Inclusive day count of the window currently shown — a hand-typed range has
// no preset label, so the charts badge reads off the dates instead.
const spanDays = computed(() => {
  if (!from.value || !to.value) return 0
  const ms = new Date(to.value) - new Date(from.value)
  return Math.round(ms / 864e5) + 1
})

const loadWallets = async () => {
  walletsLoading.value = true
  try {
    const res = await adminApi.getProviderBalances()
    balances.value = res.data?.balances || res.balances || []
  } catch {
    balances.value = []
  } finally {
    walletsLoading.value = false
  }
}

const load = async () => {
  loading.value = true
  loadError.value = ''
  const p = rangeParams()
  loadWallets()
  try {
    const [ov, dl, net, prov, top] = await Promise.all([
      adminApi.getOverview(p),
      adminApi.getDaily(p),
      adminApi.getByNetwork(p),
      adminApi.getByProvider(p),
      adminApi.getTopPackages({ ...p, limit: 6 }),
    ])
    overview.value = ov.data || ov
    daily.value = dl.data || dl
    byNetwork.value = net.data || net
    byProvider.value = prov.data || prov
    topPackages.value = top.data || top
    // All time comes back resolved to a real start date — show it in the
    // inputs so the window on screen matches the window in the data.
    if (preset.value === 'all' && overview.value.period) {
      from.value = overview.value.period.from
      to.value = overview.value.period.to
    }
  } catch (err) {
    loadError.value = err?.message || 'Failed to load analytics.'
    toast(loadError.value, 'error')
  } finally {
    loading.value = false
  }
}

const applyPreset = (id) => {
  preset.value = id
  const now = new Date()
  if (id === 'today') {
    from.value = dayInput(now)
    to.value = dayInput(now)
  } else if (id === 'week') {
    from.value = dayInput(new Date(now - 6 * 864e5))
    to.value = dayInput(now)
  } else if (id === 'month') {
    from.value = dayInput(new Date(now - 29 * 864e5))
    to.value = dayInput(now)
  }
  // 'all' sends from=all — the inputs sync from the response period.
  load()
}

// Hand-typed dates match no preset, so none stays highlighted — lighting one
// up would claim a window the inputs no longer show.
const applyCustom = () => {
  if (!from.value || !to.value) return
  // Mirror the API's rules up front so a bad pick doesn't blank the page
  // with a 422 — the last good window stays on screen instead. The inputs
  // are rewound to that window so what is on screen always matches the data.
  const reject = (msg) => {
    toast(msg, 'error')
    const p = overview.value?.period
    if (p) {
      from.value = p.from
      to.value = p.to
    }
  }
  if (from.value > to.value) {
    reject('From date cannot be after the to date.')
    return
  }
  const span = Math.round((new Date(to.value) - new Date(from.value)) / 864e5) + 1
  if (span > 366) {
    reject('Pick a range up to 366 days, or use All time.')
    return
  }
  preset.value = null
  load()
}


const ordersChart = computed(() =>
  daily.value.map((d) => ({ label: fmtLabel(d.date), value: Number(d.orders) })),
)
const gmvChart = computed(() =>
  daily.value.map((d) => ({ label: fmtLabel(d.date), value: Number(d.gmv) })),
)
const fmtLabel = (iso) => {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

const networkTotal = computed(() => byNetwork.value.reduce((s, n) => s + Number(n.gmv || 0), 0))
const networksWithPct = computed(() =>
  byNetwork.value.map((n) => ({
    ...n,
    pct: networkTotal.value ? ((Number(n.gmv) / networkTotal.value) * 100).toFixed(1) : 0,
  })),
)

const topTotal = computed(() => topPackages.value.reduce((s, t) => s + Number(t.gmv || 0), 0))
const topWithPct = computed(() =>
  topPackages.value.map((t) => ({
    ...t,
    pct: topTotal.value ? ((Number(t.gmv) / topTotal.value) * 100).toFixed(1) : 0,
    gmv: Number(t.gmv) || 0,
    orders: Number(t.orders) || 0,
  })),
)

const walletOf = (id) => balances.value.find((b) => b.id === id)
const hasWallet = computed(() => balances.value.length > 0)

// The shop switch. It is deliberately on the overview: closing the shop is the
// one control here that changes what the public sees at once, so it should not
// be buried behind a settings tab.
const siteStatus = ref(null)
const siteSaving = ref(false)
const siteLoading = ref(false)
const siteError = ref('')

const loadSiteStatus = async () => {
  siteLoading.value = true
  siteError.value = ''
  try {
    const res = await adminApi.getSiteStatus()
    siteStatus.value = res.data || res
  } catch (err) {
    // Keep the failure on screen rather than hiding the card: a stale token is
    // the usual cause, and an invisible control looks like a missing feature.
    siteStatus.value = null
    siteError.value = err?.message || 'Could not load the shop status.'
  } finally {
    siteLoading.value = false
  }
}

const toggleSite = async () => {
  if (!siteStatus.value || siteSaving.value) return

  const next = !siteStatus.value.closed
  const message = next
    ? 'Close the shop? Visitors will see the closure notice and no new orders can be placed.'
    : 'Open the shop? Customers can buy again immediately.'
  if (!window.confirm(message)) return

  siteSaving.value = true
  try {
    const res = await adminApi.setSiteStatus(next)
    siteStatus.value = res.data || res
    toast(next ? 'Shop closed.' : 'Shop opened.', 'success')
  } catch (err) {
    toast(err?.message || 'Could not change the shop status.', 'error')
  } finally {
    siteSaving.value = false
  }
}

const routingPolicy = ref(null)
const routingSaving = ref(false)
const routingLoading = ref(false)
const routingError = ref('')

const loadRoutingPolicy = async () => {
  routingLoading.value = true
  routingError.value = ''
  try {
    const res = await adminApi.getRoutingPolicy()
    routingPolicy.value = res.data || res
  } catch (err) {
    routingPolicy.value = null
    routingError.value = err?.message || 'Could not load the auto-routing switch.'
  } finally {
    routingLoading.value = false
  }
}

const toggleRouting = async () => {
  if (!routingPolicy.value || routingSaving.value) return

  const next = !routingPolicy.value.enabled
  const message = next
    ? 'Turn automatic provider fail-over back on? A failed order will move to the next provider in priority order.'
    : 'Turn automatic provider fail-over off? Orders will use only the first-priority provider and failures will go to Needs Review for manual provider selection.'
  if (!window.confirm(message)) return

  routingSaving.value = true
  try {
    const res = await adminApi.setRoutingPolicy(next)
    routingPolicy.value = res.data || res
    toast(next ? 'Auto-routing enabled.' : 'Auto-routing disabled.', 'success')
  } catch (err) {
    toast(err?.message || 'Could not change the auto-routing switch.', 'error')
  } finally {
    routingSaving.value = false
  }
}

onMounted(() => {
  load()
  loadSiteStatus()
  loadRoutingPolicy()
})

const ov = computed(() => overview.value || {})
</script>

<template>
  <div class="space-y-5">
    <!-- Shop open/close. The only control on this page that changes what the
         public sees right now, so it sits above the numbers. It renders even
         when the status call fails, so a stale session shows a retry instead
         of looking like the control was never built. -->
    <div
      class="clay flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4 sm:px-5"
      :class="siteStatus
        ? (siteStatus.closed ? 'border-amber-200 bg-amber-50/70' : 'border-emerald-200 bg-emerald-50/60')
        : (siteError ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-surface')"
    >
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base font-black"
          :class="siteStatus
            ? (siteStatus.closed ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700')
            : (siteError ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500')"
          aria-hidden="true"
        >{{ siteStatus ? (siteStatus.closed ? '✕' : '✓') : (siteError ? '!' : '…') }}</span>
        <div>
          <p
            v-if="siteStatus"
            class="font-heading text-sm font-bold"
            :class="siteStatus.closed ? 'text-amber-900' : 'text-emerald-900'"
          >
            Shop is {{ siteStatus.closed ? 'closed' : 'open' }}
          </p>
          <p v-else-if="siteError" class="font-heading text-sm font-bold text-red-700">
            Shop status unavailable
          </p>
          <p v-else class="font-heading text-sm font-bold text-slate-500">
            Checking shop status…
          </p>
          <p
            v-if="siteStatus"
            class="text-[11px] font-medium"
            :class="siteStatus.closed ? 'text-amber-700' : 'text-emerald-700'"
          >
            <template v-if="siteStatus.updated_at">
              Last changed {{ siteStatus.updated_at }}<template v-if="siteStatus.updated_by"> by {{ siteStatus.updated_by }}</template>
            </template>
            <template v-else>Using the default from this build.</template>
          </p>
          <p v-else-if="siteError" class="text-[11px] font-medium text-red-600">
            {{ siteError }} — sign out and back in, then retry.
          </p>
          <p v-else class="text-[11px] font-medium text-slate-500">
            Asking the API for the live switch.
          </p>
        </div>
      </div>
      <button
        v-if="siteStatus"
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black text-white transition disabled:opacity-60"
        :class="siteStatus.closed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-500 hover:bg-amber-600'"
        :disabled="siteSaving"
        @click="toggleSite"
      >
        {{ siteSaving ? 'Saving…' : siteStatus.closed ? 'Open shop' : 'Close shop' }}
      </button>
      <button
        v-else
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black transition disabled:opacity-60"
        :class="siteError ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-100 text-slate-500'"
        :disabled="siteLoading"
        @click="loadSiteStatus"
      >
        {{ siteLoading ? 'Checking…' : 'Retry' }}
      </button>
    </div>

    <!-- Auto-routing (fail-over) switch. Sits beside the shop switch so staff
         can stop automatic provider fallback without a deploy. -->
    <div
      class="clay flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4 sm:px-5"
      :class="routingPolicy
        ? (routingPolicy.enabled ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/70')
        : (routingError ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-surface')"
    >
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base font-black"
          :class="routingPolicy
            ? (routingPolicy.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')
            : (routingError ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500')"
          aria-hidden="true"
        >{{ routingPolicy ? (routingPolicy.enabled ? '↻' : '✕') : (routingError ? '!' : '…') }}</span>
        <div>
          <p
            v-if="routingPolicy"
            class="font-heading text-sm font-bold"
            :class="routingPolicy.enabled ? 'text-emerald-900' : 'text-amber-900'"
          >
            Auto-routing is {{ routingPolicy.enabled ? 'on' : 'off' }}
          </p>
          <p v-else-if="routingError" class="font-heading text-sm font-bold text-red-700">
            Auto-routing status unavailable
          </p>
          <p v-else class="font-heading text-sm font-bold text-slate-500">
            Checking auto-routing status…
          </p>
          <p
            v-if="routingPolicy"
            class="text-[11px] font-medium"
            :class="routingPolicy.enabled ? 'text-emerald-700' : 'text-amber-700'"
          >
            <template v-if="routingPolicy.enabled">
              Failed orders move to the next provider in priority order.
            </template>
            <template v-else>
              First-priority provider only; failures go to Needs Review.
            </template>
            <template v-if="routingPolicy.updated_at">
              <br>Last changed {{ routingPolicy.updated_at }}<template v-if="routingPolicy.updated_by"> by {{ routingPolicy.updated_by }}</template>
            </template>
          </p>
          <p v-else-if="routingError" class="text-[11px] font-medium text-red-600">
            {{ routingError }} — sign out and back in, then retry.
          </p>
          <p v-else class="text-[11px] font-medium text-slate-500">
            Asking the API for the live switch.
          </p>
        </div>
      </div>
      <button
        v-if="routingPolicy"
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black text-white transition disabled:opacity-60"
        :class="routingPolicy.enabled ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-700'"
        :disabled="routingSaving"
        @click="toggleRouting"
      >
        {{ routingSaving ? 'Saving…' : routingPolicy.enabled ? 'Turn off' : 'Turn on' }}
      </button>
      <button
        v-else
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black transition disabled:opacity-60"
        :class="routingError ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-100 text-slate-500'"
        :disabled="routingLoading"
        @click="loadRoutingPolicy"
      >
        {{ routingLoading ? 'Checking…' : 'Retry' }}
      </button>
    </div>

    <!-- Range + title -->
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Sales overview</h1>
        <p class="text-xs font-medium text-muted">{{ ov.period?.from }} → {{ ov.period?.to }}</p>
      </div>
      <div class="flex flex-wrap items-end gap-2">
        <div class="clay-sm flex gap-1 rounded-xl bg-surface p-1">
          <button
            v-for="p in PRESETS"
            :key="p.id"
            type="button"
            class="whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition"
            :class="preset === p.id ? 'bg-gradient-to-r from-brand to-brand-dark text-white shadow-sm' : 'text-muted hover:text-brand'"
            @click="applyPreset(p.id)"
          >{{ p.label }}</button>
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

    <!-- Loading -->
    <div v-if="loading" class="flex items-center justify-center py-20">
      <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
    </div>

    <div v-else-if="loadError" class="clay flex items-center justify-center gap-3 rounded-3xl bg-surface py-10 text-center">
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <button type="button" class="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-100" @click="load">Retry</button>
    </div>

    <template v-else>
      <!-- KPIs -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <KpiCard label="Revenue" :value="currency(ov.revenue)" />
        <KpiCard label="GMV (orders)" :value="currency(ov.gmv)" />
        <KpiCard label="Orders" :value="ov.orders || 0" :suffix="' · ' + (ov.success_rate ?? 0) + '% ok'" />
        <KpiCard label="Profit" :value="currency(ov.profit)" />
      </div>

      <ProfitCalculator />

      <div class="grid gap-4 lg:grid-cols-2 lg:gap-5">
        <!-- Orders/day chart -->
        <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-heading text-sm font-bold text-brand-dark">Orders per day</h2>
            <span class="rounded-full bg-brand-soft px-2 py-0.5 text-[10px] font-extrabold text-brand uppercase">{{ preset === 'all' ? 'All time' : spanDays + 'd' }}</span>
          </div>
          <BarChart :data="ordersChart" :height="'12rem'" bar-color="from-brand to-accent" />
        </div>

        <!-- Revenue/day chart -->
        <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-heading text-sm font-bold text-brand-dark">Revenue per day</h2>
            <span class="rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-extrabold text-accent-dark uppercase">₵ GHS</span>
          </div>
          <BarChart :data="gmvChart" :height="'12rem'" bar-color="from-accent to-accent-dark" :money="true" />
        </div>
      </div>

      <div class="grid gap-4 lg:grid-cols-3 lg:gap-5">
        <!-- By network -->
        <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
          <h2 class="font-heading mb-3 text-sm font-bold text-brand-dark">By network</h2>
          <ul class="space-y-3">
            <li v-for="n in networksWithPct" :key="n.code" class="flex items-center gap-3">
              <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-soft text-[10px] font-extrabold text-brand">{{ n.code }}</span>
              <div class="min-w-0 flex-1">
                <div class="flex items-baseline justify-between gap-2">
                  <p class="truncate text-xs font-bold text-brand-dark">{{ n.name }}</p>
                  <p class="text-xs font-black text-brand">{{ currency(n.gmv) }}</p>
                </div>
                <div class="mt-1 h-1.5 overflow-hidden rounded-full bg-brand/10">
                  <div class="h-full rounded-full bg-gradient-to-r from-brand to-accent" :style="{ width: n.pct + '%' }"></div>
                </div>
                <p class="mt-1 text-[10px] font-medium text-muted">{{ n.orders }} orders</p>
              </div>
            </li>
            <li v-if="!byNetwork.length" class="py-6 text-center text-xs text-muted">No paid orders in this window.</li>
          </ul>
        </div>

        <!-- Top packages -->
        <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
          <h2 class="font-heading mb-3 text-sm font-bold text-brand-dark">Top bundles</h2>
          <ul class="space-y-2.5">
            <li v-for="(t, i) in topWithPct" :key="t.package_id" class="flex items-center gap-3">
              <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-black" :class="i === 0 ? 'bg-gradient-to-r from-accent to-accent-dark text-white' : 'bg-brand-soft text-brand'">{{ i + 1 }}</span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-xs font-bold text-brand-dark">{{ t.name }}</p>
                <p class="text-[10px] font-medium text-muted">{{ t.orders }} orders</p>
              </div>
              <p class="text-xs font-black text-brand">{{ currency(t.gmv) }}</p>
            </li>
            <li v-if="!topPackages.length" class="py-6 text-center text-xs text-muted">No sales yet in this window.</li>
          </ul>
        </div>

        <!-- Providers -->
        <div class="clay rounded-3xl bg-surface p-4 sm:p-5">
          <div class="mb-3 flex items-center justify-between">
            <h2 class="font-heading text-sm font-bold text-brand-dark">Providers</h2>
            <div v-if="hasWallet" class="flex items-center gap-2">
              <span class="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">Wallet</span>
              <button
                type="button"
                class="rounded-lg px-2 py-1 text-[10px] font-bold transition"
                :class="walletsLoading ? 'text-muted' : 'text-brand hover:bg-brand-soft'"
                :disabled="walletsLoading"
                title="Refresh wallet balances"
                @click="loadWallets"
              >{{ walletsLoading ? '…' : '↻' }}</button>
            </div>
          </div>
          <ul class="space-y-3">
            <li v-for="p in byProvider" :key="p.id" class="flex items-center gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-baseline justify-between gap-2">
                  <p class="truncate text-xs font-bold text-brand-dark">{{ p.name }}</p>
                  <p class="text-xs font-black" :class="p.success_rate >= 90 ? 'text-brand' : p.success_rate >= 60 ? 'text-accent-dark' : 'text-red-500'">{{ p.success_rate }}%</p>
                </div>
                <div class="mt-1.5 flex gap-1 text-[10px] font-medium text-muted">
                  <span class="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700">{{ p.success }} ok</span>
                  <span v-if="p.failed" class="rounded bg-red-50 px-1.5 py-0.5 font-bold text-red-600">{{ p.failed }} fail</span>
                  <span v-if="p.supervised" class="rounded bg-rose-50 px-1.5 py-0.5 font-bold text-rose-600">{{ p.supervised }} review</span>
                  <span class="rounded bg-slate-100 px-1.5 py-0.5 font-bold text-slate-500">{{ p.pending }} pending</span>
                </div>
                <p v-if="walletOf(p.id)" class="mt-1 text-[10px] font-bold" :class="walletOf(p.id)?.error ? 'text-red-500' : 'text-emerald-700'">
                  Wallet {{ walletOf(p.id)?.error ? '— unavailable' : currency(walletOf(p.id)?.balance) + ' ' + (walletOf(p.id)?.currency || '') }}
                </p>
              </div>
            </li>
            <li v-if="!byProvider.length" class="py-6 text-center text-xs text-muted">No provider activity yet.</li>
          </ul>
        </div>
      </div>
    </template>
  </div>
</template>