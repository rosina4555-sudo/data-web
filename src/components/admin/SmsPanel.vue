<script setup>
import { computed, onMounted, ref } from 'vue'
import { adminApi } from '../../services/api'
import { formatDateTime } from '../../utils/format'
import { toast } from '../../services/toast'
import Pagination from './Pagination.vue'

const dayInput = (d) => d.toISOString().slice(0, 10)
const today = dayInput(new Date())
const weekAgo = dayInput(new Date(Date.now() - 6 * 864e5))

const balance = ref({
  balance: null,
  bonus: null,
  sender_id: '',
  topup_url: 'https://app.bms.africa',
  topup_message: '',
  topup_supported: false,
})
const balanceLoading = ref(false)
const balanceError = ref('')

const sender = ref('')
const message = ref('')
const recipientMode = ref('manual')
const manualNumbers = ref('')

const source = ref('customers')
const contactsQuery = ref('')
const contacts = ref([])
const contactsMeta = ref({ current_page: 1, last_page: 1, total: 0 })
const contactsCounts = ref({ customers: 0, afa: 0, partners: 0, stores: 0 })
const contactsLoading = ref(false)
const selectedPhones = ref(new Set())
const systemMode = ref('selected')
const sending = ref(false)

const usageFrom = ref(weekAgo)
const usageTo = ref(today)
const usage = ref(null)
const usageLoading = ref(false)
const usageError = ref('')

const messages = ref([])
const messagesMeta = ref({ current_page: 1, last_page: 1, total: 0 })
const messagesLoading = ref(false)
const expandedId = ref(null)
const detailCache = ref({})
const refreshBusy = ref({})

const SOURCE_LABELS = {
  manual: 'Manual',
  customers: 'Customers',
  afa: 'AFA',
  partners: 'Partners',
  stores: 'Stores',
}
const SEND_SOURCES = [
  { id: 'customers', label: 'Customers' },
  { id: 'afa', label: 'AFA' },
  { id: 'partners', label: 'Partners' },
  { id: 'stores', label: 'Stores' },
]

const messageLength = computed(() => message.value.length)
const smsParts = computed(() => (messageLength.value === 0 ? 0 : Math.ceil(messageLength.value / 160)))
const manualList = computed(() =>
  manualNumbers.value
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean),
)
const manualUniqueCount = computed(() => new Set(manualList.value).size)
const recipientCount = computed(() => {
  if (recipientMode.value === 'manual') return manualUniqueCount.value
  if (systemMode.value === 'all') return contactsMeta.value.total || 0
  return selectedPhones.value.size
})
const allPageSelected = computed(
  () => contacts.value.length > 0 && contacts.value.every((c) => selectedPhones.value.has(c.phone)),
)

const statusClass = (status) =>
  ({
    sent: 'bg-emerald-50 text-emerald-700',
    delivered: 'bg-emerald-50 text-emerald-700',
    submitted: 'bg-blue-50 text-blue-700',
    rejected: 'bg-red-50 text-red-600',
    failed: 'bg-red-50 text-red-600',
    undelivered: 'bg-amber-50 text-amber-700',
  })[String(status || '').toLowerCase()] || 'bg-slate-100 text-slate-600'

const loadBalance = async () => {
  balanceLoading.value = true
  balanceError.value = ''
  try {
    const res = await adminApi.getSmsBalance()
    const d = res.data || res
    balance.value = { ...balance.value, ...d }
    if (!sender.value && d.sender_id) sender.value = d.sender_id
  } catch (e) {
    balanceError.value = e?.message || 'Could not load BMS balance.'
  } finally {
    balanceLoading.value = false
  }
}

const loadContacts = async (page = contactsMeta.value.current_page || 1) => {
  contactsLoading.value = true
  try {
    const res = await adminApi.getSmsContacts({
      source: source.value,
      q: contactsQuery.value.trim(),
      page,
      per_page: 25,
    })
    contacts.value = res.data || []
    contactsMeta.value = res.meta || contactsMeta.value
    contactsCounts.value = res.counts || contactsCounts.value
  } catch (e) {
    toast(e?.message || 'Could not load contacts.', 'error')
  } finally {
    contactsLoading.value = false
  }
}

