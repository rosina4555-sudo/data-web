<script setup>
import { ref, computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { logout } from '../services/auth'
import { adminApi, getAdmin } from '../services/api'
import { toast } from '../services/toast'
import { pushSupported, pushStatus, subscribeAdminPush, unsubscribeAdminPush } from '../services/push'
import { notify, getSeenIds, markSeenIds } from '../services/notifications'
import Logo from '../components/Logo.vue'
import OverviewPanel from '../components/admin/OverviewPanel.vue'
import OrdersPanel from '../components/admin/OrdersPanel.vue'
import RefundsPanel from '../components/admin/RefundsPanel.vue'
import PackagesPanel from '../components/admin/PackagesPanel.vue'
import NetworksPanel from '../components/admin/NetworksPanel.vue'
import ProvidersPanel from '../components/admin/ProvidersPanel.vue'
import RoutingPanel from '../components/admin/RoutingPanel.vue'
import WebhooksPanel from '../components/admin/WebhooksPanel.vue'
import StoresPanel from '../components/admin/StoresPanel.vue'
import AfaPanel from '../components/admin/AfaPanel.vue'
import SettingsPanel from '../components/admin/SettingsPanel.vue'
import SmsPanel from '../components/admin/SmsPanel.vue'

const props = defineProps({
  initialTab: { type: String, default: '' },
  initialSection: { type: String, default: '' },
  focusWithdrawalId: { type: [String, Number], default: '' },
})
defineEmits(['logout'])

const tabs = [
  { id: 'overview', label: 'Overview', icon: 'chart' },
  { id: 'orders', label: 'Orders', icon: 'receipt' },
  { id: 'refunds', label: 'Refunds', icon: 'refund' },
  { id: 'packages', label: 'Bundles', icon: 'drop' },
  { id: 'networks', label: 'Networks', icon: 'signal' },
  { id: 'providers', label: 'Providers', icon: 'server' },
  { id: 'routing', label: 'Routing', icon: 'route' },
  { id: 'webhooks', label: 'Webhooks', icon: 'webhook' },
  { id: 'stores', label: 'Stores', icon: 'store' },
  { id: 'afa', label: 'AFA', icon: 'afa' },
  { id: 'settings', label: 'Settings', icon: 'settings' },
  { id: 'sms', label: 'SMS', icon: 'sms' },
]
const valid = new Set(['overview','orders','refunds','packages','networks','providers','routing','webhooks','stores','afa','settings','sms'])
const activeTab = ref(valid.has(props.initialTab) ? props.initialTab : 'overview')
watch(() => [props.initialTab, props.initialSection, props.focusWithdrawalId], () => {
  if (props.initialTab && valid.has(props.initialTab)) activeTab.value = props.initialTab
})
const adminInfo = ref(getAdmin())
const notifyOn = ref(false)
const notifyBusy = ref(false)
let payoutTimer = null
let payoutPrimed = false

const refreshNotify = async () => {
  try { notifyOn.value = (await pushStatus()).subscribed } catch { notifyOn.value = false }
}

const turnOnNotifications = async () => {
  if (notifyBusy.value) return
  notifyBusy.value = true
  try {
    await subscribeAdminPush()
    notifyOn.value = true
    toast('Browser notifications enabled.', 'success')
  } catch (e) {
    toast(e.message || 'Notification permission was not granted.', 'error')
  } finally {
    notifyBusy.value = false
  }
}

const pollPayouts = async () => {
  try {
    const res = await adminApi.getStoreWithdrawals({ status: 'requested', per_page: 20 })
    const rows = res?.data || []
    const ids = rows.map((r) => Number(r.id)).filter(Boolean)
    if (!payoutPrimed) {
      markSeenIds('admin_payout_requests', ids)
      payoutPrimed = true
      return
    }
    const seen = getSeenIds('admin_payout_requests')
    const fresh = rows.filter((r) => !seen.has(Number(r.id)))
    if (fresh.length) {
      const first = fresh[0]
      const name = first?.store?.name || 'A store'
      const amount = Number(first?.amount_minor || 0) / 100
      notify('Payout request received', {
        body: `${name} requested GHS ${amount.toFixed(2)}.`,
        href: `#/admin?tab=stores&section=withdrawals&withdrawal=${first.id}`,
        tag: `payout-${first.id}`,
      })
      toast(`${name} requested a payout of GHS ${amount.toFixed(2)}.`, 'success')
      markSeenIds('admin_payout_requests', ids)
    }
  } catch {
    // silent poll
  }
}

onMounted(() => {
  refreshNotify()
  pollPayouts()
  payoutTimer = setInterval(pollPayouts, 45000)
})

onBeforeUnmount(() => {
  if (payoutTimer) clearInterval(payoutTimer)
})

const panels = {
  overview: OverviewPanel,
  orders: OrdersPanel,
  refunds: RefundsPanel,
  packages: PackagesPanel,
  networks: NetworksPanel,
  providers: ProvidersPanel,
  routing: RoutingPanel,
  webhooks: WebhooksPanel,
  stores: StoresPanel,
  afa: AfaPanel,
  settings: SettingsPanel,
  sms: SmsPanel,
}
const ActivePanel = computed(() => panels[activeTab.value])
</script>

<template>
  <div class="flex min-h-screen flex-col bg-brand-dark/[0.03] text-ink">
    <!-- Header -->
    <header class="sticky top-0 z-40 border-b border-brand/10 bg-surface/95 backdrop-blur-md">
      <div class="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:h-16">
        <div class="flex min-w-0 items-center gap-3">
          <Logo :size="24" :text-class="'text-base font-heading font-bold tracking-tight sm:text-lg'" />
          <span class="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-extrabold tracking-widest text-brand uppercase">Admin</span>
          <span v-if="adminInfo?.email" class="hidden truncate text-xs font-medium text-muted sm:inline">{{ adminInfo.email }}</span>
        </div>
        <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            v-if="pushSupported() && !notifyOn"
            type="button"
            class="inline-flex items-center whitespace-nowrap rounded-lg border border-brand/15 px-2 py-1.5 text-[10px] font-bold text-brand transition hover:bg-brand-soft disabled:opacity-60 sm:px-2.5 sm:text-[11px]"
            :disabled="notifyBusy"
            @click="turnOnNotifications"
          >
            {{ notifyBusy ? 'Enabling…' : 'Enable alerts' }}
          </button>
          <span v-else-if="notifyOn" class="hidden items-center whitespace-nowrap rounded-lg bg-emerald-50 px-2 py-1.5 text-[10px] font-bold tracking-widest text-emerald-700 uppercase sm:inline-flex">Alerts on</span>
          <span class="hidden text-[10px] font-bold tracking-widest text-muted uppercase lg:inline">Console</span>
          <button
            type="button"
            class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1 text-xs font-semibold text-red-500/70 transition hover:bg-red-50 hover:text-red-600"
            @click="logout()"
          >
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            <span class="hidden sm:inline">Logout</span>
          </button>
        </div>
      </div>
      <!-- Tab bar -->
      <div class="hide-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 pb-2">
        <button
          v-for="t in tabs"
          :key="t.id"
          type="button"
          class="flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold transition-all duration-200"
          :class="[
            activeTab === t.id
              ? 'bg-gradient-to-r from-brand to-brand-dark text-white shadow-md shadow-brand/25'
              : 'text-ink/55 hover:bg-brand/5 hover:text-brand',
          ]"
          @click="activeTab = t.id"
        >
          <svg v-if="t.icon === 'chart'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
          <svg v-else-if="t.icon === 'receipt'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13H8"/><path d="M16 17H8"/><path d="M16 13h-2"/></svg>
          <svg v-else-if="t.icon === 'drop'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69 17.66 8.35a8 8 0 1 1-11.31 0z"/></svg>
          <svg v-else-if="t.icon === 'signal'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor"><rect x="2.5" y="15" width="3" height="5.5" rx="1"/><rect x="8.5" y="11" width="3" height="9.5" rx="1"/><rect x="14.5" y="7" width="3" height="13.5" rx="1"/></svg>
          <svg v-else-if="t.icon === 'webhook'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v8"/><path d="m4.93 10.93 1.41 1.41"/><path d="M2 18h2"/><path d="M20 18h2"/><path d="m19.07 10.93-1.41 1.41"/><path d="M22 22H2"/><path d="m16 8-2 6"/><path d="m8 8 2 6"/><path d="M12 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z"/></svg>
          <svg v-else-if="t.icon === 'refund'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/></svg>
          <svg v-else-if="t.icon === 'store'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="m2 7 2.5-4h15L22 7"/><path d="M2 7h20v3a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z"/><path d="M4 11.5V21h16v-9.5"/><path d="M9 21v-5h6v5"/></svg>
          <svg v-else-if="t.icon === 'afa'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          <svg v-else-if="t.icon === 'route'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>
          <svg v-else-if="t.icon === 'settings'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          <svg v-else-if="t.icon === 'sms'" class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
          <svg v-else class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><line x1="6" y1="6" x2="6.01" y2="6"/><line x1="6" y1="18" x2="6.01" y2="18"/></svg>
          {{ t.label }}
        </button>
      </div>
    </header>

    <!-- Panel -->
    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:py-7">
      <KeepAlive>
        <component
          :is="ActivePanel"
          v-bind="activeTab === 'stores' ? { initialSection: props.initialSection, focusWithdrawalId: props.focusWithdrawalId } : {}"
        />
      </KeepAlive>
    </main>
  </div>
</template>