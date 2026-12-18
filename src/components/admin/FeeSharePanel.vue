<script setup>
import { computed, onActivated, onMounted, ref } from 'vue'
import { adminApi } from '../../services/api'
import { toast } from '../../services/toast'
import { currency, formatDateTime } from '../../utils/format'
import KpiCard from './KpiCard.vue'

const data = ref(null)
const loading = ref(false)
const error = ref('')
const acting = ref(false)
const manualAmount = ref('')

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const response = await adminApi.getPaystackFeeShare({ limit: 20 })
    data.value = response?.data ?? null
  } catch (err) {
    error.value = err?.message || 'Could not load the fee share status.'
    toast(error.value, 'error')
  } finally {
    loading.value = false
  }
}

onMounted(load)
onActivated(load)

const minor = (value) => currency(Number(value || 0) / 100)
const maxManualMinor = computed(() => Number(data.value?.max_manual_minor || 0))
const maxManualLabel = computed(() => minor(maxManualMinor.value))
const paused = computed(() => !!config.value.paused)

const doAction = async (fn, ok) => {
  acting.value = true
  try {
    const res = await fn()
    data.value = res?.overview?.data ?? res?.data ?? data.value
    if (ok) toast(ok, 'success')
    return res
  } catch (err) {
    toast(err?.message || 'Action failed.', 'error')
  } finally {
    acting.value = false
  }
}

const togglePause = () => doAction(
  () => paused.value ? adminApi.resumePaystackFeeShare() : adminApi.pausePaystackFeeShare(),
  paused.value ? 'Auto transfers resumed.' : 'Auto transfers paused.'
)

const verifyNow = () => doAction(() => adminApi.verifyPaystackFeeShare(), 'Stale transfers checked.')

const sendManual = async () => {
  const amountMinor = Math.round(Number(manualAmount.value || 0) * 100)
  if (!Number.isFinite(amountMinor) || amountMinor < 100) {
    toast('Enter at least GHS 1.00.', 'error')
    return
  }
  if (amountMinor > maxManualMinor.value) {
    toast(`Max allowed now is ${maxManualLabel.value}.`, 'error')
    return
  }
  const res = await doAction(() => adminApi.transferPaystackFeeShare(amountMinor), null)
  const state = res?.data?.state
  if (state === 'sent' || state === 'paid' || state === 'processing') {
    toast(`Manual transfer ${state}: ${minor(amountMinor)}.`, 'success')
    manualAmount.value = ''
  } else if (state) {
    toast(`Transfer ${state}: ${res?.data?.reason || 'no action'}.`, 'error')
  }
}
const config = computed(() => data.value?.config ?? {})
const shareTotals = computed(() => data.value?.shares ?? {})
const transferTotals = computed(() => data.value?.transfers ?? {})
const recentTransfers = computed(() => data.value?.recent_transfers ?? [])
const recentShares = computed(() => data.value?.recent_shares ?? [])
const staleTransfers = computed(() => data.value?.stale_transfers ?? [])
const recipient = computed(() => {
  const value = config.value
  const parts = [value.recipient_name, value.recipient_number].filter(Boolean)
  return parts.length ? parts.join(' · ') : 'Not configured'
})
const statusLabel = (status) => String(status || 'unknown').replace(/_/g, ' ')
const statusClass = (status) => ({
  paid: 'bg-emerald-50 text-emerald-700',
  transferred: 'bg-emerald-50 text-emerald-700',
  processing: 'bg-amber-50 text-amber-700',
  reserved: 'bg-amber-50 text-amber-700',
  pending: 'bg-blue-50 text-blue-700',
  failed: 'bg-red-50 text-red-600',
  skipped: 'bg-slate-100 text-slate-600',
}[status] || 'bg-slate-100 text-slate-600')
</script>

