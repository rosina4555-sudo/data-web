<script setup>
/**
 * Per-network bundle listing for the main DataPadi store.
 *
 * Reached from the home page network cards (#/n/{code}). Same layout as the
 * storefront network page: brand-colour header, overlapping white sheet and
 * simple package rows. Tap a row to open checkout.
 */
import { ref, computed, watch } from 'vue'
import { api } from '../services/api'
import { currency } from '../utils/format'
import { NETWORK_HEADER } from '../site'
import CheckoutModal from '../components/CheckoutModal.vue'
import NetworkLogo from '../components/NetworkLogo.vue'
import Logo from '../components/Logo.vue'
import SiteHeader from '../components/SiteHeader.vue'

const props = defineProps({
  networkCode: { type: String, required: true },
})

const networks = ref([])
const packages = ref([])
const loading = ref(true)
const error = ref('')
const checkout = ref(null)

const isExpress = computed(() => props.networkCode.toUpperCase() === 'EXPRESS')

const network = computed(() => {
  const code = props.networkCode.toUpperCase()
  if (code === 'EXPRESS') return { code: 'EXPRESS', name: 'MTN EXPRESS' }
  const hit = networks.value.find((n) => (n.code || '').toUpperCase() === code)
  return hit || { code: props.networkCode, name: props.networkCode }
})

const headerClass = computed(
  () => NETWORK_HEADER[network.value.code] || NETWORK_HEADER.DEFAULT,
)

const pageTitle = computed(() => {
  const code = (network.value.code || '').toUpperCase()
  if (code === 'AIRTELTIGO' || code === 'AT') return 'Tigo Data'
  if (code === 'MTN') return 'MTN Data'
  if (code === 'TELECEL') return 'Telecel Data'
  if (code === 'EXPRESS') return 'MTN EXPRESS Bundles'
  return `${network.value.name} Data`
})

const goBack = () => {
  window.location.hash = '#/'
}

const load = async () => {
  loading.value = true
  error.value = ''

  try {
    const res = await api.getNetworks()
    networks.value = res.data || res.networks || []
    const code = props.networkCode.toUpperCase()
    if (code === 'EXPRESS') {
      const pkgRes = await api.getExpressPackages()
      packages.value = pkgRes.data || pkgRes.packages || []
      return
    }
    const hit = networks.value.find((n) => (n.code || '').toUpperCase() === code)
    if (!hit) {
      error.value = 'We could not find that network.'
      return
    }
    const pkgRes = await api.getPackages(hit.id)
    packages.value = pkgRes.data || pkgRes.packages || []
  } catch (err) {
    error.value = err?.message || 'This network could not be loaded.'
  } finally {
    loading.value = false
  }
}

watch(() => props.networkCode, load, { immediate: true })

const openCheckout = (pkg) => {
  const checkoutNetwork = isExpress.value
    ? { code: pkg.network?.code || 'MTN', name: pkg.network?.name || 'MTN' }
    : network.value
  checkout.value = { network: checkoutNetwork, pkg, expressLabel: isExpress.value ? 'Express' : '' }
  window.dispatchEvent(new CustomEvent('dp:scroll-lock', { detail: true }))
}

const closeCheckout = () => {
  checkout.value = null
  window.dispatchEvent(new CustomEvent('dp:scroll-lock', { detail: false }))
}

