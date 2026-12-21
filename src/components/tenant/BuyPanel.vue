<script setup>
/**
 * Buy data — the whole point of the dashboard.
 *
 * No API key to paste: this screen signs the purchase with the session, the
 * same credential it used to sign in, and the wallet pays for it. That is the
 * difference between this and the public API — a partner's staff can buy data
 * here without ever seeing a secret, and revoking a key cannot lock them out.
 *
 * The Idempotency-Key is minted when the form opens and reused until a
 * purchase actually lands: a double tap, a retry after a dropped connection
 * and a browser resubmit must all resolve to one order, because each of them
 * would otherwise move real money.
 */
import { ref, onMounted, computed } from 'vue'
import { tenantApi } from '../../services/tenantApi'
import { toast } from '../../services/toast'
import { money, newIdempotencyKey } from '../../utils/partners'
import { currency } from '../../utils/format'
import {
  isValidGhanaPhone,
  normalizePhone,
  networkForPrefix,
  networkLabel,
  normalizeNetworkCode,
} from '../../utils/phone'
import LoadError from '../LoadError.vue'
import { siteClosed, CLOSURE } from '../../services/closure'

const networks = ref([])
const activeNetwork = ref(null)
const packages = ref([])
const meta = ref(null)

const wallet = ref(null)
const selected = ref(null)
const phone = ref('')

const loading = ref(false)
const loadingPackages = ref(false)
const purchasing = ref(false)
const error = ref('')

const idempotencyKey = ref(newIdempotencyKey())
const receipt = ref(null)

// AFA registration: a special package priced for partners, not tied to a network.
const afaOffer = ref(null)
const afaOpen = ref(false)
const afaBusy = ref(false)
const afaKey = ref(newIdempotencyKey())
const afaReceipt = ref(null)
const afaForm = ref({
  full_name: '',
  phone_number: '',
  ghana_card_number: '',
  date_of_birth: '',
  location: '',
  region: '',
})

const availableMinor = computed(() =>
  wallet.value ? Number(wallet.value.available_minor || 0) : null,
)

const selectedMinor = computed(() => (selected.value ? Number(selected.value.price_minor) : 0))

const shortByMinor = computed(() =>
  availableMinor.value === null ? 0 : Math.max(0, selectedMinor.value - availableMinor.value),
)

// Purchases are paused for as long as the shop is closed, dealers included.
const paused = computed(() => siteClosed.value)

const phoneValid = computed(() => isValidGhanaPhone(normalizePhone(phone.value.trim())))
const detectedNetwork = computed(() => networkForPrefix(phone.value.trim()))
const activeNetworkMatches = computed(
  () =>
    !!detectedNetwork.value &&
    !!activeNetwork.value &&
    detectedNetwork.value === normalizeNetworkCode(activeNetwork.value.code),
)
const phoneStatus = computed(() => {
  if (phone.value.trim().length < 4) return ''
  if (!phoneValid.value) return 'That is not a valid 10-digit Ghanaian number.'
  if (!detectedNetwork.value) return 'That is not a recognised Ghana mobile number.'
  if (!activeNetworkMatches.value) {
    return `This is a ${networkLabel(detectedNetwork.value)} number. Pick ${networkLabel(detectedNetwork.value)} to buy data for it.`
  }
  return `${networkLabel(detectedNetwork.value)} number — matches ${activeNetwork.value?.name || activeNetwork.value?.code}.`
})
const canBuy = computed(
  () =>
    !paused.value &&
    selected.value &&
    phoneValid.value &&
    activeNetworkMatches.value &&
    !purchasing.value &&
    shortByMinor.value === 0,
)

const loadNetworks = async () => {
  loading.value = true
  error.value = ''
  try {
    const [n, w, afa] = await Promise.all([
      tenantApi.getNetworks(),
      tenantApi.getWallet(),
      tenantApi.getAfaOffer().catch(() => ({ data: null })),
    ])
    networks.value = n.data
    wallet.value = w.data
    afaOffer.value = afa?.data?.kind === 'afa' ? afa.data : null
    if (!activeNetwork.value && networks.value.length) {
      await pickNetwork(networks.value[0])
    }
  } catch (err) {
    error.value = err?.message || 'Could not load the catalogue.'
  } finally {
    loading.value = false
  }
}

