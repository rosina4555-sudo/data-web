<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi, getToken } from '../../services/api'
import { formatDateTime } from '../../utils/format'
import { toast } from '../../services/toast'
import Pagination from './Pagination.vue'

const rows = ref([])
const loading = ref(true)
const error = ref('')
const meta = ref({ current_page: 1, last_page: 1, total: 0 })
const counts = ref({ pending: 0, processing: 0, completed: 0, cancelled: 0, total: 0 })
const batches = ref([])
const pricing = ref({ platform_price: '', store_base_price: '', partner_price: '', is_active: true, auto_submit_enabled: false, provider_fee_minor: null, provider_fee: null, price_below_provider_fee: false })
const savingPricing = ref(false)
const savingApi = ref(false)
const checkingFee = ref(false)

const filters = ref({ status: '', q: '', region: '', batch_code: '', from: '', to: '' })
const selected = ref(new Set())
const busy = ref(false)
const active = ref(null)

const STATUSES = ['pending', 'processing', 'completed', 'cancelled']
const statusLabel = (s) => ({ pending: 'Pending', processing: 'Processing', completed: 'Completed', cancelled: 'Cancelled' }[s] || s)
const statusClass = (s) => ({
  pending: 'bg-amber-50 text-amber-700',
  processing: 'bg-blue-50 text-blue-700',
  completed: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-600',
}[s] || 'bg-slate-100 text-slate-600')

const selectedIds = computed(() => [...selected.value])
const allChecked = computed(() => rows.value.length > 0 && rows.value.every((r) => selected.value.has(r.id)))

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const params = { page: meta.value.current_page, per_page: 20 }
    for (const [k, v] of Object.entries(filters.value)) if (v) params[k] = v
    const res = await adminApi.getAfaRegistrations(params)
    rows.value = res.data || []
    meta.value = res.meta || meta.value
    counts.value = res.counts || counts.value
    if (res.pricing) pricing.value = {
      platform_price: res.pricing.platform_price ?? '',
      store_base_price: res.pricing.store_base_price ?? '',
      partner_price: res.pricing.partner_price ?? '',
      is_active: !!res.pricing.is_active,
      auto_submit_enabled: !!res.pricing.auto_submit_enabled,
      provider_fee_minor: res.pricing.provider_fee_minor ?? null,
      provider_fee: res.pricing.provider_fee ?? null,
      price_below_provider_fee: !!res.pricing.price_below_provider_fee,
    }
  } catch (e) {
    error.value = e?.message || 'Could not load AFA registrations.'
  } finally {
    loading.value = false
  }
}

const loadBatches = async () => {
  try {
    const res = await adminApi.getAfaBatches({ per_page: 10 })
    batches.value = res.data || []
  } catch {}
}

const apply = () => { meta.value = { ...meta.value, current_page: 1 }; selected.value = new Set(); load() }
const reset = () => { filters.value = { status: '', q: '', region: '', batch_code: '', from: '', to: '' }; apply() }
const goPage = (p) => { meta.value = { ...meta.value, current_page: p }; load() }

const toggle = (id) => {
  const next = new Set(selected.value)
  if (next.has(id)) next.delete(id); else next.add(id)
  selected.value = next
}
const toggleAll = () => {
  if (allChecked.value) { selected.value = new Set(); return }
  selected.value = new Set(rows.value.map((r) => r.id))
}

const updateStatus = async (row, status) => {
  busy.value = true
  try {
    const res = await adminApi.updateAfaRegistration(row.id, { status })
    Object.assign(row, res.data || {})
    toast(`Registration marked ${statusLabel(status).toLowerCase()}.`, 'success')
    load(); loadBatches()
  } catch (e) {
    toast(e?.message || 'Could not update registration.', 'error')
  } finally { busy.value = false }
}

const saveNote = async (row) => {
  busy.value = true
  try {
    const res = await adminApi.updateAfaRegistration(row.id, { admin_note: row._note ?? row.admin_note ?? '' })
    Object.assign(row, res.data || {})
    row._editing = false
    toast('Note saved.', 'success')
  } catch (e) {
    toast(e?.message || 'Could not save note.', 'error')
  } finally { busy.value = false }
}