const changeSource = (id) => {
  source.value = id
  contactsMeta.value = { ...contactsMeta.value, current_page: 1 }
  selectedPhones.value = new Set()
  loadContacts(1)
}

const applyContactSearch = () => {
  contactsMeta.value = { ...contactsMeta.value, current_page: 1 }
  loadContacts(1)
}

const goContactsPage = (p) => {
  contactsMeta.value = { ...contactsMeta.value, current_page: p }
  loadContacts(p)
}

const toggleContact = (phone) => {
  const next = new Set(selectedPhones.value)
  if (next.has(phone)) next.delete(phone)
  else next.add(phone)
  selectedPhones.value = next
}

const togglePage = () => {
  const next = new Set(selectedPhones.value)
  if (allPageSelected.value) {
    for (const c of contacts.value) next.delete(c.phone)
  } else {
    for (const c of contacts.value) next.add(c.phone)
  }
  selectedPhones.value = next
}

const clearSelection = () => {
  selectedPhones.value = new Set()
}

const loadUsage = async () => {
  usageLoading.value = true
  usageError.value = ''
  try {
    const res = await adminApi.getSmsUsage({ from: usageFrom.value, to: usageTo.value })
    usage.value = res.data || res
  } catch (e) {
    usage.value = null
    usageError.value = e?.message || 'Could not load usage.'
  } finally {
    usageLoading.value = false
  }
}

const loadMessages = async (page = messagesMeta.value.current_page || 1) => {
  messagesLoading.value = true
  try {
    const res = await adminApi.getSmsMessages({ page, per_page: 10 })
    messages.value = res.data || []
    messagesMeta.value = res.meta || messagesMeta.value
  } catch (e) {
    toast(e?.message || 'Could not load SMS history.', 'error')
  } finally {
    messagesLoading.value = false
  }
}

const goMessagesPage = (p) => {
  messagesMeta.value = { ...messagesMeta.value, current_page: p }
  loadMessages(p)
}

const toggleDetail = async (row) => {
  if (expandedId.value === row.id) {
    expandedId.value = null
    return
  }
  expandedId.value = row.id
  if (!detailCache.value[row.id]) {
    try {
      const res = await adminApi.getSmsMessage(row.id)
      detailCache.value = { ...detailCache.value, [row.id]: res.data || res }
    } catch (e) {
      toast(e?.message || 'Could not load message details.', 'error')
    }
  }
}

const refreshMessage = async (row) => {
  refreshBusy.value = { ...refreshBusy.value, [row.id]: true }
  try {
    const res = await adminApi.refreshSmsMessage(row.id)
    const d = res.data || res
    detailCache.value = { ...detailCache.value, [row.id]: d }
    const idx = messages.value.findIndex((m) => m.id === row.id)
    if (idx >= 0) messages.value[idx] = { ...messages.value[idx], ...d }
    toast('Delivery status refreshed.', 'success')
  } catch (e) {
    toast(e?.message || 'Could not refresh delivery status.', 'error')
  } finally {
    refreshBusy.value = { ...refreshBusy.value, [row.id]: false }
  }
}

const sendSms = async () => {
  if (!message.value.trim()) return toast('Enter a message.', 'error')
  if (!sender.value.trim()) return toast('Enter a sender ID.', 'error')

  const payload = { message: message.value.trim(), sender: sender.value.trim() }
  if (recipientMode.value === 'manual') {
    if (!manualList.value.length) return toast('Enter at least one phone number.', 'error')
    payload.source = 'manual'
    payload.recipients = manualList.value
  } else if (systemMode.value === 'all') {
    if (!contactsMeta.value.total) return toast('No contacts match this source.', 'error')
    payload.source = source.value
    payload.q = contactsQuery.value.trim()
  } else {
    if (!selectedPhones.value.size) return toast('Select at least one contact.', 'error')
    payload.source = source.value
    payload.recipients = [...selectedPhones.value]
  }

  const count = recipientCount.value
  if (!window.confirm(`Send this SMS to ${count} recipient${count === 1 ? '' : 's'}?`)) return

  sending.value = true
  try {
    const res = await adminApi.sendSms(payload)
    const d = res.data || res
    toast(
      `SMS sent. ${d.sent_count ?? 0} sent, ${d.rejected_count ?? 0} rejected. Credit used: ${d.credit_used ?? 0}.`,
      'success',
    )
    message.value = ''
    if (recipientMode.value === 'manual') manualNumbers.value = ''
    selectedPhones.value = new Set()
    loadBalance()
    loadUsage()
    loadMessages(messagesMeta.value.current_page || 1)
  } catch (e) {
    toast(e?.message || 'Could not send SMS.', 'error')
  } finally {
    sending.value = false
  }
}