const pickNetwork = async (network) => {
  activeNetwork.value = network
  selected.value = null
  receipt.value = null
  loadingPackages.value = true
  error.value = ''
  try {
    const res = await tenantApi.getPackages(network.id)
    packages.value = res.data
    meta.value = res.meta
  } catch (err) {
    packages.value = []
    error.value = err?.message || 'Could not load packages.'
  } finally {
    loadingPackages.value = false
  }
}

// Choosing a package clears any receipt still on screen: the confirmation
// describes the order that was placed, not the one being lined up next.
const pick = (pkg) => {
  selected.value = selected.value?.id === pkg.id ? null : pkg
  receipt.value = null
}

const buy = async () => {
  if (paused.value) {
    toast(CLOSURE.title, 'info')
    return
  }

  if (!canBuy.value) {
    if (!phoneValid.value) toast('Enter a valid Ghanaian number', 'error')
    else if (!activeNetworkMatches.value) toast(phoneStatus.value || 'Enter a number for the selected network', 'error')
    else if (shortByMinor.value > 0) toast('Your available balance is short for this package', 'error')
    return
  }

  purchasing.value = true
  try {
    const res = await tenantApi.purchase(
      { package_id: selected.value.id, phone: normalizePhone(phone.value.trim()) },
      idempotencyKey.value,
    )

    // One successful purchase per key: the next submission is a new intent and
    // needs its own key, or it would be treated as a replay of this one.
    idempotencyKey.value = newIdempotencyKey()

    receipt.value = { ...res.data, pricing: res.pricing, wallet: res.wallet }
    toast(`${selected.value.name} sent to ${receipt.value.customer_phone}`, 'success')

    phone.value = ''
    selected.value = null
    wallet.value = (await tenantApi.getWallet()).data
  } catch (err) {
    // 402 (no funds / would breach the reserve) and 409 (package withdrawn
    // under us) both arrive with the reason in `detail`; the key is deliberately
    // NOT rotated here, because this attempt never bought anything.
    error.value = err?.message || 'Purchase failed.'
    toast(error.value, 'error')
  } finally {
    purchasing.value = false
  }
}

const afaReady = computed(() => {
  const f = afaForm.value
  return ['full_name', 'phone_number', 'ghana_card_number', 'date_of_birth', 'location', 'region'].every(
    (k) => String(f[k] || '').trim() !== '',
  )
})

const buyAfa = async () => {
  if (paused.value) {
    toast(CLOSURE.title, 'info')
    return
  }
  if (!afaReady.value || afaBusy.value) {
    if (!afaReady.value) toast('Fill all the AFA fields', 'error')
    return
  }

  afaBusy.value = true
  try {
    const res = await tenantApi.purchaseAfa(
      Object.fromEntries(Object.entries(afaForm.value).map(([k, v]) => [k, String(v).trim()])),
      afaKey.value,
    )
    afaKey.value = newIdempotencyKey()
    afaReceipt.value = { ...res.data, pricing: res.pricing, wallet: res.wallet }
    afaOpen.value = false
    afaForm.value = {
      full_name: '',
      phone_number: '',
      ghana_card_number: '',
      date_of_birth: '',
      location: '',
      region: '',
    }
    wallet.value = (await tenantApi.getWallet()).data
    toast(`AFA registration submitted (${res.data.reference})`, 'success')
  } catch (err) {
    const msg = err?.message || 'AFA registration failed.'
    toast(msg, 'error')
  } finally {
    afaBusy.value = false
  }
}

onMounted(loadNetworks)
</script>

