<script setup>
import { ref, onMounted } from 'vue'
import { adminApi } from '../../services/api'
import { toast } from '../../services/toast'

const siteStatus = ref(null)
const siteSaving = ref(false)
const siteLoading = ref(false)
const siteError = ref('')

const loadSiteStatus = async () => {
  siteLoading.value = true
  siteError.value = ''
  try {
    const res = await adminApi.getSiteStatus()
    siteStatus.value = res.data || res
  } catch (err) {
    siteStatus.value = null
    siteError.value = err?.message || 'Could not load the shop status.'
  } finally {
    siteLoading.value = false
  }
}

const toggleSite = async () => {
  if (!siteStatus.value || siteSaving.value) return

  const next = !siteStatus.value.closed
  const message = next
    ? 'Close the shop? Visitors will see the closure notice and no new orders can be placed.'
    : 'Open the shop? Customers can buy again immediately.'
  if (!window.confirm(message)) return

  siteSaving.value = true
  try {
    const res = await adminApi.setSiteStatus(next)
    siteStatus.value = res.data || res
    toast(next ? 'Shop closed.' : 'Shop opened.', 'success')
  } catch (err) {
    toast(err?.message || 'Could not change the shop status.', 'error')
  } finally {
    siteSaving.value = false
  }
}

const routingPolicy = ref(null)
const routingSaving = ref(false)
const routingLoading = ref(false)
const routingError = ref('')

const loadRoutingPolicy = async () => {
  routingLoading.value = true
  routingError.value = ''
  try {
    const res = await adminApi.getRoutingPolicy()
    routingPolicy.value = res.data || res
  } catch (err) {
    routingPolicy.value = null
    routingError.value = err?.message || 'Could not load the auto-routing switch.'
  } finally {
    routingLoading.value = false
  }
}

const toggleRouting = async () => {
  if (!routingPolicy.value || routingSaving.value) return

  const next = !routingPolicy.value.enabled
  const message = next
    ? 'Turn automatic provider fail-over back on? A failed order will move to the next provider in priority order.'
    : 'Turn automatic provider fail-over off? Orders will use only the first-priority provider and failures will go to Needs Review for manual provider selection.'
  if (!window.confirm(message)) return

  routingSaving.value = true
  try {
    const res = await adminApi.setRoutingPolicy(next)
    routingPolicy.value = res.data || res
    toast(next ? 'Auto-routing enabled.' : 'Auto-routing disabled.', 'success')
  } catch (err) {
    toast(err?.message || 'Could not change the auto-routing switch.', 'error')
  } finally {
    routingSaving.value = false
  }
}

onMounted(() => {
  loadSiteStatus()
  loadRoutingPolicy()
})
</script>

