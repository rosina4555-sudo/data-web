<script setup>
/**
 * A store owner's public shop.
 *
 * Everything sold here belongs to one store: the price shown is their price,
 * and checkout creates the order against their storefront so profit is
 * credited to them on delivery. The page needs no session and never receives
 * the platform's base price — only what the shop charges.
 */
import { ref, computed, watch } from 'vue'
import { storefrontApi } from '../services/storeApi'
import { currency } from '../utils/format'
import { toast } from '../services/toast'
import NetworkLogo from '../components/NetworkLogo.vue'
import Logo from '../components/Logo.vue'
import StoreHeader from '../components/store/StoreHeader.vue'
import DeliveryEstimateBanner from '../components/DeliveryEstimateBanner.vue'

const props = defineProps({
  slug: { type: String, required: true },
})

const store = ref(null)
const catalog = ref([])
const afa = ref(null)
const loading = ref(true)
const error = ref('')

const networks = computed(() => {
  const groups = new Map()
  const express = { code: 'EXPRESS', name: 'MTN EXPRESS', packages: [] }

  for (const row of catalog.value) {
    if (row.category === 'express') {
      express.packages.push(row)
      continue
    }
    const code = row.network?.code || 'OTHER'
    if (!groups.has(code)) {
      groups.set(code, { code, name: row.network?.name || code, packages: [] })
    }
    groups.get(code).packages.push(row)
  }

  const list = [...groups.values()]
  if (express.packages.length) {
    const mtnIndex = list.findIndex((g) => g.code === 'MTN')
    if (mtnIndex >= 0) list.splice(mtnIndex + 1, 0, express)
    else list.push(express)
  }
  return list
})
const firstNetworks = computed(() => networks.value.slice(0, 2))
const restNetworks = computed(() => networks.value.slice(2))