<template>
  <div class="space-y-5">
    <div class="clay flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-surface p-4 sm:p-5">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Buy data</h1>
        <p class="mt-0.5 text-xs text-muted">
          Paid from your wallet at your tier's price. No API key needed — this session is enough.
        </p>
      </div>
      <div v-if="wallet" class="text-right">
        <p class="text-[10px] font-bold tracking-widest text-muted uppercase">Available to spend</p>
        <p class="font-heading text-xl font-black text-brand">{{ money(wallet.available_minor) }}</p>
        <p v-if="Number(wallet.min_balance_minor)" class="text-[10px] text-muted">
          balance {{ money(wallet.balance_minor) }} · reserve {{ money(wallet.min_balance_minor) }}
        </p>
      </div>
    </div>

    <div v-if="paused" class="clay rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5">
      <p class="font-heading text-sm font-bold text-amber-900">{{ CLOSURE.title }}</p>
      <p class="mt-1 text-xs leading-relaxed text-amber-800">{{ CLOSURE.body }}</p>
    </div>

    <LoadError :error="error" :busy="loading || loadingPackages" @retry="loadNetworks" />

    <p v-if="loading" class="clay rounded-2xl bg-surface py-10 text-center text-xs text-muted">Loading catalogue…</p>

    <template v-else-if="networks.length">
      <!-- Special package: AFA registration, priced for partners and fulfilled by the platform. -->
      <div v-if="afaOffer" class="clay rounded-2xl bg-surface p-4 sm:p-5">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p class="text-[10px] font-extrabold tracking-widest text-muted uppercase">Special package</p>
            <h2 class="mt-1 font-heading text-sm font-bold tracking-tight text-brand-dark">MTN AFA Registration</h2>
            <p class="mt-0.5 text-xs text-muted">
              <template v-if="afaOffer.available">
                Paid from your wallet at {{ currency(Number(afaOffer.price)) }} per registration. Processed by our team.
              </template>
              <template v-else>Not available right now.</template>
            </p>
          </div>
          <button
            v-if="afaOffer.available"
            type="button"
            class="rounded-2xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-brand/25 transition hover:opacity-95 disabled:opacity-50"
            :disabled="paused"
            @click="afaOpen = !afaOpen"
          >
            {{ afaOpen ? 'Close' : `Register · ${currency(Number(afaOffer.price))}` }}
          </button>
        </div>

        <div v-if="afaOpen" class="mt-4 border-t border-brand/10 pt-4">
          <div class="grid gap-3 sm:grid-cols-2">
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Full name</span>
              <input v-model="afaForm.full_name" type="text" placeholder="As on Ghana card" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Phone number</span>
              <input v-model="afaForm.phone_number" inputmode="tel" placeholder="024 000 0000" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Ghana card number</span>
              <input v-model="afaForm.ghana_card_number" type="text" placeholder="GHA-000000000-0" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Date of birth</span>
              <input v-model="afaForm.date_of_birth" type="date" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Location / town</span>
              <input v-model="afaForm.location" type="text" placeholder="Accra" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
            <label class="block">
              <span class="mb-1 block text-xs font-bold text-brand-dark/70">Region</span>
              <input v-model="afaForm.region" type="text" placeholder="Greater Accra" class="clay-well w-full rounded-xl bg-bg px-3 py-2.5 text-sm font-medium outline-none" />
            </label>
          </div>
          <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p class="text-[11px] text-muted">Charged from your wallet when submitted.</p>
            <button
              type="button"
              :disabled="!afaReady || afaBusy || paused"
              class="rounded-2xl bg-gradient-to-r from-brand to-brand-dark px-6 py-3 text-sm font-bold text-white shadow-md shadow-brand/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              @click="buyAfa"
            >
              {{ afaBusy ? 'Submitting…' : `Pay ${currency(Number(afaOffer.price))}` }}
            </button>
          </div>
        </div>

        <div v-if="afaReceipt" class="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-3">
          <p class="text-[10px] font-extrabold tracking-widest text-emerald-700 uppercase">AFA registration submitted</p>
          <p class="mt-1 font-mono text-xs font-emerald-800">{{ afaReceipt.reference }}</p>
          <p class="mt-1 text-xs text-emerald-800">
            {{ afaReceipt.full_name }} · {{ afaReceipt.phone_number }} · {{ afaReceipt.status }}
            <template v-if="afaReceipt.wallet"> · wallet left {{ afaReceipt.wallet.balance }}</template>
          </p>
        </div>
      </div>

      <!-- Networks: chips, because there are three of them and a dropdown for
           three choices costs a tap without saving a pixel. -->
      <div class="flex flex-wrap gap-2">
        <button
          v-for="n in networks"
          :key="n.id"
          type="button"
          class="flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition"
          :class="activeNetwork?.id === n.id
            ? 'border-brand bg-brand-soft text-brand shadow-sm'
            : 'border-brand/15 bg-surface text-ink/60 hover:border-brand/30 hover:text-brand'"
          @click="pickNetwork(n)"
        >
          <span class="h-2 w-2 rounded-full" :class="n.code === 'MTN' ? 'bg-amber-400' : n.code === 'TELECEL' ? 'bg-red-500' : 'bg-blue-500'"></span>
          {{ n.name }}
        </button>
      </div>

      <p v-if="loadingPackages" class="clay rounded-2xl bg-surface py-8 text-center text-xs text-muted">Loading packages…</p>

      <template v-else>
        <p v-if="!packages.length" class="clay rounded-2xl bg-surface py-8 text-center text-xs text-muted">
          No packages available on this network right now.
        </p>

        <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="p in packages"
            :key="p.id"
            type="button"
            class="clay flex items-center justify-between gap-3 rounded-2xl p-4 text-left transition"
            :class="selected?.id === p.id
              ? 'bg-gradient-to-r from-brand to-brand-dark text-white shadow-lg shadow-brand/25'
              : 'bg-surface hover:border-brand/30'"
            @click="pick(p)"
          >
            <span class="min-w-0">
              <span class="block truncate text-sm font-bold">{{ p.size_label || p.name }}</span>
              <span class="block truncate text-[11px] opacity-70">{{ p.name }}</span>
            </span>
            <span class="shrink-0 font-heading text-base font-black">{{ currency(Number(p.price)) }}</span>
          </button>
        </div>

        <div class="clay rounded-2xl bg-surface p-4 sm:p-5">
          <h2 class="font-heading text-sm font-bold tracking-tight text-brand-dark">Send to</h2>

          <div class="mt-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
            <label class="block">
              <span class="mb-1.5 block text-xs font-bold text-brand-dark/70">Recipient number</span>
              <input
                v-model="phone"
                inputmode="tel"
                placeholder="024 000 0000"
                class="clay-well w-full rounded-2xl bg-bg px-4 py-3 text-sm font-medium outline-none placeholder:text-muted/40"
              />
              <span class="mt-1 block text-[11px]" :class="!phoneStatus ? 'text-muted' : activeNetworkMatches ? 'text-brand' : 'text-amber-600'">
                <template v-if="phoneStatus">{{ phoneStatus }}</template>
                <template v-else>Local format, e.g. 024 000 0000</template>
              </span>
            </label>

            <button
              type="button"
              :disabled="!canBuy"
              class="rounded-2xl bg-gradient-to-r from-brand to-brand-dark px-6 py-3 text-sm font-bold text-white shadow-md shadow-brand/25 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              @click="buy"
            >
              {{ purchasing ? 'Buying…' : selected ? `Buy ${currency(Number(selected.price))}` : 'Buy' }}
            </button>
          </div>

          <p v-if="selected && shortByMinor > 0" class="mt-3 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-700">
            Your available balance is {{ money(shortByMinor) }} short. Top up on the Wallet tab and
            this stays here waiting for you.
          </p>
          <p v-else-if="selected" class="mt-3 rounded-xl bg-brand/5 px-3.5 py-2.5 text-xs text-muted">
            Charged on submission, delivered straight away. Your balance after this purchase will be
            about {{ money(Math.max(0, (wallet ? Number(wallet.balance_minor) : 0) - selectedMinor)) }}.
          </p>
        </div>

        <div v-if="receipt" class="clay rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 sm:p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-[10px] font-extrabold tracking-widest text-emerald-700 uppercase">Order placed</p>
              <p class="mt-1 font-mono text-xs text-emerald-800">{{ receipt.reference }}</p>
              <p class="mt-1 text-xs text-emerald-800">
                {{ receipt.status === 'PAID' ? 'Paid from wallet and sending now' : receipt.status }}
                · {{ receipt.customer_phone }}
              </p>
            </div>
            <div class="text-right">
              <p class="font-heading text-xl font-black text-emerald-700">{{ receipt.pricing?.amount }}</p>
              <p class="text-[11px] text-emerald-700">wallet left: {{ receipt.wallet?.balance }}</p>
            </div>
          </div>
        </div>
      </template>
    </template>

    <p v-else class="clay rounded-2xl bg-surface py-10 text-center text-xs text-muted">
      No networks are available to you right now. If that looks wrong, contact support.
    </p>
  </div>
</template>
