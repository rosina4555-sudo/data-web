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
const afaOffer = ref(null)

const loading = ref(true)
const loadError = ref('')

// Replace with the WhatsApp channel link.
const whatsappChannelUrl = 'https://whatsapp.com/channel/0029VbBhpUMHAdNaa8fED23D'

// Store creation promo popup: shown once per full page load/refresh.
const storePromoVisible = ref(false)
const openStorePromo = () => { storePromoVisible.value = true }
const dismissStorePromo = () => { storePromoVisible.value = false }


onMounted(async () => {
  if (typeof window !== 'undefined' && !window.__dpStorePromoShownThisLoad) {
    window.__dpStorePromoShownThisLoad = true
    setTimeout(openStorePromo, 450)
  }
  try {
    const [res, afaRes] = await Promise.all([
      api.getNetworks(),
      api.getAfaOffer().catch(() => null),
    ])
    networks.value = res.data || res.networks || []
    afaOffer.value = afaRes?.data?.available ? afaRes.data : null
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
const openAfa = () => {
  window.location.hash = '#/afa'
}
const showAfa = computed(() => !!afaOffer.value && (!searchQuery.value.trim() || 'mtn afa registration'.includes(searchQuery.value.trim().toLowerCase())))
const firstNetworks = computed(() => filteredNetworks.value.slice(0, 2))
const restNetworks = computed(() => filteredNetworks.value.slice(2))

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

      <!-- Store creation promo popup (shows on every home-page load) -->
      <Transition name="dp-modal">
        <div
          v-if="storePromoVisible"
          class="fixed inset-0 z-[70] flex items-end justify-center bg-brand-dark/45 p-3 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="store-promo-title"
          @click.self="dismissStorePromo"
        >
          <div class="dp-modal-panel relative w-full max-w-[22rem] overflow-hidden rounded-3xl border border-brand/10 bg-surface shadow-2xl sm:max-w-md">
            <div class="relative bg-gradient-to-br from-brand-dark via-brand to-accent px-4 py-4 text-white sm:px-6 sm:py-6">
              <button
                type="button"
                aria-label="Close"
                class="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 text-white transition hover:bg-white/25"
                @click="dismissStorePromo"
              >
                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
              <p class="text-[10px] font-bold tracking-[0.14em] text-white/75 uppercase">For resellers</p>
              <h2 id="store-promo-title" class="font-heading mt-2 pr-8 text-xl leading-tight font-bold tracking-tight sm:text-2xl">
                Create your own DataPadi store
              </h2>
              <p class="mt-2 max-w-sm text-[13px] leading-relaxed text-white/85 sm:text-sm">
                Set your prices, share your link, and earn on every completed order.
              </p>
            </div>

            <div class="px-4 py-4 sm:px-6 sm:py-5">
              <ul class="space-y-2 text-[13px] text-muted">
                <li class="flex items-start gap-2"><span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand"></span><span>Your own shop link.</span></li>
                <li class="flex items-start gap-2"><span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand"></span><span>Your own prices and profit.</span></li>
                <li class="flex items-start gap-2"><span class="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand"></span><span>Order tracking and withdrawals.</span></li>
              </ul>

              <div class="mt-4 flex gap-2">
                <a
                  href="#/stores"
                  class="clay-btn-gold inline-flex flex-1 items-center justify-center rounded-xl bg-gradient-to-r from-accent to-accent-dark px-4 py-3 text-sm font-bold text-white transition hover:brightness-110"
                  @click="dismissStorePromo"
                >
                  Create store
                </a>
                <button
                  type="button"
                  class="rounded-xl px-3 py-3 text-sm font-semibold text-muted transition hover:bg-brand-soft hover:text-brand-dark"
                  @click="dismissStorePromo"
                >
                  Not now
                </button>
              </div>
              <p class="mt-2.5 text-center text-[11px] text-muted">Free to set up.</p>
            </div>
          </div>
        </div>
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
          <div v-if="filteredNetworks.length || showAfa" class="space-y-2.5 sm:space-y-4">
            <button
              v-for="n in firstNetworks"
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

            <button
              v-if="showAfa"
              type="button"
              class="group relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left shadow-[0_12px_28px_-16px_rgba(11,46,32,0.45)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(11,46,32,0.5)] active:translate-y-0 sm:gap-5 sm:rounded-[1.75rem] sm:px-5 sm:py-5 bg-gradient-to-r from-[#ffe45e] via-[#ffcc00] to-[#ffb000]"
              @click="openAfa"
            >
              <span class="pointer-events-none absolute -top-1/2 -right-10 -z-10 h-[200%] w-1/2 rotate-[22deg] bg-white/15" aria-hidden="true"></span>
              <span class="pointer-events-none absolute -bottom-1/2 right-16 -z-10 h-[200%] w-1/4 rotate-[22deg] bg-white/10" aria-hidden="true"></span>
              <span class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/20 p-1 sm:h-[4.5rem] sm:w-[4.5rem] sm:rounded-2xl sm:p-1.5">
                <NetworkLogo fill code="MTN" :size="62" tone="brand" />
              </span>
              <span class="h-8 w-px shrink-0 bg-[#17140c]/20 sm:h-11" aria-hidden="true"></span>
              <span class="min-w-0 flex-1">
                <span class="font-heading block truncate text-base leading-tight font-bold tracking-tight text-[#17140c] sm:text-xl">MTN AFA</span>
                <span class="mt-0.5 block text-[11px] font-medium text-[#17140c]/80 sm:mt-1 sm:text-[13px]">Registration • {{ currency((afaOffer.price_minor || 0) / 100) }}</span>
              </span>
              <svg class="h-5 w-5 shrink-0 text-[#17140c] transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
            </button>

            <button
              v-for="n in restNetworks"
              :key="`rest-${n.id}`"
              type="button"
              class="group relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left shadow-[0_12px_28px_-16px_rgba(11,46,32,0.45)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(11,46,32,0.5)] active:translate-y-0 sm:gap-5 sm:rounded-[1.75rem] sm:px-5 sm:py-5"
              :class="cardFor(n).bg"
              @click="openNetwork(n)"
            >
              <span class="pointer-events-none absolute -top-1/2 -right-10 -z-10 h-[200%] w-1/2 rotate-[22deg] bg-white/15" aria-hidden="true"></span>
              <span class="pointer-events-none absolute -bottom-1/2 right-16 -z-10 h-[200%] w-1/4 rotate-[22deg] bg-white/10" aria-hidden="true"></span>
              <span class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1 sm:h-[4.5rem] sm:w-[4.5rem] sm:rounded-2xl sm:p-1.5" :class="cardFor(n).tile">
                <NetworkLogo fill :code="n.code" :size="62" :tone="cardFor(n).tone" />
              </span>
              <span class="h-8 w-px shrink-0 sm:h-11" :class="cardFor(n).divider" aria-hidden="true"></span>
              <span class="min-w-0 flex-1">
                <span class="font-heading block truncate text-base leading-tight font-bold tracking-tight sm:text-xl" :class="cardFor(n).title">{{ cardFor(n).label }}</span>
                <span class="mt-0.5 block text-[11px] font-medium sm:mt-1 sm:text-[13px]" :class="cardFor(n).sub">Data • Bundles</span>
              </span>
              <svg class="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6" :class="cardFor(n).chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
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

    <!-- WhatsApp channel floating button -->
    <a
      :href="whatsappChannelUrl"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Join our WhatsApp channel"
      class="group fixed right-4 bottom-4 z-[60] inline-flex items-center gap-2.5 rounded-full bg-[#25D366] px-4 py-3 text-white shadow-[0_14px_30px_-10px_rgba(37,211,102,0.75)] ring-1 ring-white/30 transition hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-10px_rgba(37,211,102,0.85)] sm:right-6 sm:bottom-6"
    >
      <span class="flex h-9 w-9 items-center justify-center rounded-full bg-white/15">
        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .17 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.3-1.65a11.86 11.86 0 0 0 5.75 1.47h.01c6.56 0 11.89-5.34 11.9-11.9 0-3.18-1.24-6.17-3.44-8.44Zm-8.46 18.32h-.01a9.86 9.86 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.64-.24-.38a9.85 9.85 0 0 1-1.51-5.28C2.18 6.44 6.61 2 12.07 2a9.82 9.82 0 0 1 6.98 2.9 9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.9-9.88 9.91Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.76-1.66-2.06-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.49 0 1.47 1.07 2.89 1.22 3.09.15.2 2.1 3.21 5.1 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"/>
        </svg>
      </span>
      <span class="pr-1 text-left leading-tight">
        <span class="block text-[10px] font-bold tracking-[0.12em] text-white/80 uppercase">WhatsApp</span>
        <span class="block text-sm font-bold">Join channel</span>
      </span>
    </a>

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