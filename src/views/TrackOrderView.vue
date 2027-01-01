<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { api } from '../services/api'
import { openPaystack } from '../services/payment'
import { currency, isActivePayment, formatDateTime } from '../utils/format'
import { toast } from '../services/toast'
import StatusPill from '../components/StatusPill.vue'
import SiteHeader from '../components/SiteHeader.vue'
import StoreHeader from '../components/store/StoreHeader.vue'
import { storefrontApi } from '../services/storeApi'
import { SITE } from '../site'

const query = ref('')
const phoneQuery = ref('')
const orders = ref([])
const loading = ref(false)
const searched = ref(false)
const error = ref('')
const resuming = ref({})

// Arriving from a shop keeps that shop's identity on the page: the header, and
// its way back to the catalog, stay the shop's rather than the marketplace's.
const storeSlug = ref('')
const storeName = ref('')
const storeWhatsapp = ref('')

let pollTimer = null
let lastQuery = ''
let lastPhone = ''

const hasActive = computed(() => orders.value.some((o) => isActivePayment(o.status)))

const runLookup = async (q = query.value, noActivePoll = false) => {
  const term = q.trim()
  const phone = phoneQuery.value.trim()
  if (!term || !phone) {
    error.value = 'Enter both your order reference and phone number.'
    searched.value = true
    orders.value = []
    return
  }
  error.value = ''
  loading.value = true
  searched.value = true
  lastQuery = term
  lastPhone = phone
  try {
    const res = await api.lookup(term, phone)
    orders.value = res.orders || []
    stopPolling()
    if (hasActive.value && !noActivePoll) {
      pollTimer = setInterval(() => runLookup(lastQuery, true), 5000)
    }
  } catch (err) {
    orders.value = []
    error.value = err?.message || 'Could not look up order.'
  } finally {
    loading.value = false
  }
}

const stopPolling = () => {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}
onUnmounted(stopPolling)

const resumePayment = async (order) => {
  resuming.value[order.reference] = true
  try {
    const initReq = await api.initPayment(order.reference, null, order.phone)
    const payment = initReq.payment || {}
    await openPaystack({ accessCode: payment.access_code })
    try {
      await api.verifyPayment(order.reference, order.phone)
    } catch {
      /* fall back to polling and the webhook */
    }
    toast('Payment sent — checking your order…', 'info')
    query.value = order.reference
    phoneQuery.value = order.phone
    await runLookup(order.reference)
  } catch (err) {
    if (err?.message !== 'Payment cancelled') {
      toast(err?.message || 'Payment failed. Try again.', 'error')
    }
  } finally {
    resuming.value[order.reference] = false
  }
}

