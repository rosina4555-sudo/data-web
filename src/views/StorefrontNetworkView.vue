<script setup>
/**
 * Per-network bundle listing inside a storefront.
 *
 * Reached from #/s/{slug}/{network}. Shows every package the shop sells on
 * that network as a simple row list — name, price, validity — with the
 * network's brand colour filling the header. Buy opens the same checkout
 * modal the storefront home uses.
 */
import { ref, computed, watch } from 'vue'
import { storefrontApi } from '../services/storeApi'
import { currencyGH } from '../utils/format'
import { NETWORK_HEADER, NETWORK_SHORT } from '../site'
import CheckoutModal from '../components/CheckoutModal.vue'
import NetworkLogo from '../components/NetworkLogo.vue'
import Logo from '../components/Logo.vue'
import StoreHeader from '../components/store/StoreHeader.vue'
import DeliveryEstimateBanner from '../components/DeliveryEstimateBanner.vue'

const props = defineProps({
  slug: { type: String, required: true },
  networkCode: { type: String, required: true },
})

const store = ref(null)
const catalog = ref([])
const loading = ref(true)
const error = ref('')
const checkout = ref(null)

const isExpress = computed(() => props.networkCode.toUpperCase() === 'EXPRESS')

const network = computed(() => {
  if (isExpress.value) return { code: 'EXPRESS', name: 'MTN EXPRESS' }
  const row = catalog.value.find(
    (r) =>
      (r.category || 'normal') !== 'express' &&
      (r.network?.code || '').toUpperCase() === props.networkCode.toUpperCase(),
  )
  if (row) return { code: row.network.code, name: row.network.name }
  return { code: props.networkCode, name: props.networkCode }
})

const headerClass = computed(
  () => NETWORK_HEADER[network.value.code] || NETWORK_HEADER.DEFAULT,
)

const shortLabel = computed(
  () => NETWORK_SHORT[network.value.code] || network.value.code,
)

const pageTitle = computed(() => {
  const code = network.value.code.toUpperCase()
  if (code === 'AIRTELTIGO' || code === 'AT') return 'Tigo Data'
  if (code === 'MTN') return 'MTN Data'
  if (code === 'TELECEL') return 'Telecel Data'
  if (code === 'EXPRESS') return 'MTN EXPRESS Bundles'
  return `${network.value.name} Data`
})

const packages = computed(() => {
  const code = props.networkCode.toUpperCase()
  return catalog.value
    .filter((row) =>
      code === 'EXPRESS'
        ? row.category === 'express'
        : (row.category || 'normal') !== 'express' && (row.network?.code || '').toUpperCase() === code,
    )
    .map((row) => ({
      id: row.package_id,
      name: row.size_label || row.name,
      fullName: row.name,
      sell_price: Number(row.price_minor || 0) / 100,
      validity: row.validity || 'Non expiry',
      networkCode: row.network?.code || '',
    }))
})

const trackHref = computed(() => `#/track?store=${encodeURIComponent(props.slug)}`)

const goBack = () => {
  window.location.hash = `#/s/${encodeURIComponent(props.slug)}`
}

const load = async () => {
  loading.value = true
  error.value = ''

  try {
    const [profile, pkgs] = await Promise.all([
      storefrontApi.get(props.slug),
      storefrontApi.packages(props.slug),
    ])
    store.value = profile.store
    catalog.value = pkgs.packages || []
  } catch (err) {
    error.value = err?.message || 'This storefront could not be loaded.'
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.slug, props.networkCode],
  load,
  { immediate: true },
)

const openCheckout = (pkg) => {
  const row = catalog.value.find((item) => item.package_id === pkg.id)
  if (!row) return
  checkout.value = {
    network: isExpress.value
      ? { code: row.network?.code || 'MTN', name: row.network?.name || 'MTN' }
      : { code: network.value.code, name: network.value.name },
    pkg: { id: pkg.id, name: pkg.fullName || pkg.name, sell_price: pkg.sell_price, size_label: pkg.name },
    row,
    expressLabel: isExpress.value ? 'Express' : '',
  }
  window.dispatchEvent(new CustomEvent('dp:scroll-lock', { detail: true }))
}

const closeCheckout = () => {
  checkout.value = null
  window.dispatchEvent(new CustomEvent('dp:scroll-lock', { detail: false }))
}

const createStoreOrder = (phone, key) =>
  storefrontApi.createOrder(props.slug, checkout.value.row.package_id, phone, key)

const goTrack = (ref = '') => {
  closeCheckout()
  const storeQ = `store=${encodeURIComponent(props.slug)}`
  window.location.hash = ref
    ? `#/track?${storeQ}&ref=${encodeURIComponent(ref)}`
    : `#/track?${storeQ}`
}

</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <StoreHeader :slug="slug" :name="store?.name || ''" :whatsapp="store?.whatsapp || ''" />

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
          <h1 class="mt-4 font-heading text-lg font-bold text-brand-dark">Shop unavailable</h1>
          <p class="mt-1 text-sm text-muted">{{ error }}</p>
          <button type="button" class="clay-btn mt-5 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white" @click="goBack">
            Back to shop
          </button>
        </div>
      </section>

      <template v-else-if="store">
        <DeliveryEstimateBanner
          class="mx-4 mb-2.5 max-w-md sm:mx-auto sm:mb-4 sm:max-w-2xl"
          :fetcher="() => storefrontApi.lastDelivered(props.slug)"
          :scope-label="store?.name || 'This store'"
        />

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
                  <NetworkLogo :code="network.code" :size="62" />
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
          <div class="mx-auto -mt-12 max-w-2xl px-4 pb-24 sm:px-6">
            <div class="clay overflow-hidden rounded-t-3xl bg-surface">
              <div class="border-b border-brand/10 px-5 py-4">
                <h2 class="font-heading text-base font-bold text-brand-dark">Select a Package</h2>
                <p class="text-[11px] font-medium text-muted">{{ packages.length }} bundle{{ packages.length === 1 ? '' : 's' }} available</p>
              </div>

              <!-- Empty -->
              <div v-if="!packages.length" class="px-5 py-12 text-center">
                <p class="font-heading text-sm font-bold text-brand-dark/70">No bundles on this network yet</p>
                <p class="mt-1 text-xs text-muted">Check back later or contact the shop.</p>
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
                        <span v-if="isExpress && pkg.networkCode" class="mr-1.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-800">{{ pkg.networkCode }}</span>
                        {{ pkg.validity }}
                      </p>
                    </div>
                    <span class="font-heading shrink-0 text-lg font-bold text-[#1a1a1a] sm:text-xl">
                      {{ currencyGH(pkg.sell_price) }}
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
                <a :href="trackHref" class="font-semibold text-brand hover:underline">Track order</a>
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
      :create-order="createStoreOrder"
      @close="closeCheckout"
      @track="goTrack"
    />
  </div>
</template>