<template>
  <div class="space-y-5">
    <div>
      <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Settings</h1>
      <p class="text-xs font-medium text-muted">Switches that change how the shop and provider routing behave live.</p>
    </div>

    <div
      class="clay flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4 sm:px-5"
      :class="siteStatus
        ? (siteStatus.closed ? 'border-amber-200 bg-amber-50/70' : 'border-emerald-200 bg-emerald-50/60')
        : (siteError ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-surface')"
    >
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base font-black"
          :class="siteStatus
            ? (siteStatus.closed ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700')
            : (siteError ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500')"
          aria-hidden="true"
        >{{ siteStatus ? (siteStatus.closed ? '✕' : '✓') : (siteError ? '!' : '…') }}</span>
        <div>
          <p
            v-if="siteStatus"
            class="font-heading text-sm font-bold"
            :class="siteStatus.closed ? 'text-amber-900' : 'text-emerald-900'"
          >
            Shop is {{ siteStatus.closed ? 'closed' : 'open' }}
          </p>
          <p v-else-if="siteError" class="font-heading text-sm font-bold text-red-700">
            Shop status unavailable
          </p>
          <p v-else class="font-heading text-sm font-bold text-slate-500">
            Checking shop status…
          </p>
          <p
            v-if="siteStatus"
            class="text-[11px] font-medium"
            :class="siteStatus.closed ? 'text-amber-700' : 'text-emerald-700'"
          >
            <template v-if="siteStatus.updated_at">
              Last changed {{ siteStatus.updated_at }}<template v-if="siteStatus.updated_by"> by {{ siteStatus.updated_by }}</template>
            </template>
            <template v-else>Using the default from this build.</template>
          </p>
          <p v-else-if="siteError" class="text-[11px] font-medium text-red-600">
            {{ siteError }} — sign out and back in, then retry.
          </p>
          <p v-else class="text-[11px] font-medium text-slate-500">
            Asking the API for the live switch.
          </p>
        </div>
      </div>
      <button
        v-if="siteStatus"
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black text-white transition disabled:opacity-60"
        :class="siteStatus.closed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-500 hover:bg-amber-600'"
        :disabled="siteSaving"
        @click="toggleSite"
      >
        {{ siteSaving ? 'Saving…' : siteStatus.closed ? 'Open shop' : 'Close shop' }}
      </button>
      <button
        v-else
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black transition disabled:opacity-60"
        :class="siteError ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-100 text-slate-500'"
        :disabled="siteLoading"
        @click="loadSiteStatus"
      >
        {{ siteLoading ? 'Checking…' : 'Retry' }}
      </button>
    </div>

    <div
      class="clay flex flex-wrap items-center justify-between gap-3 rounded-3xl border p-4 sm:px-5"
      :class="routingPolicy
        ? (routingPolicy.enabled ? 'border-emerald-200 bg-emerald-50/60' : 'border-amber-200 bg-amber-50/70')
        : (routingError ? 'border-red-200 bg-red-50/60' : 'border-slate-200 bg-surface')"
    >
      <div class="flex items-center gap-3">
        <span
          class="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-base font-black"
          :class="routingPolicy
            ? (routingPolicy.enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700')
            : (routingError ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500')"
          aria-hidden="true"
        >{{ routingPolicy ? (routingPolicy.enabled ? '↻' : '✕') : (routingError ? '!' : '…') }}</span>
        <div>
          <p
            v-if="routingPolicy"
            class="font-heading text-sm font-bold"
            :class="routingPolicy.enabled ? 'text-emerald-900' : 'text-amber-900'"
          >
            Auto-routing is {{ routingPolicy.enabled ? 'on' : 'off' }}
          </p>
          <p v-else-if="routingError" class="font-heading text-sm font-bold text-red-700">
            Auto-routing status unavailable
          </p>
          <p v-else class="font-heading text-sm font-bold text-slate-500">
            Checking auto-routing status…
          </p>
          <p
            v-if="routingPolicy"
            class="text-[11px] font-medium"
            :class="routingPolicy.enabled ? 'text-emerald-700' : 'text-amber-700'"
          >
            <template v-if="routingPolicy.enabled">
              Failed orders move to the next provider in priority order.
            </template>
            <template v-else>
              First-priority provider only; failures go to Needs Review.
            </template>
            <template v-if="routingPolicy.updated_at">
              <br>Last changed {{ routingPolicy.updated_at }}<template v-if="routingPolicy.updated_by"> by {{ routingPolicy.updated_by }}</template>
            </template>
          </p>
          <p v-else-if="routingError" class="text-[11px] font-medium text-red-600">
            {{ routingError }} — sign out and back in, then retry.
          </p>
          <p v-else class="text-[11px] font-medium text-slate-500">
            Asking the API for the live switch.
          </p>
        </div>
      </div>
      <button
        v-if="routingPolicy"
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black text-white transition disabled:opacity-60"
        :class="routingPolicy.enabled ? 'bg-amber-500 hover:bg-amber-600' : 'bg-emerald-600 hover:bg-emerald-700'"
        :disabled="routingSaving"
        @click="toggleRouting"
      >
        {{ routingSaving ? 'Saving…' : routingPolicy.enabled ? 'Turn off' : 'Turn on' }}
      </button>
      <button
        v-else
        type="button"
        class="rounded-xl px-4 py-2 text-xs font-black transition disabled:opacity-60"
        :class="routingError ? 'bg-red-600 text-white hover:bg-red-700' : 'bg-slate-100 text-slate-500'"
        :disabled="routingLoading"
        @click="loadRoutingPolicy"
      >
        {{ routingLoading ? 'Checking…' : 'Retry' }}
      </button>
    </div>
  </div>
</template>