onMounted(() => {
  loadBalance()
  loadContacts(1)
  loadUsage()
  loadMessages(1)
})
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Bulk SMS</h1>
        <p class="text-xs font-medium text-muted">
          Send SMS through BMS to recorded numbers or your own list. Check balance and usage here.
        </p>
      </div>
      <button
        type="button"
        class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10"
        @click="loadBalance(); loadContacts(); loadUsage(); loadMessages()"
      >
        ↻ Reload
      </button>
    </div>

    <!-- Balance -->
    <div class="clay rounded-2xl bg-surface p-4">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">BMS account</h2>
          <p v-if="balance.topup_message" class="mt-0.5 text-[11px] text-muted">{{ balance.topup_message }}</p>
        </div>
        <a
          :href="balance.topup_url || 'https://app.bms.africa'"
          target="_blank"
          rel="noopener"
          class="rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white transition hover:bg-brand-dark"
        >
          Top up on BMS ↗
        </a>
      </div>
      <p v-if="balanceError" class="mt-3 text-xs font-semibold text-red-600">
        {{ balanceError }}
        <button type="button" class="ml-2 underline" @click="loadBalance">Retry</button>
      </p>
      <div v-else class="mt-3 grid gap-3 sm:grid-cols-3">
        <div class="clay-well rounded-xl bg-bg px-3 py-2">
          <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">SMS credits</span>
          <span class="text-lg font-bold text-brand-dark">
            {{ balanceLoading ? '…' : balance.balance ?? '—' }}
          </span>
        </div>
        <div class="clay-well rounded-xl bg-bg px-3 py-2">
          <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">Bonus credits</span>
          <span class="text-lg font-bold text-brand-dark">
            {{ balanceLoading ? '…' : balance.bonus ?? '—' }}
          </span>
        </div>
        <div class="clay-well rounded-xl bg-bg px-3 py-2">
          <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">Default sender ID</span>
          <span class="text-lg font-bold text-brand-dark">
            {{ balanceLoading ? '…' : balance.sender_id || 'Not set' }}
          </span>
        </div>
      </div>
    </div>

    <!-- Compose -->
    <div class="clay rounded-2xl bg-surface p-4">
      <h2 class="font-heading text-sm font-bold text-brand-dark">Send SMS</h2>

      <div class="mt-3 grid gap-3 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Sender ID</span>
          <input
            v-model="sender"
            type="text"
            maxlength="11"
            class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-brand-dark outline-none"
            placeholder="Approved sender ID"
          />
        </label>
        <div>
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">Recipients</span>
          <div class="flex gap-1 rounded-xl bg-bg p-1">
            <button
              type="button"
              class="flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition"
              :class="recipientMode === 'manual' ? 'bg-brand text-white' : 'text-ink/60 hover:text-brand'"
              @click="recipientMode = 'manual'"
            >
              Own numbers
            </button>
            <button
              type="button"
              class="flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition"
              :class="recipientMode === 'system' ? 'bg-brand text-white' : 'text-ink/60 hover:text-brand'"
              @click="recipientMode = 'system'"
            >
              From system
            </button>
          </div>
        </div>
      </div>

      <label class="mt-3 block">
        <span class="mb-1 flex items-center justify-between text-[10px] font-bold tracking-widest text-muted uppercase">
          <span>Message</span>
          <span>{{ messageLength }} chars · {{ smsParts }} SMS part{{ smsParts === 1 ? '' : 's' }}</span>
        </span>
        <textarea
          v-model="message"
          rows="3"
          maxlength="1600"
          class="clay-well w-full rounded-xl bg-bg px-3 py-2 text-sm font-medium text-brand-dark outline-none"
          placeholder="Type your message…"
        ></textarea>
      </label>

      <!-- Manual numbers -->
      <div v-if="recipientMode === 'manual'" class="mt-3">
        <label class="block">
          <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">
            Phone numbers ({{ manualUniqueCount }} entered)
          </span>
          <textarea
            v-model="manualNumbers"
            rows="3"
            class="clay-well w-full rounded-xl bg-bg px-3 py-2 font-mono text-sm text-brand-dark outline-none"
            placeholder="0241234567, 0201234567&#10;One number per line or separated by commas"
          ></textarea>
        </label>
        <p class="mt-1 text-[11px] text-muted">
          Use 024… or +233…. Duplicates are removed before sending. Up to 1000 numbers per send.
        </p>
      </div>

      <!-- System contacts -->
      <div v-else class="mt-3 space-y-3">
        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-for="s in SEND_SOURCES"
            :key="s.id"
            type="button"
            class="rounded-xl px-3 py-1.5 text-xs font-bold transition"
            :class="source === s.id ? 'bg-brand text-white' : 'bg-bg text-ink/65 hover:text-brand'"
            @click="changeSource(s.id)"
          >
            {{ s.label }} ({{ contactsCounts[s.id] ?? 0 }})
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input
            v-model="contactsQuery"
            type="text"
            class="clay-well min-w-[180px] flex-1 rounded-xl bg-bg px-3 py-2 text-sm font-semibold text-brand-dark outline-none"
            placeholder="Search by name or phone"
            @keyup.enter="applyContactSearch"
          />
          <button
            type="button"
            class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10"
            @click="applyContactSearch"
          >
            Search
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-muted">
          <label class="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              class="h-4 w-4 rounded border-brand/20 text-brand"
              :checked="allPageSelected"
              :disabled="contacts.length === 0"
              @change="togglePage"
            />
            Select page
          </label>
          <div class="flex flex-wrap items-center gap-3">
            <span>{{ selectedPhones.size }} selected</span>
            <button v-if="selectedPhones.size" type="button" class="text-brand underline" @click="clearSelection">
              Clear selection
            </button>
          </div>
        </div>

        <div class="clay-well max-h-72 overflow-y-auto rounded-xl bg-bg">
          <p v-if="contactsLoading" class="px-3 py-4 text-center text-xs font-medium text-muted">Loading contacts…</p>
          <p v-else-if="contacts.length === 0" class="px-3 py-4 text-center text-xs font-medium text-muted">
            No contacts found for this source.
          </p>
          <ul v-else class="divide-y divide-brand/5">
            <li v-for="c in contacts" :key="c.source + c.phone" class="flex items-center gap-3 px-3 py-2">
              <input
                type="checkbox"
                class="h-4 w-4 rounded border-brand/20 text-brand"
                :checked="selectedPhones.has(c.phone)"
                @change="toggleContact(c.phone)"
              />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold text-brand-dark">{{ c.phone }}</p>
                <p class="truncate text-[11px] font-medium text-muted">
                  <span v-if="c.name">{{ c.name }} · </span>
                  <span v-if="c.entries_count > 1">{{ c.entries_count }} records</span>
                  <span v-else-if="c.status">{{ c.status }}</span>
                </p>
              </div>
            </li>
          </ul>
        </div>

        <Pagination
          :page="contactsMeta.current_page"
          :total-pages="contactsMeta.last_page"
          :total="contactsMeta.total"
          @update:page="goContactsPage"
        />
      </div>

      <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-brand/10 pt-3">
        <p class="text-xs font-semibold text-muted">
          {{ recipientCount }} recipient{{ recipientCount === 1 ? '' : 's' }}
          <span v-if="recipientMode === 'system' && systemMode === 'selected' && selectedPhones.size">
            · ticked contacts
          </span>
        </p>
        <button
          type="button"
          class="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-dark disabled:opacity-50"
          :disabled="sending || recipientCount < 1 || !message.trim() || !sender.trim()"
          @click="sendSms"
        >
          {{ sending ? 'Sending…' : `Send SMS (${recipientCount})` }}
        </button>
      </div>
    </div>

    <!-- Usage -->
    <div class="clay rounded-2xl bg-surface p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">Usage and delivery stats</h2>
          <p class="mt-0.5 text-[11px] text-muted">BMS delivery report for the selected dates, plus sends from this dashboard.</p>
        </div>
        <div class="flex flex-wrap items-end gap-2">
          <label class="block">
            <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">From</span>
            <input v-model="usageFrom" type="date" class="clay-well rounded-xl bg-bg px-2.5 py-1.5 text-xs font-semibold text-brand-dark outline-none" />
          </label>
          <label class="block">
            <span class="mb-1 block text-[10px] font-bold tracking-widest text-muted uppercase">To</span>
            <input v-model="usageTo" type="date" class="clay-well rounded-xl bg-bg px-2.5 py-1.5 text-xs font-semibold text-brand-dark outline-none" />
          </label>
          <button
            type="button"
            class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10"
            :disabled="usageLoading"
            @click="loadUsage"
          >
            {{ usageLoading ? 'Loading…' : 'Load usage' }}
          </button>
        </div>
      </div>

      <p v-if="usageError" class="mt-3 text-xs font-semibold text-red-600">{{ usageError }}</p>
      <p v-else-if="usageLoading && !usage" class="mt-3 text-xs font-medium text-muted">Loading usage…</p>
      <div v-else-if="usage" class="mt-3 space-y-3">
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div class="clay-well rounded-xl bg-bg px-3 py-2">
            <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">BMS contacts</span>
            <span class="text-lg font-bold text-brand-dark">{{ usage.provider?.total_contacts ?? 0 }}</span>
          </div>
          <div class="clay-well rounded-xl bg-bg px-3 py-2">
            <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">BMS charge</span>
            <span class="text-lg font-bold text-brand-dark">{{ usage.provider?.total_charge ?? '0' }}</span>
          </div>
          <div class="clay-well rounded-xl bg-bg px-3 py-2">
            <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">Dashboard sends</span>
            <span class="text-lg font-bold text-brand-dark">{{ usage.local?.campaigns ?? 0 }}</span>
            <span class="block text-[10px] font-medium text-muted">{{ usage.local?.sent ?? 0 }} sent · {{ usage.local?.rejected ?? 0 }} rejected</span>
          </div>
          <div class="clay-well rounded-xl bg-bg px-3 py-2">
            <span class="block text-[10px] font-bold tracking-widest text-muted uppercase">Dashboard credits used</span>
            <span class="text-lg font-bold text-brand-dark">{{ usage.local?.credit_used ?? '0.00' }}</span>
            <span v-if="usage.local?.failed_campaigns" class="block text-[10px] font-medium text-red-600">
              {{ usage.local.failed_campaigns }} failed
            </span>
          </div>
        </div>

        <div v-if="usage.provider?.status_counts && Object.keys(usage.provider.status_counts).length" class="flex flex-wrap gap-1.5">
          <span
            v-for="(count, status) in usage.provider.status_counts"
            :key="status"
            class="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase"
            :class="statusClass(status)"
          >
            {{ status }}: {{ count }}
          </span>
        </div>

        <div v-if="usage.provider?.report?.length" class="clay-well max-h-56 overflow-y-auto rounded-xl bg-bg">
          <table class="w-full text-left text-[11px]">
            <thead class="text-[10px] font-bold tracking-widest text-muted uppercase">
              <tr>
                <th class="px-3 py-2">Recipient</th>
                <th class="px-3 py-2">Status</th>
                <th class="px-3 py-2">Sent</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-brand/5 font-medium text-brand-dark">
              <tr v-for="(r, i) in usage.provider.report" :key="i">
                <td class="px-3 py-1.5">{{ r.recipient }}</td>
                <td class="px-3 py-1.5">
                  <span class="rounded-full px-2 py-0.5 text-[10px] font-bold uppercase" :class="statusClass(r.status)">
                    {{ r.status }}
                  </span>
                </td>
                <td class="px-3 py-1.5 text-muted">{{ r.date_sent || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- History -->
    <div class="clay rounded-2xl bg-surface p-4">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="font-heading text-sm font-bold text-brand-dark">SMS history</h2>
          <p class="mt-0.5 text-[11px] text-muted">{{ messagesMeta.total }} campaign{{ messagesMeta.total === 1 ? '' : 's' }} sent from this dashboard.</p>
        </div>
        <button
          type="button"
          class="rounded-xl bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand transition hover:bg-brand/10"
          @click="loadMessages()"
        >
          ↻ Refresh
        </button>
      </div>

      <p v-if="messagesLoading && messages.length === 0" class="mt-3 text-xs font-medium text-muted">Loading history…</p>
      <p v-else-if="messages.length === 0" class="mt-3 text-xs font-medium text-muted">No SMS sent yet.</p>
      <ul v-else class="mt-3 divide-y divide-brand/10">
        <li v-for="row in messages" :key="row.id" class="py-3">
          <button type="button" class="flex w-full flex-wrap items-center justify-between gap-3 text-left" @click="toggleDetail(row)">
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-semibold text-brand-dark">{{ row.message }}</p>
              <p class="mt-0.5 text-[11px] font-medium text-muted">
                {{ SOURCE_LABELS[row.source] || row.source }} · from {{ row.sender }} · {{ formatDateTime(row.created_at) }}
              </p>
            </div>
            <div class="flex shrink-0 items-center gap-2">
              <span class="rounded-full px-2.5 py-1 text-[10px] font-bold uppercase" :class="statusClass(row.status)">
                {{ row.status }}
              </span>
              <span class="text-[11px] font-semibold text-muted">
                {{ row.sent_count }}/{{ row.recipient_count }} sent
              </span>
              <span class="text-xs text-muted">{{ expandedId === row.id ? '▴' : '▾' }}</span>
            </div>
          </button>

          <div v-if="expandedId === row.id" class="mt-3 rounded-xl bg-bg p-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-[11px] font-semibold text-muted">
                Credit used: {{ row.credit_used }}
                <span v-if="row.credit_left != null"> · Credit left: {{ row.credit_left }}</span>
                <span v-if="row.rejected_count"> · {{ row.rejected_count }} rejected</span>
                <span v-if="row.provider_campaign_id"> · Campaign: {{ row.provider_campaign_id }}</span>
              </p>
              <button
                v-if="row.provider_campaign_id"
                type="button"
                class="rounded-lg bg-brand-soft px-3 py-1.5 text-[11px] font-bold text-brand transition hover:bg-brand/10 disabled:opacity-50"
                :disabled="!!refreshBusy[row.id]"
                @click="refreshMessage(row)"
              >
                {{ refreshBusy[row.id] ? 'Checking…' : 'Check delivery status' }}
              </button>
            </div>
            <p v-if="row.error" class="mt-2 text-xs font-semibold text-red-600">{{ row.error }}</p>

            <div v-if="detailCache[row.id]" class="mt-3">
              <p class="mb-1.5 text-[10px] font-bold tracking-widest text-muted uppercase">
                Recipients ({{ detailCache[row.id].recipients?.length || 0 }})
              </p>
              <div class="flex max-h-52 flex-wrap gap-1.5 overflow-y-auto">
                <span
                  v-for="r in detailCache[row.id].recipients || []"
                  :key="r.phone"
                  class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold"
                  :class="statusClass(r.status)"
                >
                  {{ r.phone }}
                  <span class="opacity-70">· {{ r.status }}</span>
                </span>
              </div>
            </div>
            <p v-else class="mt-2 text-[11px] font-medium text-muted">Loading recipients…</p>
          </div>
        </li>
      </ul>

      <Pagination
        :page="messagesMeta.current_page"
        :total-pages="messagesMeta.last_page"
        :total="messagesMeta.total"
        @update:page="goMessagesPage"
      />
    </div>
  </div>
</template>
