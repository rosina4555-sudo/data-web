<script setup>
import { ref, computed, watch } from 'vue'
import { api } from '../services/api'
import { storefrontApi } from '../services/storeApi'
import { openPaystack } from '../services/payment'
import { currencyGH } from '../utils/format'
import { toast } from '../services/toast'
import NetworkLogo from '../components/NetworkLogo.vue'
import Logo from '../components/Logo.vue'
import SiteHeader from '../components/SiteHeader.vue'
import StoreHeader from '../components/store/StoreHeader.vue'

const props = defineProps({
  slug: { type: String, default: '' }, // when present, storefront mode
})

const loading = ref(true)
const error = ref('')
const offer = ref(null)
const store = ref(null)
const submitting = ref(false)
const paying = ref(false)
const done = ref(null)
const pendingRef = ref('')

const form = ref({
  full_name: '',
  phone_number: '',
  ghana_card_number: '',
  date_of_birth: '',
  location: '',
  region: '',
  occupation: '',
  email: '',
})

const isStore = computed(() => !!props.slug)

const GHANA_REGIONS = [
  'Ahafo', 'Ashanti', 'Bono', 'Bono East', 'Central', 'Eastern', 'Greater Accra',
  'North East', 'Northern', 'Oti', 'Savannah', 'Upper East', 'Upper West', 'Volta',
  'Western', 'Western North',
]

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    if (isStore.value) {
      const [profile, afa] = await Promise.all([
        storefrontApi.get(props.slug),
        storefrontApi.afa(props.slug),
      ])
      store.value = profile.store
      offer.value = afa.data?.available ? afa.data : null
      if (!offer.value) error.value = 'AFA registration is not available on this shop right now.'
    } else {
      const res = await api.getAfaOffer()
      offer.value = res.data?.available ? res.data : null
      if (!offer.value) error.value = 'AFA registration is not available right now.'
    }
  } catch (e) {
    error.value = e?.message || 'Could not load AFA registration.'
  } finally {
    loading.value = false
  }
}

watch(() => props.slug, load, { immediate: true })

const goBack = () => {
  window.location.hash = isStore.value ? `#/s/${encodeURIComponent(props.slug)}` : '#/'
}

const pollPaid = async (ref) => {
  for (let i = 0; i < 15; i++) {
    await new Promise((r) => setTimeout(r, 2000))
    try {
      const res = isStore.value
        ? await storefrontApi.getAfaRegistration(props.slug, ref)
        : await api.getAfaRegistration(ref)
      if (res?.data?.payment_status === 'paid') return res.data
    } catch (_) { /* keep polling */ }
  }
  return null
}

const startPayment = async (ref) => {
  paying.value = true
  try {
    const initRes = isStore.value
      ? await storefrontApi.initAfaPayment(props.slug, ref, form.value.email || null)
      : await api.initAfaPayment(ref, form.value.email || null)

    if (initRes?.payment?.status === 'paid' || initRes?.data?.payment_status === 'paid') {
      done.value = initRes.data || { reference: ref }
      toast('Payment confirmed. Registration submitted.', 'success')
      return
    }

    const accessCode = initRes?.payment?.access_code
    if (!accessCode) throw new Error('Payment could not be started. Please try again.')

    await openPaystack({
      accessCode,
      onClose: () => {},
    })

    const paid = await pollPaid(ref)
    if (paid) {
      done.value = paid
      toast('Payment confirmed. Registration submitted.', 'success')
    } else {
      toast('Payment received check in progress. If you were charged, use the reference to confirm.', 'warning')
      // show reference so user is not stuck
      done.value = { reference: ref, payment_status: 'pending_confirmation' }
    }
  } finally {
    paying.value = false
  }
}