const goTrack = (ref = '') => {
  closeCheckout()
  window.location.hash = ref ? `#/track?ref=${encodeURIComponent(ref)}` : '#/track'
}
</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <SiteHeader />

    <main class="flex-1">
      <!-- Loading -->
      <div v-if="loading" class="flex items-center justify-center py-24">
        <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
      </div>

      <!-- Error -->
      <section v-else-if="error" class="mx-auto max-w-md px-4 py-12">
        <div class="clay rounded-3xl bg-surface px-6 py-12 text-center">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-500">
            <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
          </div>
          <h1 class="mt-4 font-heading text-lg font-bold text-brand-dark">Network unavailable</h1>
          <p class="mt-1 text-sm text-muted">{{ error }}</p>
          <button type="button" class="clay-btn mt-5 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white" @click="goBack">
            Back to home
          </button>
        </div>
      </section>

      <template v-else>
        <!-- Network header — brand colour fills the top, content sheet overlaps it. -->
        <section class="relative">
          <div class="px-4 pt-4 pb-16 sm:px-6" :class="headerClass">
            <div class="mx-auto max-w-2xl">
              <button
                type="button"
                aria-label="Back"
                class="mb-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/25 text-white transition hover:bg-white/35"
                @click="goBack"
              >
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <div class="flex items-center gap-3">
                <div class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/20 p-1 sm:h-[4.5rem] sm:w-[4.5rem]">
                  <NetworkLogo fill :code="network.code" />
                </div>
                <div class="min-w-0">
                  <h1 class="font-heading text-xl leading-tight font-bold text-white sm:text-2xl">
                    {{ pageTitle }}
                  </h1>
                  <p class="text-xs font-medium text-white/80 sm:text-sm">Fast &amp; reliable bundles</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Package sheet — rounded top overlaps the coloured header. -->
          <div class="mx-auto -mt-12 max-w-2xl px-4 pb-16 sm:px-6">
            <div class="clay overflow-hidden rounded-t-3xl bg-surface">
              <div class="border-b border-brand/10 px-5 py-4">
                <h2 class="font-heading text-base font-bold text-brand-dark">Select a Package</h2>
                <p class="text-[11px] font-medium text-muted">{{ packages.length }} bundle{{ packages.length === 1 ? '' : 's' }} available</p>
              </div>

              <!-- Empty -->
              <div v-if="!packages.length" class="px-5 py-12 text-center">
                <p class="font-heading text-sm font-bold text-brand-dark/70">No bundles on this network yet</p>
                <p class="mt-1 text-xs text-muted">Check back later.</p>
              </div>

              <!-- Package rows -->
              <ul v-else class="space-y-3 p-4 sm:p-5">
                <li v-for="pkg in packages" :key="pkg.id">
                  <button
                    type="button"
                    class="flex w-full items-center justify-between gap-4 rounded-2xl border border-black/10 bg-surface px-5 py-4 text-left shadow-[0_2px_8px_-4px_rgba(11,46,32,0.12)] transition hover:border-brand/30 hover:shadow-md active:scale-[0.99]"
                    @click="openCheckout(pkg)"
                  >
                    <div class="min-w-0">
                      <p class="font-heading text-lg font-bold text-[#1a1a1a]">{{ pkg.name }}</p>
                      <p class="mt-0.5 text-xs font-medium text-muted">
                        <span v-if="isExpress && pkg.network" class="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">{{ pkg.network.code }}</span>
                        {{ pkg.validity || 'Non expiry' }}
                      </p>
                    </div>
                    <span class="font-heading shrink-0 text-lg font-bold text-[#1a1a1a] sm:text-xl">
                      {{ currency(pkg.sell_price) }}
                    </span>
                  </button>
                </li>
              </ul>
            </div>

            <!-- Footer -->
            <footer class="mt-6 rounded-3xl border border-brand/10 bg-surface px-5 py-5 text-center">
              <div class="flex items-center justify-center gap-2 text-xs font-semibold text-muted">
                <Logo :size="18" :text-class="'text-sm font-heading font-bold tracking-tight'" />
                <span aria-hidden="true">·</span>
                <span>Payment and delivery by DataPadi</span>
              </div>
              <p class="mt-2 text-[11px] text-muted/70">
                Problems with an order? Use
                <a href="#/track" class="font-semibold text-brand hover:underline">Track order</a>
                with the reference from your receipt.
              </p>
            </footer>
          </div>
        </section>
      </template>
    </main>

    <CheckoutModal
      v-if="checkout"
      :network="checkout.network"
      :pkg="checkout.pkg"
      :express-label="checkout.expressLabel || ''"
      @close="closeCheckout"
      @track="goTrack"
    />
  </div>
</template>