onMounted(() => {
  const raw = window.location.hash || ''
  const qIndex = raw.indexOf('?')
  const params = new URLSearchParams(qIndex === -1 ? '' : raw.slice(qIndex + 1))

  storeSlug.value = params.get('store') || ''
  if (storeSlug.value) {
    // The shop bar is decoration: if the profile cannot be fetched, tracking
    // still works and simply shows the standard header.
    storefrontApi
      .get(storeSlug.value)
      .then((res) => {
        storeName.value = res?.store?.name || ''
        storeWhatsapp.value = res?.store?.whatsapp || ''
      })
      .catch(() => {
        storeSlug.value = ''
      })
  }

  const reference = params.get('ref')
  const phone = params.get('phone')
  if (reference) {
    query.value = reference
    if (phone) phoneQuery.value = phone
    if (phone) runLookup(query.value)
  }
})
</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <StoreHeader
      v-if="storeSlug"
      :slug="storeSlug"
      :name="storeName"
      :whatsapp="storeWhatsapp"
    />
    <SiteHeader v-else />

    <main class="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-10">
      <section class="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark via-brand to-accent p-5 text-center text-white sm:p-8 md:rounded-[2rem]">
        <div class="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"></div>
        <h1 class="font-heading text-xl font-bold tracking-tight sm:text-2xl">Track your data order</h1>
        <p class="mt-1.5 text-xs text-white/80 sm:text-sm">Enter your order reference and phone number.</p>
        <form class="mx-auto mt-4 flex w-full max-w-md flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:gap-3" @submit.prevent="runLookup()">
          <div class="relative flex-1">
            <svg class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
            <input v-model="query" type="search" placeholder="Reference e.g. TB-20260912-BA1ACC" class="w-full rounded-2xl border border-white/15 bg-black/15 py-3 pr-4 pl-10 text-sm font-medium text-white placeholder:text-white/55 focus:border-white/35 focus:outline-none" />
          </div>
          <input v-model="phoneQuery" type="tel" placeholder="Phone e.g. 024…" class="w-full rounded-2xl border border-white/15 bg-black/15 px-4 py-3 text-sm font-medium text-white placeholder:text-white/55 focus:border-white/35 focus:outline-none sm:w-40" />
          <button type="submit" class="clay-btn-light shrink-0 rounded-2xl bg-surface px-5 py-3 text-sm font-bold text-brand sm:px-6">Track</button>
        </form>
      </section>

      <section v-if="loading && !searched" class="mt-6">
        <div class="flex items-center justify-center py-14">
          <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
        </div>
      </section>

      <section v-else-if="searched" class="mt-6">
        <div v-if="loading" class="flex items-center justify-center py-10">
          <div class="h-7 w-7 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
        </div>

        <div v-else-if="error" class="clay flex flex-col items-center justify-center rounded-3xl border border-brand/10 bg-surface py-10 text-center">
          <p class="font-heading text-base font-bold text-red-600">Look up failed</p>
          <p class="mt-1 text-sm text-muted">{{ error }}</p>
        </div>

        <template v-else>
          <div v-if="hasActive" class="clay-well mb-4 flex items-center gap-2.5 rounded-2xl bg-accent-soft px-4 py-3 text-xs font-semibold text-accent-dark">
            <svg class="h-4 w-4 shrink-0 animate-pulse" viewBox="0 0 24 24" fill="currentColor"><rect x="2.5" y="15" width="3" height="5.5" rx="1"/><rect x="8.5" y="11" width="3" height="9.5" rx="1"/><rect x="14.5" y="7" width="3" height="13.5" rx="1"/></svg>
            One of your orders is still in progress — we're auto-refreshing.
          </div>

          <div v-if="!orders.length" class="clay flex flex-col items-center justify-center rounded-3xl border border-brand/10 bg-surface py-10 text-center">
            <p class="font-heading text-base font-bold text-brand-dark/70">No orders found</p>
            <p class="mt-1 text-sm text-muted">Double-check the reference and phone number.</p>
          </div>

          <ul class="space-y-3">
            <li v-for="order in orders" :key="order.reference" class="clay overflow-hidden rounded-3xl border border-brand/10 bg-surface">
              <div class="p-4 sm:p-5">
                <div class="flex items-start justify-between gap-3">
                  <div class="min-w-0">
                    <p class="font-mono text-[11px] font-bold tracking-wide text-muted">{{ order.reference }}</p>
                    <h3 class="mt-0.5 truncate font-heading text-base font-bold text-brand-dark">{{ order.package }}</h3>
                    <p class="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-muted">
                      <span class="rounded bg-brand-soft px-1.5 py-0.5 font-bold text-brand">{{ order.network }}</span>
                      → {{ order.phone }}
                    </p>
                  </div>
                  <StatusPill :status="order.status" small />
                </div>

                <div class="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-brand/10 pt-3">
                  <div class="flex items-baseline gap-3">
                    <span class="font-heading text-lg font-bold text-brand">{{ currency(order.amount) }}</span>
                    <span class="text-[11px] text-muted">{{ formatDateTime(order.created_at) }}</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <button
                      v-if="order.status === 'PENDING_PAYMENT'"
                      type="button"
                      :disabled="resuming[order.reference]"
                      class="clay-btn-gold rounded-xl bg-gradient-to-r from-accent to-accent-dark px-3.5 py-2 text-xs font-bold text-white transition disabled:opacity-40"
                      @click="resumePayment(order)"
                    >
                      {{ resuming[order.reference] ? 'Opening…' : 'Complete payment' }}
                    </button>
                    <button type="button" class="rounded-xl bg-brand-soft px-3 py-2 text-xs font-bold text-brand transition hover:bg-brand/10" @click="runLookup()">Refresh</button>
                  </div>
                </div>
              </div>
            </li>
          </ul>
        </template>
      </section>

      <section v-else class="mt-6">
        <div class="clay flex items-start gap-3 rounded-3xl border border-brand/10 bg-surface p-5 text-sm text-muted">
          <svg class="mt-0.5 h-5 w-5 shrink-0 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
          <p>After paying, you'll get an order reference like <b class="text-brand-dark">TB-20260912-BA1ACC</b>. Keep it handy — or look up by your phone number.</p>
        </div>
      </section>
    </main>

    <footer class="mt-6 shrink-0 border-t border-brand/10 bg-surface">
      <div class="mx-auto flex max-w-6xl flex-col items-center gap-1.5 px-4 py-5 text-center text-[11px] font-medium text-muted/70 sm:flex-row sm:justify-between sm:gap-4 sm:text-left">
        <p>{{ SITE.copyright }}</p>
        <p>
          Designed &amp; built by
          <a
            :href="SITE.builtBy.url"
            target="_blank"
            rel="noopener noreferrer"
            class="font-bold text-brand transition-colors hover:text-accent-dark"
          >{{ SITE.builtBy.name }} ↗</a>
        </p>
      </div>
    </footer>
  </div>
</template>