// Brand card look for each network, matching the official brand colours.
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
  EXPRESS: {
    bg: 'bg-gradient-to-r from-[#f59e0b] via-[#ea580c] to-[#c2410c]',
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

const bundleCount = computed(() => catalog.value.length)
const fromPrice = computed(() => {
  if (!catalog.value.length) return '—'
  return currency(Math.min(...catalog.value.map((row) => Number(row.price_minor || 0) / 100)))
})

// The shop is the brand here, so the header carries the store's own name and
// initials rather than the platform logo and its marketplace links.
const whatsappLink = computed(() => {
  const digits = String(store.value?.whatsapp || '').replace(/\D/g, '')
  return digits ? `https://wa.me/${digits}` : ''
})

// Tracking links keep the shop in the URL so the tracking page can wear the
// same header instead of the marketplace one.
const trackHref = computed(() => `#/track?store=${encodeURIComponent(props.slug)}`)

const load = async () => {
  loading.value = true
  error.value = ''

  try {
    const [profile, packages, afaRes] = await Promise.all([
      storefrontApi.get(props.slug),
      storefrontApi.packages(props.slug),
      storefrontApi.afa(props.slug).catch(() => null),
    ])
    store.value = profile.store
    catalog.value = packages.packages || []
    afa.value = afaRes?.data?.available ? afaRes.data : null
  } catch (err) {
    error.value = err?.message || 'This storefront could not be loaded.'
  } finally {
    loading.value = false
  }
}

watch(() => props.slug, load, { immediate: true })

const openNetwork = (network) => {
  window.location.hash = `#/s/${encodeURIComponent(props.slug)}/${encodeURIComponent(network.code)}`
}

const openAfa = () => {
  window.location.hash = `#/s/${encodeURIComponent(props.slug)}/afa`
}

const share = async () => {
  const url = `${window.location.origin}${window.location.pathname}#/s/${props.slug}`
  try {
    if (navigator.share) {
      await navigator.share({ title: store.value?.name || 'Storefront', url })
      return
    }
    await navigator.clipboard.writeText(url)
    toast('Store link copied.', 'success')
  } catch {
    // Sharing was cancelled, or the clipboard is unavailable. Neither is an
    // error worth interrupting the shopper for.
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <!-- Store-branded header, shared with the tracking page. -->
    <StoreHeader :slug="slug" :name="store?.name || ''" :whatsapp="store?.whatsapp || ''" />

    <main class="mx-auto w-full max-w-6xl flex-1 px-4 py-3 sm:py-8">
      <div v-if="loading" class="flex items-center justify-center py-24">
        <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
      </div>

      <section v-else-if="error" class="clay mx-auto max-w-md rounded-3xl bg-surface px-6 py-12 text-center">
        <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
          <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
        </div>
        <h1 class="mt-4 font-heading text-lg font-bold text-brand-dark">Shop unavailable</h1>
        <p class="mt-1 text-sm text-muted">{{ error }}</p>
        <a href="#/" class="clay-btn mt-5 inline-block rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white">
          Browse DataPadi instead
        </a>
      </section>

      <template v-else-if="store">
        <DeliveryEstimateBanner
          class="mb-2.5 sm:mb-5"
          :fetcher="() => storefrontApi.lastDelivered(props.slug)"
          :scope-label="store?.name || 'This store'"
        />

        <!-- Shop hero. It stays a shop, not a DataPadi page: the store's name
             leads, with the platform reduced to a small trust mark. -->
        <section class="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-brand-dark via-brand to-accent px-4 py-3 text-white sm:px-8 sm:py-10 md:rounded-[2rem]">
          <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_right,#ffffff26,transparent_55%)]"></div>
          <div class="pointer-events-none absolute -bottom-16 -right-10 h-48 w-48 rounded-full bg-white/10 blur-2xl"></div>

          <div class="flex flex-wrap items-center justify-between gap-3">
            <span class="clay-sm inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold tracking-wider text-white/90 uppercase">
              <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18"/><path d="M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9"/><path d="m12 3 4 3H8z"/></svg>
              Verified storefront
            </span>
            <div class="flex items-center gap-2">
              <a
                v-if="whatsappLink"
                :href="whatsappLink"
                target="_blank"
                rel="noopener"
                class="clay-sm rounded-xl bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/25 sm:px-3 sm:py-1.5 sm:text-xs"
              >
                Chat on WhatsApp
              </a>
              <button
                type="button"
                class="clay-sm rounded-xl bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/25 sm:px-3 sm:py-1.5 sm:text-xs"
                @click="share"
              >
                Share shop
              </button>
            </div>
          </div>

          <h1 class="font-heading mt-3 text-xl leading-tight font-bold tracking-tight text-balance sm:mt-4 sm:text-4xl">
            {{ store.name }}
          </h1>
          <p v-if="store.tagline" class="mt-1 max-w-xl text-xs leading-snug text-white/85 sm:mt-1.5 sm:text-base sm:leading-relaxed">
            {{ store.tagline }}
          </p>
          <p v-if="store.description" class="mt-2 line-clamp-2 max-w-xl text-[11px] leading-snug whitespace-pre-line text-white/70 sm:mt-3 sm:line-clamp-none sm:text-sm sm:leading-relaxed">
            {{ store.description }}
          </p>

          <dl class="mt-3 hidden max-w-md grid-cols-3 gap-1.5 text-center sm:mt-6 sm:grid sm:gap-3">
            <div class="rounded-2xl bg-black/15 px-2 py-1.5 sm:py-2.5">
              <dt class="text-[9px] font-bold tracking-wider text-white/60 uppercase">Bundles</dt>
              <dd class="font-heading text-sm font-bold sm:text-lg">{{ bundleCount }}</dd>
            </div>
            <div class="rounded-2xl bg-black/15 px-2 py-1.5 sm:py-2.5">
              <dt class="text-[9px] font-bold tracking-wider text-white/60 uppercase">From</dt>
              <dd class="font-heading text-sm font-bold sm:text-lg">{{ fromPrice }}</dd>
            </div>
            <div class="rounded-2xl bg-black/15 px-2 py-1.5 sm:py-2.5">
              <dt class="text-[9px] font-bold tracking-wider text-white/60 uppercase">Delivery</dt>
              <dd class="font-heading text-sm font-bold sm:text-lg">Instant</dd>
            </div>
          </dl>

        </section>

        <!-- Network list — full-width brand cards, tap to open the listing. -->
        <section v-if="networks.length || afa" class="mt-3 space-y-2.5 sm:mt-7 sm:space-y-4">
          <button
            v-for="network in firstNetworks"
            :key="network.code"
            type="button"
            class="group relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left shadow-[0_12px_28px_-16px_rgba(11,46,32,0.45)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(11,46,32,0.5)] active:translate-y-0 sm:gap-5 sm:rounded-[1.75rem] sm:px-5 sm:py-5"
            :class="cardFor(network).bg"
            @click="openNetwork(network)"
          >
            <!-- Soft diagonal highlight on the right, like the brand artwork. -->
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
              :class="cardFor(network).tile"
            >
              <NetworkLogo fill :code="network.code" :size="62" :tone="cardFor(network).tone" />
            </span>

            <span class="h-8 w-px shrink-0 sm:h-11" :class="cardFor(network).divider" aria-hidden="true"></span>

            <span class="min-w-0 flex-1">
              <span
                class="font-heading block truncate text-base leading-tight font-bold tracking-tight sm:text-xl"
                :class="cardFor(network).title"
              >
                {{ cardFor(network).label }}
              </span>
              <span class="mt-0.5 block text-[11px] font-medium sm:mt-1 sm:text-[13px]" :class="cardFor(network).sub">
                Data • Bundles
              </span>
            </span>

            <svg
              class="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6"
              :class="cardFor(network).chevron"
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
            v-if="afa"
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
              <span class="mt-0.5 block text-[11px] font-medium text-[#17140c]/80 sm:mt-1 sm:text-[13px]">Registration • {{ currency((afa.price_minor || 0) / 100) }}</span>
            </span>
            <svg class="h-5 w-5 shrink-0 text-[#17140c] transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
          </button>

          <button
            v-for="network in restNetworks"
            :key="`rest-${network.code}`"
            type="button"
            class="group relative isolate flex w-full items-center gap-3 overflow-hidden rounded-2xl px-3 py-2.5 text-left shadow-[0_12px_28px_-16px_rgba(11,46,32,0.45)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_18px_34px_-16px_rgba(11,46,32,0.5)] active:translate-y-0 sm:gap-5 sm:rounded-[1.75rem] sm:px-5 sm:py-5"
            :class="cardFor(network).bg"
            @click="openNetwork(network)"
          >
            <span class="pointer-events-none absolute -top-1/2 -right-10 -z-10 h-[200%] w-1/2 rotate-[22deg] bg-white/15" aria-hidden="true"></span>
            <span class="pointer-events-none absolute -bottom-1/2 right-16 -z-10 h-[200%] w-1/4 rotate-[22deg] bg-white/10" aria-hidden="true"></span>
            <span class="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl p-1 sm:h-[4.5rem] sm:w-[4.5rem] sm:rounded-2xl sm:p-1.5" :class="cardFor(network).tile">
              <NetworkLogo fill :code="network.code" :size="62" :tone="cardFor(network).tone" />
            </span>
            <span class="h-8 w-px shrink-0 sm:h-11" :class="cardFor(network).divider" aria-hidden="true"></span>
            <span class="min-w-0 flex-1">
              <span class="font-heading block truncate text-base leading-tight font-bold tracking-tight sm:text-xl" :class="cardFor(network).title">{{ cardFor(network).label }}</span>
              <span class="mt-0.5 block text-[11px] font-medium sm:mt-1 sm:text-[13px]" :class="cardFor(network).sub">Data • Bundles</span>
            </span>
            <svg class="h-5 w-5 shrink-0 transition-transform duration-200 group-hover:translate-x-0.5 sm:h-6 sm:w-6" :class="cardFor(network).chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </section>

        <section v-else class="clay mt-7 rounded-3xl bg-surface px-6 py-14 text-center">
          <p class="font-heading text-base font-bold text-brand-dark/70">This shop has no bundles on sale right now</p>
          <p class="mt-1 text-sm text-muted">Check back later, or contact the shop directly.</p>
        </section>

        <footer class="mt-10 rounded-3xl border border-brand/10 bg-surface px-5 py-5 text-center">
          <div class="flex items-center justify-center gap-2 text-xs font-semibold text-muted">
            <Logo :size="18" :text-class="'text-sm font-heading font-bold tracking-tight'" />
            <span aria-hidden="true">·</span>
            <span>Payment and delivery by DataPadi</span>
          </div>
          <p class="mt-2 text-[11px] text-muted/70">
            Problems with an order? Use
            <a :href="trackHref" class="font-semibold text-brand hover:underline">Track order</a>
            with the reference from your receipt.
          </p>
        </footer>
      </template>
    </main>
  </div>
</template>
