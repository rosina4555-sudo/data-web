<script setup>
import { ref, computed, onMounted } from 'vue'
import { SITE } from '../site'
import { api } from '../services/api'
import { currency } from '../utils/format'
import NetworkLogo from '../components/NetworkLogo.vue'
import Logo from '../components/Logo.vue'
import SiteHeader from '../components/SiteHeader.vue'
import DeliveryEstimateBanner from '../components/DeliveryEstimateBanner.vue'

// Brand card look for each network, same as the storefront home cards.
const NETWORK_CARDS = {
  MTN: {
    bg: 'bg-gradient-to-r from-[#ffe45e] via-[#ffcc00] to-[#ffb000]',
    tile: 'bg-white/20',
    tone: 'brand',
    title: 'text-[#17140c]',
    sub: 'text-[#17140c]/80',
    divider: 'bg-[#17140c]/20',
    chevron: 'text-[#17140c]',
  },
  AIRTELTIGO: {
    bg: 'bg-gradient-to-r from-[#2f6bff] via-[#1642e6] to-[#0a2cc4]',
    tile: 'bg-white/20',
    tone: 'light',
    title: 'text-white',
    sub: 'text-white/90',
    divider: 'bg-white/35',
    chevron: 'text-white',
  },
  TELECEL: {
    bg: 'bg-gradient-to-r from-[#ff3b5f] via-[#ee1836] to-[#c0001c]',
    tile: 'bg-white/20',
    tone: 'light',
    title: 'text-white',
    sub: 'text-white/90',
    divider: 'bg-white/35',
    chevron: 'text-white',
  },
  DEFAULT: {
    bg: 'bg-gradient-to-r from-brand-dark via-brand to-accent',
    tile: 'bg-white/20',
    tone: 'light',
    title: 'text-white',
    sub: 'text-white/90',
    divider: 'bg-white/35',
    chevron: 'text-white',
  },
}

const cardFor = (network) => {
  const code = (network.code || '').toUpperCase()
  const key = code === 'AT' ? 'AIRTELTIGO' : code
  const card = NETWORK_CARDS[key] || NETWORK_CARDS.DEFAULT
  const label = key === 'AIRTELTIGO' ? 'Tigo' : network.name || code
  return { ...card, label }
}

const searchQuery = ref('')
const networks = ref([])
const packages = ref([]) // only for the hero bundle count and price range

const loading = ref(true)
const loadError = ref('')

// Refund-policy popup (shown on visit, dismissible). Key is versioned so past
// dismissals of the old inline banner never hide this one. Links to Paystack's
// official customer-facing guide for failed payments.
const REFUND_POLICY_URL = 'https://support.paystack.com/en/articles/2127106'
const REFUND_NOTICE_KEY = 'dp_refund_banner_v2'
const noticeDismissed = ref(
  typeof localStorage !== 'undefined' && localStorage.getItem(REFUND_NOTICE_KEY) === '1',
)
const noticeVisible = ref(false)

// Store-system launch notice: a one-off marketing popup telling shoppers about
// the new self-serve stores. It stops on its own one month after launch
// (2026-12-13), so nobody has to remember to come back and remove it, and a
// dismissal is remembered per browser so it never nags the same visitor. The
// key is versioned in case a later campaign wants this slot again.
const STORE_NOTICE_KEY = 'dp_store_notice_v1'
const STORE_NOTICE_ENDS_AT = new Date('2026-12-13T23:59:59Z')
const storeNoticeDismissed =
  typeof localStorage !== 'undefined' && localStorage.getItem(STORE_NOTICE_KEY) === '1'
const storeNoticeAvailable = ref(!storeNoticeDismissed && Date.now() < STORE_NOTICE_ENDS_AT)
const storeNoticeVisible = ref(false)

setTimeout(() => {
  if (storeNoticeAvailable.value) storeNoticeVisible.value = true
  else noticeVisible.value = true
}, 500)

