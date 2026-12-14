<script setup>
import { ref } from 'vue'
import { getAdmin } from '../services/api'
import { logout } from '../services/auth'
import Logo from '../components/Logo.vue'
import FeeSharePanel from '../components/admin/FeeSharePanel.vue'

const adminInfo = ref(getAdmin())
</script>

<template>
  <div class="flex min-h-screen flex-col bg-brand-dark/[0.03] text-ink">
    <header class="sticky top-0 z-40 border-b border-brand/10 bg-surface/95 backdrop-blur-md">
      <div class="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:h-16">
        <div class="flex min-w-0 items-center gap-3">
          <Logo :size="24" :text-class="'text-base font-heading font-bold tracking-tight sm:text-lg'" />
          <span class="rounded-full bg-brand/10 px-2.5 py-0.5 text-[10px] font-extrabold tracking-widest text-brand uppercase">Admin</span>
          <span v-if="adminInfo?.email" class="hidden truncate text-xs font-medium text-muted sm:inline">{{ adminInfo.email }}</span>
        </div>
        <div class="flex items-center gap-2">
          <a
            href="#/admin"
            class="hidden rounded-lg px-2 py-1 text-xs font-semibold text-ink/55 transition hover:bg-brand/5 hover:text-brand sm:inline"
          >
            Admin console
          </a>
          <button
            type="button"
            class="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-red-500/70 transition hover:bg-red-50 hover:text-red-600"
            @click="logout()"
          >
            <svg class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
            Logout
          </button>
        </div>
      </div>
    </header>
    <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:py-7">
      <FeeSharePanel />
    </main>
  </div>
</template>
