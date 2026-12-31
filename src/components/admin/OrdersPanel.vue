<script setup>
import { ref, computed, onMounted } from 'vue'
import { adminApi, getToken } from '../../services/api'
import { currency, formatDateTime } from '../../utils/format'
import { toast } from '../../services/toast'
import StatusPill from '../StatusPill.vue'
import Pagination from './Pagination.vue'
import OrderDetailSheet from './OrderDetailSheet.vue'

const rows = ref([])
const loading = ref(true)
const loadError = ref('')
const meta = ref({ current_page: 1, last_page: 1, total: 0 })

const providers = ref([])
const filters = ref({ status: '', phone: '', ref: '', provider_id: '', source: '', batch_code: '', from: '', to: '' })
const activeDetail = ref(null)

const STATUSES = ['PENDING_PAYMENT', 'PAID', 'SUBMITTED', 'SUCCESS', 'FAILED', 'SUPERVISED', 'REFUNDED', 'EXPIRED']
const BATCHABLE = ['PAID', 'FAILED', 'SUPERVISED', 'SUBMITTED']
const BATCH_STATUSES = ['SUCCESS', 'FAILED', 'SUBMITTED', 'SUPERVISED', 'REFUNDED']

const manualMode = ref(false)
const batches = ref([])
const batchUpdates = ref({})
const selected = ref(new Set())
const batchBusy = ref(false)

const canBatchOrder = (order) => BATCHABLE.includes(order.status)
const selectableRows = computed(() => rows.value.filter(canBatchOrder))
const selectedIds = computed(() => [...selected.value])
const allSelected = computed(() =>
  selectableRows.value.length > 0 && selectableRows.value.every((o) => selected.value.has(o.id)),
)

const toggleSelect = (id) => {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  selected.value = next
}

const toggleAll = () => {
  const next = new Set(selected.value)
  if (allSelected.value) selectableRows.value.forEach((o) => next.delete(o.id))
  else selectableRows.value.forEach((o) => next.add(o.id))
  selected.value = next
}

const clearSelection = () => {
  selected.value = new Set()
}

const loadFulfillmentMode = async () => {
  try {
    const res = await adminApi.getFulfillmentMode()
    const data = res.data || res
    manualMode.value = !!data?.enabled
  } catch {
    manualMode.value = false
  }
  if (manualMode.value) {
    await loadBatches()
  } else {
    batches.value = []
    batchUpdates.value = {}
    clearSelection()
  }
}

const loadBatches = async () => {
  if (!manualMode.value) return
  try {
    const res = await adminApi.getOrderBatches({ per_page: 20 })
    const list = Array.isArray(res.data) ? res.data : []
    batches.value = list
    const next = {}
    for (const b of list) {
      next[b.code] = batchUpdates.value[b.code] || { status: 'SUCCESS', note: '' }
    }
    batchUpdates.value = next
  } catch {
    batches.value = []
  }
}

const loadCore = async () => {
  loading.value = true
  loadError.value = ''
  clearSelection()
  const params = { page: meta.value.current_page, per_page: 15 }
  for (const [k, v] of Object.entries(filters.value)) {
    if (v) params[k] = v
  }
  try {
    const res = await adminApi.getOrders(params)
    rows.value = res.data || []
    meta.value = res.meta || meta.value
  } catch (err) {
    loadError.value = err?.message || 'Failed to load orders.'
    toast(loadError.value, 'error')
  } finally {
    loading.value = false
  }
}

const applyFilters = () => {
  meta.value = { current_page: 1, last_page: 1, total: 0 }
  loadCore()
}

const resetFilters = () => {
  filters.value = { status: '', phone: '', ref: '', provider_id: '', source: '', batch_code: '', from: '', to: '' }
  applyFilters()
}

const page = (p) => {
  meta.value.current_page = p
  loadCore()
}

const openDetail = (id) => (activeDetail.value = id)

