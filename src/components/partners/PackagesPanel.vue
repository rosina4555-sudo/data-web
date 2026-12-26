<script setup>
import { ref, onMounted } from 'vue'
import { partnerApi } from '../../services/partnerApi'
import { money } from '../../utils/partners'
import { toast } from '../../services/toast'
import Pagination from '../admin/Pagination.vue'
import LoadError from '../LoadError.vue'

const rows = ref([])
const meta = ref({ current_page: 1, last_page: 1, total: 0 })
const loading = ref(true)
const error = ref('')
const q = ref('')
const category = ref('')
const active = ref('')
const busyId = ref(null)

const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const params = { page: meta.value.current_page, per_page: 20 }
    if (q.value) params.q = q.value
    if (category.value) params.category = category.value
    if (active.value) params.active = active.value
    const res = await partnerApi.getPackages(params)
    rows.value = res.data || []
    meta.value = res.meta || meta.value
  } catch (err) {
    error.value = err?.message || 'Could not load packages.'
  } finally {
    loading.value = false
  }
}

const resetPage = () => {
  meta.value = { current_page: 1, last_page: 1, total: 0 }
  load()
}

const toggle = async (pkg) => {
  busyId.value = pkg.id
  try {
    await partnerApi.updatePackage(pkg.id, { is_active: !pkg.is_active })
    toast(`${pkg.name} ${pkg.is_active ? 'hidden' : 'listed'}.`, 'success')
    await load()
  } catch (err) {
    toast(err?.message || 'Could not update package.', 'error')
  } finally {
    busyId.value = null
  }
}

onMounted(load)
</script>

<template>
  <div class="space-y-4">
    <div class="clay flex flex-wrap items-end justify-between gap-3 rounded-2xl bg-surface p-4 sm:p-5">
      <div>
        <h1 class="font-heading text-lg font-bold tracking-tight text-brand-dark">Packages</h1>
        <p class="mt-0.5 text-xs text-muted">Switch any bundle on or off for every channel. {{ meta.total }} total.</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <input
          v-model="q"
          type="search"
          placeholder="Find bundle…"
          class="clay-well rounded-xl bg-bg px-3 py-2 text-xs font-medium text-brand-dark outline-none sm:w-44"
          @keyup.enter="resetPage"
        />
        <select v-model="category" class="clay-well rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none" @change="resetPage">
          <option value="">All categories</option>
          <option value="normal">Normal</option>
          <option value="express">Express</option>
        </select>
        <select v-model="active" class="clay-well rounded-xl bg-bg px-3 py-2 text-xs font-semibold text-brand-dark outline-none" @change="resetPage">
          <option value="">All statuses</option>
          <option value="1">Live</option>
          <option value="0">Hidden</option>
        </select>
        <button type="button" class="clay-btn rounded-xl bg-gradient-to-r from-brand to-brand-dark px-3 py-2 text-xs font-extrabold text-white" @click="resetPage">Filter</button>
      </div>
    </div>

    <LoadError :error="error" :busy="loading" @retry="load" />

    <div v-if="!loading && !error && rows.length" class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
      <div v-for="p in rows" :key="p.id" class="clay flex flex-col rounded-2xl bg-surface p-4">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="rounded bg-brand-soft px-1.5 py-0.5 text-[10px] font-extrabold text-brand">{{ p.network?.code }}</span>
              <span v-if="p.category === 'express'" class="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-700">EXPRESS</span>
              <span class="rounded-full px-2 py-0.5 text-[10px] font-extrabold" :class="p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'">
                {{ p.is_active ? 'Live' : 'Hidden' }}
              </span>
            </div>
            <h2 class="mt-2 truncate font-heading text-sm font-bold text-brand-dark">{{ p.name }}</h2>
          </div>
          <p class="shrink-0 font-heading text-base font-black text-brand">{{ money(Math.round(Number(p.sell_price || 0) * 100)) }}</p>
        </div>
        <p class="mt-1 text-[11px] text-muted">
          {{ p.provider_package?.size_label || '—' }} · via {{ p.provider_package?.provider?.name || '—' }}
        </p>
        <div class="mt-4 flex gap-2">
          <button
            type="button"
            :disabled="busyId === p.id"
            class="flex-1 rounded-xl py-2 text-xs font-bold transition disabled:opacity-50"
            :class="p.is_active ? 'bg-slate-100 text-slate-600 hover:bg-slate-200' : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'"
            @click="toggle(p)"
          >
            {{ busyId === p.id ? 'Saving…' : p.is_active ? 'Switch off' : 'Switch on' }}
          </button>
        </div>
      </div>
    </div>

    <div v-else-if="!loading && !error" class="clay rounded-2xl bg-surface py-12 text-center text-xs text-muted">
      No packages match these filters.
    </div>

    <Pagination :page="meta.current_page" :total-pages="meta.last_page" :total="meta.total" @update:page="(p) => { meta.current_page = p; load() }" />
  </div>
</template>