<template>
  <div class="space-y-5">
    <div class="clay flex flex-col gap-3 rounded-3xl bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Paystack fees</p>
        <h1 class="font-heading text-xl font-bold tracking-tight text-brand-dark sm:text-2xl">Fee share control room</h1>
        <p class="mt-1 text-sm text-muted">
          Customer-paid Paystack fees are pooled here and sent to MoMo once the business day closes.
        </p>
      </div>
      <div class="flex shrink-0 flex-wrap items-center gap-2">
        <span
          class="rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase"
          :class="config.transfers_enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'"
        >
          {{ config.transfers_enabled ? 'Transfers on' : 'Transfers off' }}
        </span>
        <span
          class="rounded-full px-3 py-1 text-[11px] font-extrabold tracking-wide uppercase"
          :class="paused ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'"
        >
          {{ paused ? 'Auto paused' : 'Auto active' }}
        </span>
        <button
          type="button"
          class="clay-btn rounded-xl px-4 py-2 text-xs font-extrabold text-brand-dark disabled:opacity-50"
          :disabled="loading || acting"
          @click="togglePause"
        >
          {{ paused ? 'Start auto' : 'Pause auto' }}
        </button>
        <button
          type="button"
          class="clay-btn rounded-xl px-4 py-2 text-xs font-extrabold text-brand-dark disabled:opacity-50"
          :disabled="loading || acting"
          @click="verifyNow"
        >
          Verify now
        </button>
        <button
          type="button"
          class="clay-btn rounded-xl px-4 py-2 text-xs font-extrabold text-brand-dark disabled:opacity-50"
          :disabled="loading"
          @click="load"
        >
          {{ loading ? 'Refreshing…' : 'Refresh' }}
        </button>
      </div>
    </div>

    <div v-if="loading && !data" class="clay flex justify-center rounded-3xl bg-surface p-12">
      <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
    </div>

    <div v-else-if="error && !data" class="clay rounded-3xl bg-surface p-6">
      <p class="text-sm font-semibold text-red-600">{{ error }}</p>
      <button type="button" class="mt-3 rounded-xl bg-red-50 px-4 py-2 text-xs font-bold text-red-600" @click="load">Retry</button>
    </div>

    <template v-else-if="data">
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Owed now" :value="minor(data.pending_minor)" />
        <KpiCard label="Reserved (processing)" :value="minor(data.reserved_minor)" />
        <KpiCard label="Sent total" :value="minor(data.transferred_minor)" />
        <KpiCard label="Paystack balance" :value="data.balance_minor === null ? '—' : minor(data.balance_minor)" />
        <KpiCard label="Next transfer" :value="minor(data.next_send_minor)" />
        <KpiCard label="Today's fees" :value="minor(data.today_pending_minor)" />
        <KpiCard label="Target chunk" :value="minor(data.target_minor || data.next_send_minor)" />
        <KpiCard label="Failed" :value="transferTotals.failed?.count || 0" />
      </div>

      <div v-if="data.warning || data.balance_error || staleTransfers.length" class="clay-sm rounded-2xl bg-amber-50/70 p-4 text-sm text-amber-900">
        <p v-if="data.warning" class="font-semibold">{{ data.warning }}</p>
        <p v-if="data.balance_error" class="mt-1 font-semibold">Balance check: {{ data.balance_error }}</p>
        <p v-if="staleTransfers.length" class="mt-1">
          {{ staleTransfers.length }} transfer{{ staleTransfers.length === 1 ? '' : 's' }} have been processing for over a day.
        </p>
        <p v-if="data.oldest_pending_day" class="mt-1">Oldest recorded fee day: {{ data.oldest_pending_day }} ({{ data.pending_age_days || 0 }} day{{ (data.pending_age_days || 0) === 1 ? '' : 's' }} ago).</p>
      </div>

      <div class="clay rounded-3xl bg-surface p-5">
        <div class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Manual transfer</h2>
            <p class="mt-1 text-sm text-muted">Send a specific amount now. Max allowed: <span class="font-semibold text-ink">{{ maxManualLabel }}</span>.</p>
          </div>
          <div class="flex items-center gap-2">
            <label class="text-[10px] font-bold tracking-widest text-muted uppercase">GHS</label>
            <input
              v-model="manualAmount"
              type="number"
              min="1"
              step="1"
              :max="Math.floor(maxManualMinor/100)"
              placeholder="Amount"
              class="clay-well w-32 rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-ink outline-none"
            />
            <button
              type="button"
              class="clay-btn rounded-xl px-4 py-2 text-xs font-extrabold text-brand-dark disabled:opacity-50"
              :disabled="acting || loading || maxManualMinor < 100"
              @click="sendManual"
            >
              {{ acting ? 'Sending…' : 'Send now' }}
            </button>
          </div>
        </div>
        <p class="mt-3 text-xs text-muted">Whole cedis only. Manual send works even when auto is paused. It fails if amount is below GHS 1.00, above owed, or above Paystack balance.</p>
      </div>

      <div class="clay rounded-3xl bg-surface p-5">
        <h2 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Transfer setup</h2>
        <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Recipient</p>
            <p class="mt-1 text-sm font-bold text-ink">{{ recipient }}</p>
          </div>
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Fee / buffer</p>
            <p class="mt-1 text-sm font-bold text-ink">{{ config.fee_pct }}% · {{ minor(config.buffer_minor) }} held back</p>
          </div>
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Minimum transfer</p>
            <p class="mt-1 text-sm font-bold text-ink">{{ minor(config.min_transfer_minor) }}</p>
          </div>
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Day cutoff</p>
            <p class="mt-1 text-sm font-bold text-ink">{{ config.cutoff }} · {{ config.timezone }}</p>
          </div>
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Daily run</p>
            <p class="mt-1 text-sm font-bold text-ink">{{ config.run_at }} · next {{ formatDateTime(config.next_run) }}</p>
          </div>
          <div class="clay-well rounded-2xl bg-bg p-4">
            <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Share statuses</p>
            <p class="mt-1 text-sm font-bold text-ink">
              {{ shareTotals.pending?.count || 0 }} pending · {{ shareTotals.reserved?.count || 0 }} reserved · {{ shareTotals.transferred?.count || 0 }} sent
            </p>
          </div>
        </div>
      </div>

      <div class="clay rounded-3xl bg-surface p-5">
        <h2 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Recent transfers</h2>
        <div v-if="!recentTransfers.length" class="mt-4 text-sm text-muted">No transfers yet.</div>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr class="text-[10px] font-bold tracking-widest text-muted uppercase">
                <th class="pb-2">Day</th>
                <th class="pb-2">Status</th>
                <th class="pb-2">Pot</th>
                <th class="pb-2">Sent</th>
                <th class="pb-2">Reference</th>
                <th class="pb-2">Note</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in recentTransfers" :key="row.id" class="border-t border-brand/10">
                <td class="py-3 font-semibold text-ink">{{ row.day }}</td>
                <td class="py-3">
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase" :class="statusClass(row.status)">
                    {{ statusLabel(row.status) }}
                  </span>
                </td>
                <td class="py-3 font-semibold text-ink">{{ minor(row.amount_minor) }}</td>
                <td class="py-3 font-semibold text-brand">{{ minor(row.send_minor) }}</td>
                <td class="py-3 font-mono text-xs text-muted">{{ row.reference }}</td>
                <td class="py-3 text-xs text-muted">{{ row.failure_reason || (row.paid_at ? formatDateTime(row.paid_at) : '—') }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="clay rounded-3xl bg-surface p-5">
        <h2 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Recent fee shares</h2>
        <div v-if="!recentShares.length" class="mt-4 text-sm text-muted">No fee shares recorded yet.</div>
        <div v-else class="mt-4 overflow-x-auto">
          <table class="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr class="text-[10px] font-bold tracking-widest text-muted uppercase">
                <th class="pb-2">Day</th>
                <th class="pb-2">Status</th>
                <th class="pb-2">Fee</th>
                <th class="pb-2">Order</th>
                <th class="pb-2">Reference</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in recentShares" :key="row.id" class="border-t border-brand/10">
                <td class="py-3 font-semibold text-ink">{{ row.day }}</td>
                <td class="py-3">
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase" :class="statusClass(row.status)">
                    {{ statusLabel(row.status) }}
                  </span>
                </td>
                <td class="py-3 font-semibold text-brand">{{ minor(row.fee_minor) }}</td>
                <td class="py-3 text-muted">#{{ row.order_id }}</td>
                <td class="py-3 font-mono text-xs text-muted">{{ row.reference }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