const submit = async () => {
  if (submitting.value || paying.value) return
  const f = form.value
  if (!f.full_name || !f.phone_number || !f.ghana_card_number || !f.date_of_birth || !f.location || !f.region || !f.email) {
    toast('Please fill all fields, including email for payment receipt.', 'error')
    return
  }
  submitting.value = true
  try {
    const payload = {
      full_name: f.full_name,
      phone_number: f.phone_number,
      ghana_card_number: f.ghana_card_number,
      date_of_birth: f.date_of_birth,
      location: f.location,
      region: f.region,
      occupation: f.occupation || undefined,
    }
    const res = isStore.value
      ? await storefrontApi.createAfa(props.slug, payload)
      : await api.submitAfaRegistration(payload)
    const ref = res?.data?.reference
    if (!ref) throw new Error('Registration could not be created.')
    pendingRef.value = ref
    await startPayment(ref)
  } catch (e) {
    if (e?.message !== 'Payment cancelled') {
      toast(e?.message || 'Could not complete registration.', 'error')
    } else {
      toast('Payment cancelled. Your registration is saved; you can pay to complete it.', 'warning')
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div class="flex min-h-screen flex-col text-ink">
    <StoreHeader v-if="isStore" :slug="slug" :name="store?.name || ''" :whatsapp="store?.whatsapp || ''" />
    <SiteHeader v-else />

    <main class="flex-1">
      <div v-if="loading" class="flex items-center justify-center py-24">
        <div class="h-8 w-8 animate-spin rounded-full border-4 border-brand/15 border-t-brand"></div>
      </div>

      <section v-else-if="error" class="mx-auto max-w-md px-4 py-12">
        <div class="clay rounded-3xl bg-surface px-6 py-12 text-center">
          <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <svg class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
          </div>
          <h1 class="mt-4 font-heading text-lg font-bold text-brand-dark">AFA unavailable</h1>
          <p class="mt-1 text-sm text-muted">{{ error }}</p>
          <button type="button" class="clay-btn mt-5 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white" @click="goBack">Back</button>
        </div>
      </section>

      <template v-else>
        <section class="relative">
          <div class="bg-gradient-to-r from-[#ffe45e] via-[#ffcc00] to-[#ffb000] px-4 pt-4 pb-16 sm:px-6">
            <div class="mx-auto max-w-2xl">
              <button type="button" aria-label="Back" class="mb-4 flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/25 text-[#17140c] transition hover:bg-white/35" @click="goBack">
                <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <div class="flex items-center gap-3">
                <div class="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-white/20 p-1 sm:h-[4.5rem] sm:w-[4.5rem]">
                  <NetworkLogo fill code="MTN" />
                </div>
                <div class="min-w-0">
                  <p class="text-[10px] font-extrabold tracking-widest text-[#17140c]/70 uppercase">MTN</p>
                  <h1 class="font-heading text-xl leading-tight font-bold text-[#17140c] sm:text-2xl">AFA Registration</h1>
                  <p class="text-xs font-medium text-[#17140c]/75 sm:text-sm">Registration processed within 3 working days</p>
                </div>
                <div class="ml-auto hidden shrink-0 rounded-2xl bg-white/25 px-4 py-2 text-right sm:block">
                  <p class="text-[10px] font-bold tracking-wider text-[#17140c]/70 uppercase">Price</p>
                  <p class="font-heading text-lg font-bold text-[#17140c]">{{ currencyGH((offer.price_minor || 0) / 100) }}</p>
                </div>
              </div>
            </div>
          </div>

          <div class="mx-auto -mt-12 max-w-2xl px-4 pb-16 sm:px-6">
            <div class="clay overflow-hidden rounded-t-3xl bg-surface">
              <div class="border-b border-brand/10 px-5 py-4">
                <h2 class="font-heading text-base font-bold text-brand-dark">Registration details</h2>
                <p class="text-[11px] font-medium text-muted">Fill in your details and pay the registration fee to complete your AFA submission. Your registration is processed within 3 working days after payment.</p>
                <p class="mt-2 inline-flex rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700 sm:hidden">Price: {{ currencyGH((offer.price_minor || 0) / 100) }}</p>
              </div>

              <div v-if="done" class="px-5 py-10 text-center">
                <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full" :class="done.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-600' : 'bg-amber-50 text-amber-600'">
                  <svg v-if="done.payment_status === 'paid'" class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                  <svg v-else class="h-7 w-7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>
                </div>
                <h3 class="mt-4 font-heading text-lg font-bold text-brand-dark">{{ done.payment_status === 'paid' ? 'Registration submitted' : 'Payment confirmation pending' }}</h3>
                <p class="mt-1 text-sm text-muted">Reference: <span class="font-semibold text-brand-dark">{{ done.reference }}</span></p>
                <p class="mt-2 text-xs text-muted">{{ done.payment_status === 'paid' ? 'Payment confirmed. We’ll process your registration within 3 working days.' : 'If you completed payment, confirmation may take a moment. Keep your reference.' }}</p>
                <button type="button" class="clay-btn mt-5 rounded-xl bg-gradient-to-r from-brand to-brand-dark px-4 py-2.5 text-xs font-bold text-white" @click="goBack">Back to shop</button>
              </div>

              <form v-else class="space-y-4 p-5" @submit.prevent="submit">
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Full name</span>
                  <input v-model="form.full_name" type="text" required maxlength="120" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="As on Ghana Card" />
                </label>
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Phone number</span>
                  <input v-model="form.phone_number" type="tel" required maxlength="30" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="024XXXXXXX" />
                </label>
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Ghana Card number</span>
                  <input v-model="form.ghana_card_number" type="text" required maxlength="40" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="GHA-XXXXXXXXX-X" />
                </label>
                <div class="grid gap-4 sm:grid-cols-2">
                  <label class="block">
                    <span class="text-xs font-bold text-brand-dark">Date of birth</span>
                    <input v-model="form.date_of_birth" type="date" required class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" />
                  </label>
                  <label class="block">
                    <span class="text-xs font-bold text-brand-dark">Region</span>
                    <select v-model="form.region" required class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none">
                      <option value="" disabled>Select region</option>
                      <option v-for="r in GHANA_REGIONS" :key="r" :value="r">{{ r }}</option>
                    </select>
                  </label>
                </div>
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Location / Town</span>
                  <input v-model="form.location" type="text" required maxlength="120" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="Your town or location" />
                </label>
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Occupation <span class="font-normal text-muted">(optional)</span></span>
                  <input v-model="form.occupation" type="text" maxlength="80" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="e.g. student, trader" />
                </label>
                <label class="block">
                  <span class="text-xs font-bold text-brand-dark">Email address (for payment receipt)</span>
                  <input v-model="form.email" type="email" required maxlength="120" class="clay-well mt-1 w-full rounded-xl bg-bg px-3.5 py-3 text-sm outline-none" placeholder="you@example.com" />
                </label>

                <div class="flex items-center justify-between gap-3 rounded-2xl bg-brand-soft/50 px-4 py-3">
                  <div>
                    <p class="text-xs font-bold text-brand-dark">AFA registration fee</p>
                    <p class="text-[11px] text-muted">Payment is required before submission is completed.</p>
                  </div>
                  <p class="font-heading text-lg font-bold text-brand-dark">{{ currencyGH((offer.price_minor || 0) / 100) }}</p>
                </div>

                <button type="submit" :disabled="submitting || paying" class="clay-btn w-full rounded-2xl bg-gradient-to-r from-[#ffcc00] to-[#ffb000] px-5 py-3.5 text-sm font-extrabold text-[#17140c] transition disabled:opacity-60">
                  {{ (submitting || paying) ? 'Processing payment…' : `Pay ${currencyGH((offer.price_minor || 0) / 100)} & submit` }}
                </button>
                <p v-if="pendingRef" class="text-center text-[11px] text-muted">Reference: <span class="font-semibold">{{ pendingRef }}</span></p>
              </form>
            </div>

            <footer class="mt-6 rounded-3xl border border-brand/10 bg-surface px-5 py-5 text-center">
              <div class="flex items-center justify-center gap-2 text-xs font-semibold text-muted">
                <Logo :size="18" :text-class="'text-sm font-heading font-bold tracking-tight'" />
                <span aria-hidden="true">·</span>
                <span>AFA registration</span>
              </div>
            </footer>
          </div>
        </section>
      </template>
    </main>
  </div>
</template>