const loadProviders = async () => {
  try {
    const res = await adminApi.getProviders({ per_page: 100 })
    const list = res.data || []
    if (Array.isArray(list)) providers.value = list
    else providers.value = []
  } catch {}
}

const exportCsv = async (params = {}) => {
  try {
    const token = getToken()
    const res = await fetch(adminApi.orderBatchExportUrl(params), {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
    if (!res.ok) throw new Error('Export failed.')
    const blob = await res.blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `order-batch-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  } catch (e) {
    toast(e?.message || 'Could not export CSV.', 'error')
  }
}

const createBatchFromSelected = async () => {
  if (!selectedIds.value.length) {
    toast('Select orders first.', 'error')
    return null
  }
  batchBusy.value = true
  try {
    const res = await adminApi.createOrderBatch(selectedIds.value)
    const data = res?.data || res
    const batch = data?.batch
    const skipped = data?.skipped || 0
    toast(`Batch ${batch?.code || ''} created${skipped ? ` (${skipped} skipped)` : ''}.`, 'success')
    clearSelection()
    await loadCore()
    await loadBatches()
    return batch
  } catch (e) {
    toast(e?.message || 'Could not create order batch.', 'error')
    return null
  } finally {
    batchBusy.value = false
  }
}

const batchAndExport = async () => {
  const batch = await createBatchFromSelected()
  if (batch?.code) {
    await exportCsv({ batch_code: batch.code })
  }
}

const copySelected = async () => {
  const items = rows.value.filter((o) => selected.value.has(o.id))
  if (!items.length) return toast('Select orders first.', 'error')
  const batch = await createBatchFromSelected()
  if (!batch?.code) return
  const header = ['Order Reference', 'Batch Code', 'Phone', 'Network', 'Bundle', 'Amount', 'Status', 'Provider', 'Source'].join('\t')
  const text = items
    .map((o) => [o.reference, batch.code, o.phone, o.network || '', o.package || '', o.amount, o.status, o.provider || '', o.source || ''].join('\t'))
    .join('\n')
  try {
    await navigator.clipboard.writeText(header + '\n' + text)
    toast(`${items.length} order(s) copied with batch ${batch.code}.`, 'success')
  } catch {
    toast('Batch created, but copying to the clipboard failed.', 'error')
  }
}

const viewBatch = (code) => {
  filters.value.batch_code = code
  applyFilters()
}

const updateBatch = async (batch) => {
  const form = batchUpdates.value[batch.code]
  if (!form?.status || batchBusy.value) return
  batchBusy.value = true
  try {
    const res = await adminApi.updateOrderBatchStatus(batch.code, form.status, form.note || '')
    const data = res?.data || res
    const skipped = data?.skipped?.length || 0
    toast(`Batch ${batch.code}: ${data?.updated || 0} updated${skipped ? `, ${skipped} skipped` : ''}.`, 'success')
    await loadBatches()
    await loadCore()
  } catch (e) {
    toast(e?.message || 'Could not update batch status.', 'error')
  } finally {
    batchBusy.value = false
  }
}

onMounted(async () => {
  loadProviders()
  await loadFulfillmentMode()
  loadCore()
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Orders</h1>
        <p class="text-xs font-medium text-muted">{{ meta.total }} total</p>
      </div>
      <button
        type="button"
        class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10"
        @click="loadCore()"
      >
        ↻ Reload
      </button>
    </div>

    <div
      v-if="manualMode"
      class="clay rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs font-semibold text-amber-900"
    >
      Manual mode is on — provider fulfillment is off. Select orders to create a batch, fulfill them outside the
      platform, then update the batch status here when done.
    </div>

    <!-- Filters -->
    <div class="clay flex flex-wrap items-end gap-2.5 rounded-2xl bg-surface p-3.5 sm:p-4">
      <label class="min-w-[9rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Status</span>
        <select v-model="filters.status" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none">
          <option value="">All</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <label class="min-w-[8rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Phone</span>
        <input v-model="filters.phone" type="tel" placeholder="024…" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none placeholder:text-muted/40" />
      </label>
      <label class="min-w-[9rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Reference</span>
        <input v-model="filters.ref" type="text" placeholder="TB-…" class="clay-well w-full rounded-xl bg-bg px-3 py-2 font-mono text-xs font-medium text-brand-dark outline-none placeholder:text-muted/40" />
      </label>
      <label class="min-w-[8rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Provider</span>
        <select v-model="filters.provider_id" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none">
          <option value="">All</option>
          <option v-for="p in providers" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select>
      </label>
      <label class="min-w-[7rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Source</span>
        <select v-model="filters.source" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none">
          <option value="">All</option>
          <option value="platform">Main platform</option>
          <option value="store">Store</option>
          <option value="partner">Partner/API</option>
        </select>
      </label>
      <label v-if="manualMode" class="min-w-[9rem] flex-1">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Batch code</span>
        <input v-model="filters.batch_code" type="text" placeholder="ORD-…" class="clay-well w-full rounded-xl bg-bg px-3 py-2 font-mono text-xs font-medium text-brand-dark outline-none placeholder:text-muted/40" />
      </label>
      <label class="w-[7.5rem]">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">From</span>
        <input v-model="filters.from" type="date" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none" />
      </label>
      <label class="w-[7.5rem]">
        <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">To</span>
        <input v-model="filters.to" type="date" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none" />
      </label>
      <div class="flex gap-2">
        <button type="button" class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2 text-xs font-extrabold text-white transition" @click="applyFilters">Apply</button>
        <button type="button" class="clay-btn-light rounded-xl bg-surface px-3 py-2 text-xs font-bold text-muted transition hover:text-brand" @click="resetFilters">Reset</button>
      </div>
    </div>

    <!-- Manual batch actions -->
    <div v-if="manualMode" class="clay flex flex-wrap items-center gap-2 rounded-2xl bg-surface p-3.5 sm:p-4">
      <span class="mr-1 text-xs font-bold text-brand-dark">{{ selectedIds.length }} selected</span>
      <button
        type="button"
        class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-3.5 py-2 text-xs font-extrabold text-white transition disabled:opacity-40"
        :disabled="!selectedIds.length || batchBusy"
        @click="batchAndExport"
      >
        Batch &amp; export CSV
      </button>
      <button
        type="button"
        class="clay-btn-light rounded-xl bg-surface px-3.5 py-2 text-xs font-extrabold text-brand transition disabled:opacity-40"
        :disabled="!selectedIds.length || batchBusy"
        @click="copySelected"
      >
        Batch &amp; copy
      </button>
      <button
        v-if="selectedIds.length"
        type="button"
        class="rounded-xl px-3 py-2 text-xs font-bold text-muted transition hover:text-brand"
        @click="clearSelection"
      >
        Clear
      </button>
      <span class="ml-auto text-[11px] font-medium text-muted">Only PAID, FAILED, SUPERVISED or SUBMITTED orders can be batched.</span>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-20">
      <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
    </div>

    <div v-else-if="loadError" class="clay flex items-center justify-center gap-3 rounded-3xl bg-surface py-10 text-center">
      <p class="text-sm font-semibold text-red-600">{{ loadError }}</p>
      <button type="button" class="rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 transition hover:bg-red-100" @click="loadCore">Retry</button>
    </div>

    <template v-else>
      <div v-if="!rows.length" class="clay rounded-3xl bg-surface py-14 text-center">
        <p class="font-heading text-base font-bold text-brand-dark/70">No orders match</p>
        <p class="mt-1 text-sm text-muted">Try widening your filters.</p>
      </div>

      <!-- Desktop table -->
      <div v-if="rows.length" class="clay hidden overflow-hidden rounded-3xl bg-surface lg:block">
        <table class="w-full text-left text-xs">
          <thead>
            <tr class="border-b border-brand/10 bg-bg/60 text-[10px] font-extrabold tracking-widest text-muted uppercase">
              <th v-if="manualMode" class="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  :checked="allSelected"
                  :disabled="!selectableRows.length"
                  aria-label="Select all batchable orders"
                  @change="toggleAll"
                />
              </th>
              <th class="px-4 py-3">Reference</th>
              <th v-if="manualMode" class="px-4 py-3">Batch</th>
              <th class="px-4 py-3">Bundle</th>
              <th class="px-4 py-3">Network</th>
              <th class="px-4 py-3">Phone</th>
              <th class="px-4 py-3">Source</th>
              <th class="px-4 py-3">Provider</th>
              <th class="px-4 py-3 text-right">Amount</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3">Created</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="o in rows" :key="o.id" class="border-b border-brand/5 transition hover:bg-brand-soft/40">
              <td v-if="manualMode" class="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  :checked="selected.has(o.id)"
                  :disabled="!canBatchOrder(o)"
                  :aria-label="`Select order ${o.reference}`"
                  @change="toggleSelect(o.id)"
                />
              </td>
              <td class="px-4 py-3">
                <button type="button" class="font-mono font-bold text-brand hover:underline" @click="openDetail(o.id)">{{ o.reference }}</button>
              </td>
              <td v-if="manualMode" class="px-4 py-3">
                <button
                  v-if="o.batch_code"
                  type="button"
                  class="font-mono text-[11px] font-bold text-brand hover:underline"
                  @click="viewBatch(o.batch_code)"
                >{{ o.batch_code }}</button>
                <span v-else class="text-muted">—</span>
              </td>
              <td class="px-4 py-3 font-semibold text-brand-dark">{{ o.package }}</td>
              <td class="px-4 py-3"><span class="rounded bg-brand-soft px-1.5 py-0.5 font-extrabold text-brand">{{ o.network || '—' }}</span></td>
              <td class="px-4 py-3 font-medium text-brand-dark/70">{{ o.phone }}</td>
              <td class="px-4 py-3">
                <div v-if="o.store" class="min-w-0">
                  <span class="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700">Store</span>
                  <p class="mt-0.5 truncate text-[11px] font-semibold text-brand-dark/80">{{ o.store.name }}</p>
                </div>
                <div v-else-if="o.source === 'partner' || o.tenant" class="min-w-0">
                  <span class="inline-flex rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700">Partner</span>
                  <p v-if="o.tenant" class="mt-0.5 truncate text-[11px] font-semibold text-brand-dark/80">{{ o.tenant.name }}</p>
                </div>
                <span v-else class="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">Main</span>
              </td>
              <td class="px-4 py-3 text-muted">{{ o.provider || '—' }}</td>
              <td class="px-4 py-3 text-right font-heading font-black text-brand">{{ currency(o.amount) }}</td>
              <td class="px-4 py-3"><StatusPill :status="o.status" small /></td>
              <td class="px-4 py-3 text-muted">{{ formatDateTime(o.created_at) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Mobile cards -->
      <ul v-if="rows.length" class="space-y-3 lg:hidden">
        <li v-for="o in rows" :key="o.id" class="clay rounded-3xl bg-surface p-4">
          <div class="flex items-start gap-3">
            <input
              v-if="manualMode"
              type="checkbox"
              class="mt-1"
              :checked="selected.has(o.id)"
              :disabled="!canBatchOrder(o)"
              :aria-label="`Select order ${o.reference}`"
              @change="toggleSelect(o.id)"
            />
            <button type="button" class="flex min-w-0 flex-1 items-start justify-between gap-2 text-left" @click="openDetail(o.id)">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-mono text-[11px] font-bold text-brand">{{ o.reference }}</p>
                  <span class="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-extrabold text-brand">{{ o.network || '—' }}</span>
                  <span
                    v-if="o.store"
                    class="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700"
                  >{{ o.store.name }}</span>
                  <span
                    v-else-if="o.source === 'partner' || o.tenant"
                    class="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700"
                  >Partner{{ o.tenant ? ' · ' + o.tenant.name : '' }}</span>
                  <span v-else class="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Main</span>
                  <span v-if="o.batch_code" class="rounded-full bg-brand-soft px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand">{{ o.batch_code }}</span>
                </div>
                <p class="mt-1 truncate font-heading text-sm font-bold text-brand-dark">{{ o.package }}</p>
                <p class="mt-0.5 text-xs text-muted">{{ o.phone }} · {{ o.provider || '—' }}</p>
              </div>
              <div class="flex shrink-0 flex-col items-end gap-1.5">
                <span class="font-heading text-base font-black text-brand">{{ currency(o.amount) }}</span>
                <StatusPill :status="o.status" small />
              </div>
            </button>
          </div>
        </li>
      </ul>

      <Pagination :page="meta.current_page" :total-pages="meta.last_page" :total="meta.total" @update:page="page" />

      <!-- Manual batches (Manual mode only) -->
      <div v-if="manualMode" class="clay rounded-3xl bg-surface p-4">
        <div class="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 class="font-heading text-sm font-bold text-brand-dark">Manual batches</h2>
            <p class="text-[11px] font-medium text-muted">Create batches above, then update each batch's status together.</p>
          </div>
          <button type="button" class="rounded-xl bg-brand-soft px-3 py-1.5 text-[11px] font-bold text-brand transition hover:bg-brand/10" @click="loadBatches">
            ↻ Batches
          </button>
        </div>

        <p v-if="!batches.length" class="rounded-2xl bg-bg px-3.5 py-4 text-center text-xs font-medium text-muted">
          No manual batches yet. Select orders above to create one.
        </p>

        <div v-else class="space-y-2.5">
          <div v-for="b in batches" :key="b.id" class="clay-well rounded-2xl bg-bg p-3.5">
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <p class="font-mono text-xs font-bold text-brand">{{ b.code }}</p>
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-bold" :class="b.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'">{{ b.status }}</span>
                  <span class="text-[11px] font-semibold text-muted">{{ b.item_count }} order(s)</span>
                </div>
                <p class="mt-1 text-[11px] font-medium text-muted">
                  {{ b.created_by || 'admin' }} · {{ formatDateTime(b.created_at) }}
                  <template v-if="b.note"> · {{ b.note }}</template>
                </p>
              </div>
              <div class="flex flex-wrap gap-2">
                <button type="button" class="rounded-xl bg-surface px-3 py-1.5 text-[11px] font-bold text-brand transition hover:bg-brand-soft" @click="exportCsv({ batch_code: b.code })">
                  Export CSV
                </button>
                <button type="button" class="rounded-xl bg-surface px-3 py-1.5 text-[11px] font-bold text-brand transition hover:bg-brand-soft" @click="viewBatch(b.code)">
                  View orders
                </button>
              </div>
            </div>

            <div v-if="batchUpdates[b.code]" class="mt-2.5 flex flex-wrap items-center gap-2">
              <select v-model="batchUpdates[b.code].status" class="clay-well rounded-xl bg-surface px-3 py-2 text-xs font-semibold text-brand-dark outline-none">
                <option v-for="s in BATCH_STATUSES" :key="s" :value="s">{{ s }}</option>
              </select>
              <input
                v-model="batchUpdates[b.code].note"
                type="text"
                placeholder="Note (optional)"
                class="clay-well min-w-[10rem] flex-1 rounded-xl bg-surface px-3 py-2 text-xs font-medium text-brand-dark outline-none placeholder:text-muted/40"
              />
              <button
                type="button"
                class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-3.5 py-2 text-xs font-extrabold text-white transition disabled:opacity-40"
                :disabled="batchBusy"
                @click="updateBatch(b)"
              >
                Update batch status
              </button>
            </div>
          </div>
        </div>
      </div>
    </template>

    <OrderDetailSheet
      v-if="activeDetail"
      :order-id="activeDetail"
      :manual-mode="manualMode"
      @close="activeDetail = null"
      @updated="loadCore"
    />
  </div>
</template>