const dismissStoreNotice = () => {
  storeNoticeVisible.value = false
  storeNoticeAvailable.value = false
  try {
    localStorage.setItem(STORE_NOTICE_KEY, '1')
  } catch {
    /* private mode — just hide for this visit */
  }
  // Never stack two popups on arrival: the refund corner note comes in once
  // this one is out of the way.
  setTimeout(() => {
    noticeVisible.value = true
  }, 350)
}

const dismissNotice = () => {
  noticeDismissed.value = true
  try {
    localStorage.setItem(REFUND_NOTICE_KEY, '1')
  } catch {
    /* private mode — just hide for this visit */
  }
}

onMounted(async () => {
  try {
    const res = await api.getNetworks()
    networks.value = res.data || res.networks || []
    if (networks.value.length) loadPackages(networks.value[0].id)
  } catch (err) {
    loadError.value = err?.message || 'Failed to load networks.'
  } finally {
    loading.value = false
  }
})

const loadPackages = async (id) => {
  try {
    const res = await api.getPackages(id)
    packages.value = res.data || res.packages || []
  } catch {
    packages.value = []
  }
}

const filteredNetworks = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return networks.value
  return networks.value.filter(
    (n) =>
      (n.name || '').toLowerCase().includes(q) ||
      (n.code || '').toLowerCase().includes(q),
  )
})

const openNetwork = (network) => {
  window.location.hash = `#/n/${encodeURIComponent(network.code)}`
}

const openFirstNetwork = () => {
  if (filteredNetworks.value.length) openNetwork(filteredNetworks.value[0])
}