const copySelected = async () => {
  const items = rows.value.filter((r) => selected.value.has(r.id))
  if (!items.length) return toast('Select registrations first.', 'error')
  const text = items.map((r) => [r.reference, r.full_name, r.phone_number, r.ghana_card_number, r.date_of_birth || '', r.location || '', r.region || '', r.occupation || '', r.status].join('\t')).join('\n')
  const header = ['Reference','Full Name','Phone','Ghana Card','DOB','Location/Town','Region','Occupation','Status'].join('\t')
  await navigator.clipboard.writeText(header + '\n' + text)
  toast(`${items.length} registration(s) copied.`, 'success')
}

const exportCsv = async (params = {}) => {
  try {
    const token = getToken()
    const url = adminApi.exportAfaRegistrationsUrl(params)
    const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) throw new Error('Export failed.')
    const blob = await res.blob()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `afa-registrations-${Date.now()}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  } catch (e) {
    toast(e?.message || 'Could not export CSV.', 'error')
  }
}

const createBatch = async () => {
  if (!selectedIds.value.length) return toast('Select pending registrations to batch.', 'error')
  busy.value = true
  try {
    const res = await adminApi.createAfaBatch({ ids: selectedIds.value, note: '' })
    const batch = res?.data?.batch
    const skipped = res?.data?.skipped || 0
    toast(`Batch ${batch?.code || ''} created${skipped ? ` (${skipped} skipped)` : ''}.`, 'success')
    selected.value = new Set()
    await load(); await loadBatches()
    if (batch?.code) {
      await exportCsv({ batch_code: batch.code })
    }
  } catch (e) {
    toast(e?.message || 'Could not create batch.', 'error')
  } finally { busy.value = false }
}

const completeBatch = async (code) => {
  if (!code) return
  if (!window.confirm(`Mark all processing registrations in ${code} as completed?`)) return
  busy.value = true
  try {
    const res = await adminApi.completeAfaBatch(code)
    toast(`${res?.updated || 0} registration(s) marked completed in ${code}.`, 'success')
    await load(); await loadBatches()
  } catch (e) {
    toast(e?.message || 'Could not complete batch.', 'error')
  } finally { busy.value = false }
}

const exportSelected = async () => {
  if (!selectedIds.value.length) return toast('Select registrations to export.', 'error')
  await exportCsv({ ids: selectedIds.value.join(',') })
}

const savePricing = async () => {
  savingPricing.value = true
  try {
    const partner = String(pricing.value.partner_price ?? '').trim()
    const res = await adminApi.updateAfaPricing({
      platform_price: String(pricing.value.platform_price),
      store_base_price: String(pricing.value.store_base_price),
      ...(partner !== '' ? { partner_price: partner } : {}),
      is_active: !!pricing.value.is_active,
    })
    if (res.data) pricing.value = {
      ...pricing.value,
      platform_price: res.data.platform_price ?? '',
      store_base_price: res.data.store_base_price ?? '',
      partner_price: res.data.partner_price ?? '',
      is_active: !!res.data.is_active,
      auto_submit_enabled: !!res.data.auto_submit_enabled,
      provider_fee_minor: res.data.provider_fee_minor ?? null,
      provider_fee: res.data.provider_fee ?? null,
      price_below_provider_fee: !!res.data.price_below_provider_fee,
    }
    toast('AFA pricing saved.', 'success')
  } catch (e) {
    toast(e?.message || 'Could not save AFA pricing.', 'error')
  } finally { savingPricing.value = false }
}

const setAutoSubmit = async () => {
  savingApi.value = true
  try {
    const res = await adminApi.setAfaAutoSubmit(!pricing.value.auto_submit_enabled)
    pricing.value.auto_submit_enabled = !!res.data?.auto_submit_enabled
    toast(pricing.value.auto_submit_enabled ? 'Auto-submit to EmmaData API enabled.' : 'Auto-submit disabled; manual mode active.', 'success')
  } catch (e) {
    toast(e?.message || 'Could not update API mode.', 'error')
  } finally { savingApi.value = false }
}

const checkProviderFee = async () => {
  checkingFee.value = true
  try {
    const res = await adminApi.checkAfaProviderFee()
    pricing.value.provider_fee_minor = res.data?.amount_minor ?? null
    pricing.value.provider_fee = res.data?.amount ?? null
    pricing.value.price_below_provider_fee = !!res.data?.pricing?.price_below_provider_fee
    toast(`EmmaData AFA fee: GHS ${res.data?.amount ?? '—'}.`, 'success')
  } catch (e) {
    toast(e?.message || 'Could not check EmmaData fee.', 'error')
  } finally { checkingFee.value = false }
}

const submitToApi = async (row) => {
  busy.value = true
  try {
    const res = await adminApi.submitAfaToApi(row.id)
    Object.assign(row, res.data || {})
    toast(res.submission?.submitted ? 'Submitted to EmmaData API.' : 'Already submitted or not eligible.', 'success')
    load()
  } catch (e) {
    toast(e?.message || 'Could not submit to EmmaData API.', 'error')
  } finally { busy.value = false }
}

const markManual = async (row) => {
  busy.value = true
  try {
    const res = await adminApi.markAfaManual(row.id)
    Object.assign(row, res.data || {})
    toast('Marked as manual; auto-submit will skip this registration.', 'success')
    load()
  } catch (e) {
    toast(e?.message || 'Could not mark as manual.', 'error')
  } finally { busy.value = false }
}

onMounted(() => { load(); loadBatches() })
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">MTN AFA Registrations</h1>
        <p class="text-xs font-medium text-muted">AFA submissions. Collect, batch, export, and mark completed.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10" @click="load(); loadBatches()">↻ Reload</button>
        <button type="button" class="rounded-xl bg-surface px-3.5 py-2 text-xs font-bold text-muted ring-1 ring-brand/10 transition hover:text-brand" @click="exportCsv({})">Export all CSV</button>
      </div>
    </div>

    <div class="clay rounded-2xl bg-surface p-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">AFA pricing</h2>
          <p class="mt-0.5 text-[11px] text-muted">Set the main-platform AFA price, the minimum (base) price for agent stores, and the price for API partners.</p>
        </div>
        <label class="inline-flex items-center gap-2 text-xs font-semibold text-brand-dark">
          <input v-model="pricing.is_active" type="checkbox" class="h-4 w-4 rounded border-brand/20 text-brand" />
          AFA active
        </label>
      </div>
      <div class="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label class="block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Platform price (GHS)</span>
          <input v-model="pricing.platform_price" type="number" min="0" step="0.01" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-brand-dark outline-none" placeholder="0.00" />
        </label>
        <label class="block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Store base price (GHS)</span>
          <input v-model="pricing.store_base_price" type="number" min="0" step="0.01" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-brand-dark outline-none" placeholder="0.00" />
          <span class="mt-1 block text-[10px] text-muted">Agents cannot sell below this.</span>
        </label>
        <label class="block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Partner price (GHS)</span>
          <input v-model="pricing.partner_price" type="number" min="0" step="0.01" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-brand-dark outline-none" placeholder="0.00" />
          <span class="mt-1 block text-[10px] text-muted">What API partners pay from their wallet. Leave blank to keep the current value.</span>
        </label>
        <div class="flex items-end">
          <button type="button" class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-extrabold text-white disabled:opacity-50" :disabled="savingPricing" @click="savePricing">{{ savingPricing ? 'Saving…' : 'Save AFA pricing' }}</button>
        </div>
      </div>
    </div>

    <div class="clay rounded-2xl bg-surface p-4">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">EmmaData API submission</h2>
          <p class="mt-0.5 text-[11px] text-muted">Manual batch/CSV/status tools stay available. Auto-submit sends paid, untouched registrations to EmmaData; occupation defaults to student.</p>
          <p v-if="pricing.provider_fee_minor !== null" class="mt-1 text-[11px] font-semibold text-brand-dark">EmmaData registration fee: GHS {{ pricing.provider_fee }}</p>
          <p v-if="pricing.price_below_provider_fee" class="mt-1 text-[11px] font-bold text-amber-700">Warning: a configured AFA price is below the EmmaData registration fee.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="rounded-xl bg-brand-soft px-3 py-2 text-xs font-bold text-brand disabled:opacity-50" :disabled="checkingFee" @click="checkProviderFee">{{ checkingFee ? 'Checking…' : 'Check EmmaData fee' }}</button>
          <button type="button" class="clay-btn rounded-xl px-3.5 py-2 text-xs font-extrabold disabled:opacity-50" :class="pricing.auto_submit_enabled ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700'" :disabled="savingApi" @click="setAutoSubmit">
            {{ savingApi ? 'Saving…' : (pricing.auto_submit_enabled ? 'Auto-submit ON' : 'Manual mode (auto OFF)') }}
          </button>
        </div>
      </div>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:grid-cols-5">
      <div v-for="c in [['Pending',counts.pending,'text-amber-700'],['Processing',counts.processing,'text-blue-700'],['Completed',counts.completed,'text-emerald-700'],['Cancelled',counts.cancelled,'text-slate-600'],['Total',counts.total,'text-brand-dark']]" :key="c[0]" class="clay rounded-2xl bg-surface px-4 py-3">
        <p class="text-[10px] font-bold tracking-widest text-muted uppercase">{{ c[0] }}</p>
        <p class="mt-1 font-heading text-xl font-black" :class="c[2]">{{ c[1] }}</p>
      </div>
    </div>

    <div class="clay rounded-2xl bg-surface p-3.5 sm:p-4">
      <div class="flex flex-wrap items-end gap-2.5">
        <label class="min-w-[9rem] flex-1">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Search</span>
          <input v-model="filters.q" type="text" placeholder="Name, phone, Ghana card, ref…" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none" />
        </label>
        <label class="w-36">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Status</span>
          <select v-model="filters.status" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none">
            <option value="">All</option>
            <option v-for="s in STATUSES" :key="s" :value="s">{{ statusLabel(s) }}</option>
          </select>
        </label>
        <label class="w-36">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Region</span>
          <input v-model="filters.region" type="text" placeholder="Region" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none" />
        </label>
        <label class="w-36">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Batch code</span>
          <input v-model="filters.batch_code" type="text" placeholder="AFA-..." class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none" />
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
          <button type="button" class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2 text-xs font-extrabold text-white" @click="apply">Apply</button>
          <button type="button" class="rounded-xl px-3 py-2 text-xs font-bold text-muted hover:text-brand" @click="reset">Reset</button>
        </div>
      </div>

      <div class="mt-3 flex flex-wrap items-center gap-2 border-t border-brand/10 pt-3">
        <span class="text-[11px] font-semibold text-muted">{{ selectedIds.length }} selected</span>
        <button type="button" class="rounded-lg bg-amber-50 px-3 py-1.5 text-[11px] font-bold text-amber-700 disabled:opacity-50" :disabled="busy || !selectedIds.length" @click="createBatch">Batch & export selected</button>
        <button type="button" class="rounded-lg bg-brand-soft px-3 py-1.5 text-[11px] font-bold text-brand disabled:opacity-50" :disabled="!selectedIds.length" @click="copySelected">Copy selected</button>
        <button type="button" class="rounded-lg bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-slate-700 disabled:opacity-50" :disabled="!selectedIds.length" @click="exportSelected">Export selected CSV</button>
      </div>
    </div>

    <div v-if="loading" class="flex items-center justify-center py-16">
      <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
    </div>
    <div v-else-if="error" class="clay rounded-3xl bg-surface py-10 text-center">
      <p class="text-sm font-semibold text-red-600">{{ error }}</p>
      <button type="button" class="mt-3 rounded-xl bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600" @click="load">Retry</button>
    </div>
    <template v-else>
      <div v-if="!rows.length" class="clay rounded-3xl bg-surface py-14 text-center">
        <p class="font-heading text-base font-bold text-brand-dark/70">No AFA registrations found</p>
        <p class="mt-1 text-sm text-muted">Submissions will appear here when customers register.</p>
      </div>

      <div v-else class="clay overflow-x-auto rounded-3xl bg-surface">
        <table class="w-full min-w-[1100px] text-left text-xs">
          <thead>
            <tr class="border-b border-brand/10 bg-bg/60 text-[10px] font-extrabold tracking-widest text-muted uppercase">
              <th class="px-3 py-3"><input type="checkbox" :checked="allChecked" @change="toggleAll" /></th>
              <th class="px-3 py-3">Reference</th>
              <th class="px-3 py-3">Full name</th>
              <th class="px-3 py-3">Phone</th>
              <th class="px-3 py-3">Ghana Card</th>
              <th class="px-3 py-3">DOB</th>
              <th class="px-3 py-3">Location</th>
              <th class="px-3 py-3">Region</th>
              <th class="px-3 py-3">Status</th>
              <th class="px-3 py-3">API</th>
              <th class="px-3 py-3">Batch</th>
              <th class="px-3 py-3">Created</th>
              <th class="px-3 py-3">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="r in rows" :key="r.id" class="border-b border-brand/5 align-top hover:bg-brand-soft/30">
              <td class="px-3 py-3"><input type="checkbox" :checked="selected.has(r.id)" @change="toggle(r.id)" /></td>
              <td class="px-3 py-3 font-mono font-bold text-brand">
                {{ r.reference }}
                <span v-if="r.source === 'partner'" class="mt-1 block font-sans text-[10px] font-semibold text-sky-700">Partner{{ r.tenant_name ? ` · ${r.tenant_name}` : '' }}</span>
                <span v-else-if="r.source === 'store'" class="mt-1 block font-sans text-[10px] font-semibold text-emerald-700">Store</span>
              </td>
              <td class="px-3 py-3 font-semibold text-brand-dark">{{ r.full_name }}</td>
              <td class="px-3 py-3 text-muted">{{ r.phone_number }}</td>
              <td class="px-3 py-3 font-mono text-[11px] text-muted">{{ r.ghana_card_number }}</td>
              <td class="px-3 py-3 text-muted">{{ r.date_of_birth || '—' }}</td>
              <td class="px-3 py-3 text-muted">{{ r.location || '—' }}</td>
              <td class="px-3 py-3 text-muted">{{ r.region || '—' }}</td>
              <td class="px-3 py-3">
                <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold" :class="statusClass(r.status)">{{ statusLabel(r.status) }}</span>
              </td>
              <td class="px-3 py-3">
                <span v-if="r.submission_channel === 'emmadata'" class="text-[10px] font-bold text-sky-700">EmmaData{{ r.provider_status ? ` · ${r.provider_status}` : '' }}</span>
                <span v-else-if="r.submission_channel === 'manual'" class="text-[10px] font-semibold text-slate-500">Manual</span>
                <span v-else class="text-[10px] text-muted">Not sent</span>
                <p v-if="r.last_error" class="mt-1 max-w-[10rem] text-[10px] text-red-600">{{ r.last_error }}</p>
              </td>
              <td class="px-3 py-3">
                <button v-if="r.batch_code" type="button" class="font-mono text-[11px] font-bold text-brand hover:underline" @click="filters.batch_code = r.batch_code; apply()">{{ r.batch_code }}</button>
                <span v-else class="text-muted">—</span>
              </td>
              <td class="px-3 py-3 text-muted">{{ formatDateTime(r.created_at) }}</td>
              <td class="px-3 py-3">
                <div class="flex flex-wrap gap-1.5">
                  <select :value="r.status" class="rounded-lg border border-brand/10 bg-bg px-2 py-1 text-[11px] font-semibold" :disabled="busy" @change="updateStatus(r, $event.target.value)">
                    <option v-for="s in STATUSES" :key="s" :value="s">{{ statusLabel(s) }}</option>
                  </select>
                  <button v-if="!r.submitted_at && r.payment_status === 'paid'" type="button" class="rounded-lg bg-sky-50 px-2 py-1 text-[11px] font-bold text-sky-700 disabled:opacity-50" :disabled="busy" @click="submitToApi(r)">Submit to API</button>
                  <button v-if="!r.submitted_at" type="button" class="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700 disabled:opacity-50" :disabled="busy" @click="markManual(r)">Manual</button>
                  <button type="button" class="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700" @click="active = active?.id === r.id ? null : { ...r, _note: r.admin_note || '' }">{{ active?.id === r.id ? 'Close' : 'View' }}</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <Pagination :page="meta.current_page" :total-pages="meta.last_page" :total="meta.total" @update:page="goPage" />
    </template>

    <div class="clay rounded-3xl bg-surface p-4">
      <div class="flex items-center justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">Recent batches</h2>
          <p class="text-[11px] text-muted">Use a batch code to export or mark a whole batch completed.</p>
        </div>
      </div>
      <div v-if="!batches.length" class="mt-3 text-sm text-muted">No batches yet.</div>
      <div v-else class="mt-3 overflow-x-auto">
        <table class="w-full min-w-[700px] text-left text-xs">
          <thead>
            <tr class="border-b border-brand/10 text-[10px] font-extrabold tracking-widest text-muted uppercase">
              <th class="px-2 py-2">Batch</th>
              <th class="px-2 py-2">Status</th>
              <th class="px-2 py-2">Items</th>
              <th class="px-2 py-2">Created</th>
              <th class="px-2 py-2">Action</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in batches" :key="b.id" class="border-b border-brand/5">
              <td class="px-2 py-2 font-mono font-bold text-brand">{{ b.code }}</td>
              <td class="px-2 py-2"><span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold" :class="statusClass(b.status)">{{ statusLabel(b.status) }}</span></td>
              <td class="px-2 py-2">{{ b.item_count }}</td>
              <td class="px-2 py-2 text-muted">{{ formatDateTime(b.created_at) }}</td>
              <td class="px-2 py-2">
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" class="rounded-lg bg-brand-soft px-2 py-1 text-[11px] font-bold text-brand" @click="exportCsv({ batch_code: b.code })">Export CSV</button>
                  <button type="button" class="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700 disabled:opacity-50" :disabled="busy || b.status === 'completed'" @click="completeBatch(b.code)">Mark batch completed</button>
                  <button type="button" class="rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-bold text-slate-700" @click="filters.batch_code = b.code; apply()">View items</button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div v-if="active" class="fixed inset-0 z-50 flex items-end justify-center bg-brand-dark/35 p-3 sm:items-center" @click.self="active = null">
      <div class="w-full max-w-2xl rounded-3xl bg-surface p-5 shadow-2xl">
        <div class="flex items-start justify-between gap-3">
          <div>
            <p class="font-mono text-xs font-bold text-brand">{{ active.reference }}</p>
            <h3 class="mt-1 font-heading text-lg font-bold text-brand-dark">{{ active.full_name }}</h3>
          </div>
          <button type="button" class="rounded-lg px-2 py-1 text-sm text-muted hover:bg-slate-100" @click="active = null">Close</button>
        </div>
        <div class="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Phone</p><p class="font-semibold text-brand-dark">{{ active.phone_number }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Ghana Card</p><p class="font-mono font-semibold text-brand-dark">{{ active.ghana_card_number }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Date of birth</p><p class="font-semibold text-brand-dark">{{ active.date_of_birth || '—' }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Location / Town</p><p class="font-semibold text-brand-dark">{{ active.location || '—' }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Region</p><p class="font-semibold text-brand-dark">{{ active.region || '—' }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Occupation</p><p class="font-semibold text-brand-dark">{{ active.occupation || 'student (default)' }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">API submission</p><p class="font-semibold text-brand-dark">{{ active.submission_channel || 'Not sent' }} {{ active.provider_status ? `· ${active.provider_status}` : '' }}</p></div>
          <div><p class="text-[10px] font-bold tracking-widest text-muted uppercase">Batch</p><p class="font-semibold text-brand-dark">{{ active.batch_code || '—' }}</p></div>
        </div>
        <label class="mt-4 block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Admin note</span>
          <textarea v-model="active._note" rows="3" class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm text-brand-dark outline-none" placeholder="Optional note for this registration"></textarea>
        </label>
        <div class="mt-4 flex flex-wrap gap-2">
          <button type="button" class="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white disabled:opacity-50" :disabled="busy" @click="saveNote(active); Object.assign(rows.find(x=>x.id===active.id)||{}, active)">Save note</button>
          <button v-for="s in STATUSES" :key="s" type="button" class="rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-50" :class="statusClass(s)" :disabled="busy" @click="updateStatus(active, s); active.status = s">{{ statusLabel(s) }}</button>
        </div>
      </div>
    </div>
  </div>
</template>