const priceSummary = computed(() => {
  if (!packages.value.length) return '—'
  const prices = packages.value.map((p) => Number(p.sell_price || 0))
  return `${currency(Math.min(...prices))} – ${currency(Math.max(...prices))}`
})
</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <!-- Header / navigation -->
    <SiteHeader />

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-2 sm:py-8">
      <DeliveryEstimateBanner
        class="mb-2.5 sm:mb-5"
        :fetcher="api.getLastDelivered"
        scope-label="DataPadi"
      />

      <!-- Hero -->
      <section class="relative isolate shrink-0 overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark via-brand to-accent px-4 py-3 text-center text-white sm:px-8 sm:py-12 md:rounded-[2rem]">
        <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#ffffff26,transparent_55%)]"></div>
        <div class="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"></div>
        <div class="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl"></div>

        <span class="clay-sm inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wider text-white/90 uppercase">
          <svg class="h-3 w-3" viewBox="0 0 24 24" fill="currentColor"><rect x="2.5" y="15" width="3" height="5.5" rx="1"/><rect x="8.5" y="11" width="3" height="9.5" rx="1"/><rect x="14.5" y="7" width="3" height="13.5" rx="1"/></svg>
          {{ SITE.networksServed }}
        </span>

        <h1 class="font-heading mt-2 text-xl leading-tight font-bold tracking-tight text-balance sm:mt-3 sm:text-4xl lg:text-5xl">
          {{ SITE.heroTitle }}
        </h1>
        <p class="mx-auto mt-2 hidden max-w-lg text-sm leading-relaxed text-white/85 sm:block sm:mt-3 sm:text-base">
          {{ SITE.heroSub }}
        </p>

        <form class="mx-auto mt-3 flex w-full max-w-md items-center gap-2 sm:mt-6 sm:gap-3" @submit.prevent="openFirstNetwork">
          <div class="relative flex-1">
            <svg class="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-white/60" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
            <input
              v-model="searchQuery"
              type="search"
              placeholder="Search networks, e.g. MTN…"
              class="w-full rounded-2xl border border-white/15 bg-black/15 py-2.5 pr-4 pl-10 text-sm font-medium text-white placeholder:text-white/55 focus:border-white/35 focus:outline-none sm:py-3"
            />
          </div>
          <button type="submit" class="clay-btn-light shrink-0 rounded-2xl bg-surface px-5 py-2.5 text-sm font-bold text-brand sm:px-7 sm:py-3">Search</button>
        </form>

        <div class="mx-auto mt-3 hidden max-w-md items-center justify-center gap-4 text-center sm:mt-6 sm:flex">
          <div>
            <p class="font-heading text-sm font-bold text-white sm:text-lg">{{ networks.length }}</p>
            <p class="text-[10px] font-bold tracking-wider text-white/70 uppercase">Networks</p>
          </div>
          <span class="h-8 w-px bg-white/25"></span>
          <div>
            <p class="font-heading text-sm font-bold text-white sm:text-lg">{{ packages.length || '—' }}</p>
            <p class="text-[10px] font-bold tracking-wider text-white/70 uppercase">Bundles</p>
          </div>
          <span class="h-8 w-px bg-white/25"></span>
          <div>
            <p class="font-heading text-sm font-bold text-white sm:text-lg">{{ priceSummary }}</p>
            <p class="text-[10px] font-bold tracking-wider text-white/70 uppercase">Price range</p>
          </div>
        </div>

      </section>

      <!-- Store-system launch popup (expires 2026-12-13) -->
      <Transition name="dp-modal">
        <div
          v-if="storeNoticeVisible"
          class="fixed inset-0 z-[60] flex items-center justify-center bg-brand-dark/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-notice-title"
          @click.self="dismissStoreNotice"
        >
          <div class="dp-modal-panel relative w-full max-w-lg overflow-hidden rounded-2xl border border-brand/10 bg-surface shadow-2xl">
            <div class="h-1 bg-gradient-to-r from-brand via-brand to-accent"></div>

            <div class="px-6 py-6 sm:px-8 sm:py-7">
              <div class="flex items-start justify-between gap-6">
                <div>
                  <p class="text-[10px] font-bold tracking-[0.18em] text-muted uppercase">Announcement</p>
                  <h2 id="store-notice-title" class="mt-2 font-heading text-xl leading-snug font-bold tracking-tight text-brand-dark sm:text-2xl">
                    DataPadi Stores are now open
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close announcement"
                  class="-mt-1 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted/70 transition hover:bg-brand-soft hover:text-brand-dark"
                  @click="dismissStoreNotice"
                >
                  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
              </div>

              <p class="mt-3 text-sm leading-relaxed text-muted">
                Shop owners can now run their own storefront on DataPadi: a branded shop page, prices set by you, and payment and delivery handled for you.
              </p>

              <dl class="mt-5 divide-y divide-brand/10 border-y border-brand/10">
                <div class="flex items-baseline justify-between gap-4 py-2.5">
                  <dt class="text-sm font-semibold text-brand-dark">Your own shop page</dt>
                  <dd class="text-right text-xs text-muted">One link to share</dd>
                </div>
                <div class="flex items-baseline justify-between gap-4 py-2.5">
                  <dt class="text-sm font-semibold text-brand-dark">Your own prices</dt>
                  <dd class="text-right text-xs text-muted">Set on every bundle</dd>
                </div>
                <div class="flex items-baseline justify-between gap-4 py-2.5">
                  <dt class="text-sm font-semibold text-brand-dark">One dashboard</dt>
                  <dd class="text-right text-xs text-muted">Orders, earnings and payouts</dd>
                </div>
              </dl>

              <div class="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  class="rounded-lg px-1 py-2 text-left text-xs font-semibold text-muted transition hover:text-brand-dark"
                  @click="dismissStoreNotice"
                >
                  Dismiss
                </button>
                <a
                  href="#/stores"
                  class="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-brand to-brand-dark px-5 py-2.5 text-sm font-bold whitespace-nowrap text-white transition hover:brightness-110"
                  @click="dismissStoreNotice"
                >
                  Open your store
                </a>
              </div>
            </div>
          </div>
        </div>
      </Transition>

      <!-- Refund guarantee popup -->
      <Transition name="dp-pop">
        <section v-if="!noticeDismissed && noticeVisible" class="pointer-events-none fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[27rem]">
          <div class="clay pointer-events-auto relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark via-brand to-accent p-4 pr-10 text-white sm:p-5 sm:pr-11">
            <div class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,#ffffff2e,transparent_55%)]"></div>
            <div class="pointer-events-none absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-white/10 blur-2xl"></div>

            <button
              type="button"
              aria-label="Dismiss refund notice"
              class="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
              @click="dismissNotice"
            >
              <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
            </button>

            <div class="flex items-start gap-3">
              <span class="clay-sm flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15">
                <svg class="h-5.5 w-5.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>
              </span>
              <div class="min-w-0">
                <p class="font-heading text-sm font-bold tracking-tight sm:text-base">Refund guarantee</p>
                <p class="mt-0.5 text-xs leading-relaxed text-white/85 sm:text-sm">
                  If an order ever fails, we refund you automatically through Paystack.
                </p>
              </div>
            </div>

            <ul class="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-semibold text-white/95 sm:text-xs">
              <li class="flex items-center gap-1.5">
                <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <svg class="h-2.5 w-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                </span>
                Instant delivery
              </li>
              <li class="flex items-center gap-1.5">
                <span class="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <svg class="h-2.5 w-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                </span>
                Refunds on failed orders
              </li>
            </ul>

            <a
              :href="REFUND_POLICY_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="clay-btn-light mt-3 inline-flex items-center rounded-xl bg-surface px-3.5 py-2 text-xs font-bold whitespace-nowrap text-brand"
            >
              How Paystack refunds work ↗
            </a>
          </div>
        </section>
      </Transition>

      <!-- Loading / error for networks -->
      <section v-if="loading" class="mt-6 sm:mt-10">
        <div class="flex items-center justify-center py-14">
          <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
        </div>
      </section>

      <section v-else-if="loadError" class="mt-6 sm:mt-10">
        <div class="clay flex flex-col items-center justify-center rounded-3xl border border-brand/10 bg-surface py-12 text-center">
          <p class="font-heading text-base font-bold text-red-600">Could not load bundles</p>
          <p class="mt-1 text-sm text-muted">{{ loadError }}</p>
          <button type="button" class="mt-3 rounded-xl bg-red-50 px-4 py-2 text-xs font-bold text-red-600 transition hover:bg-red-100" @click="window.location.reload()">Retry</button>
        </div>
      </section>

      <template v-else>
        <!-- Network picker — full brand cards, same style as the storefront. -->
        <section class="mt-3 sm:mt-10">
          <div class="mb-2 flex items-end justify-between gap-4 sm:mb-4">
            <h2 class="font-heading text-base font-bold tracking-tight text-brand-dark sm:text-xl lg:text-2xl">Choose your network</h2>
            <p class="hidden text-xs font-medium text-muted sm:block">{{ networks.length }} networks · tap to open bundles</p>
          </div>
          <div v-if="filteredNetworks.length" class="space-y-2.5 sm:space-y-4">
            <button
              v-for="n in filteredNetworks"
              :key="n.id"
              type="button"
              class="group relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left shadow-[0_12px_28px_-16px_rgba(11,46,32,0.45)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(11,46,32,0.5)] active:translate-y-0 sm:gap-5 sm:rounded-[1.75rem] sm:px-5 sm:py-5"
              :class="cardFor(n).bg"
              @click="openNetwork(n)"
            >
              <span
                class="pointer-events-none absolute -top-1/2 -right-10 -z-10 h-[200%] w-1/2 rotate-[22deg] bg-white/15"
                aria-hidden="true"
              ></span>
              <span
                class="pointer-events-none absolute -bottom-1/2 right-16 -z-10 h-[200%] w-1/4 rotate-[22deg] bg-white/10"
                aria-hidden="true"
              ></span>

              <span
                class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1 sm:h-[4.5rem] sm:w-[4.5rem] sm:rounded-2xl sm:p-1.5"
                :class="cardFor(n).tile"
              >
                <NetworkLogo fill :code="n.code" :size="62" :tone="cardFor(n).tone" />
              </span>

              <span class="h-8 w-px shrink-0 sm:h-11" :class="cardFor(n).divider" aria-hidden="true"></span>

              <span class="min-w-0 flex-1">
                <span
                  class="font-heading block truncate text-base leading-tight font-bold tracking-tight sm:text-xl"
                  :class="cardFor(n).title"
                >
                  {{ cardFor(n).label }}
                </span>
                <span class="mt-0.5 block text-[11px] font-medium sm:mt-1 sm:text-[13px]" :class="cardFor(n).sub">
                  Data • Bundles
                </span>
              </span>

              <svg
                class="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6"
                :class="cardFor(n).chevron"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.6"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </div>
          <p v-else class="rounded-2xl border border-brand/10 bg-surface px-4 py-6 text-center text-sm text-muted">
            No network matches "{{ searchQuery }}".
          </p>
        </section>

        <!-- How it works -->
        <section class="mt-8 sm:mt-14">
          <h2 class="font-heading text-center text-lg font-bold tracking-tight text-brand-dark sm:text-2xl">How it works</h2>
          <div class="mt-4 grid gap-3 sm:mt-6 sm:grid-cols-3 sm:gap-5">
            <div class="clay flex items-start gap-3 rounded-2xl border border-brand/10 bg-surface p-4 sm:flex-col sm:gap-3 sm:p-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-brand-dark text-white">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
              </span>
              <div>
                <p class="font-heading text-sm font-bold text-brand-dark sm:text-base">1 · Pick a bundle</p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted sm:text-sm">Choose your network and data size. Prices are shown upfront, no surprises.</p>
              </div>
            </div>
            <div class="clay flex items-start gap-3 rounded-2xl border border-brand/10 bg-surface p-4 sm:flex-col sm:gap-3 sm:p-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-accent to-accent-dark text-white">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h18l-2 9a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2Z"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/></svg>
              </span>
              <div>
                <p class="font-heading text-sm font-bold text-brand-dark sm:text-base">2 · Pay safely</p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted sm:text-sm">Pay with Mobile Money or card — powered securely by Paystack, in the app.</p>
              </div>
            </div>
            <div class="clay flex items-start gap-3 rounded-2xl border border-brand/10 bg-surface p-4 sm:flex-col sm:gap-3 sm:p-5">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-accent text-white">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor" stroke="none"/></svg>
              </span>
              <div>
                <p class="font-heading text-sm font-bold text-brand-dark sm:text-base">3 · Get connected</p>
                <p class="mt-0.5 text-xs leading-relaxed text-muted sm:text-sm">Your number is topped up automatically in seconds. Track every order anytime.</p>
              </div>
            </div>
          </div>
        </section>
      </template>
    </main>

    <!-- Footer -->
    <footer class="mt-8 shrink-0 border-t border-brand/10 bg-surface sm:mt-12">
      <div class="mx-auto max-w-6xl px-4 py-8 sm:py-10">
        <div class="flex flex-col items-start justify-between gap-8 sm:flex-row sm:gap-10">
          <div class="max-w-sm">
            <Logo :size="26" :text-class="'text-lg font-heading font-bold tracking-tight'" />
            <p class="mt-2 text-xs leading-relaxed text-muted sm:text-sm">{{ SITE.tagline }}. Pay with mobile money or card and get connected in seconds.</p>
          </div>
          <div class="flex flex-wrap gap-10 sm:gap-14">
            <div>
              <h3 class="font-heading text-xs font-bold tracking-wider text-brand uppercase">Support</h3>
              <ul class="mt-2.5 space-y-2 text-sm font-medium text-ink/60">
                <li><a :href="`mailto:${SITE.supportEmail}`" class="transition-colors hover:text-brand">{{ SITE.supportEmail }}</a></li>
                <li><a :href="`tel:${SITE.supportPhone.replace(/\s/g, '')}`" class="transition-colors hover:text-brand">{{ SITE.supportPhone }}</a></li>
              </ul>
            </div>
          </div>
        </div>
        <div class="mt-8 flex flex-col items-center gap-2 border-t border-brand/10 pt-5 text-center text-[11px] font-medium text-muted/70 sm:flex-row sm:justify-between sm:gap-4 sm:text-left">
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
      </div>
    </footer>

  </div>
</template>