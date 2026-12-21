<script setup>
/**
 * Short guide for sellers: how to open and set up a store.
 * Reached from the "How to set up your store" button on the store login page.
 * Public, like the store login page itself.
 */
import Logo from '../components/Logo.vue'

// Paste the Google Drive share link here. The form below accepts either the
// sharing link (https://drive.google.com/file/d/FILE_ID/view?usp=sharing) or
// the preview link, and turns it into an embeddable player URL.
const DRIVE_LINK = 'https://drive.google.com/file/d/1tudR6GLcIyVuLjpwdPfaA6bY_vtSUKMj/view?usp=drivesdk'

const embedUrl = (() => {
  if (!DRIVE_LINK) return ''
  const id = DRIVE_LINK.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1] || DRIVE_LINK.match(/[?&]id=([a-zA-Z0-9_-]+)/)?.[1]
  return id ? `https://drive.google.com/file/d/${id}/preview` : DRIVE_LINK
})()
</script>

<template>
  <div class="flex min-h-screen flex-col items-center px-4 py-10 text-ink">
    <div class="mb-6 flex flex-col items-center gap-2">
      <Logo :size="40" :text-class="'text-2xl font-heading font-bold tracking-tight'" />
      <p class="text-xs font-semibold tracking-widest text-muted uppercase">Seller guide</p>
    </div>

    <div class="clay w-full max-w-2xl overflow-hidden rounded-3xl bg-surface">
      <div class="bg-gradient-to-br from-brand-dark via-brand to-accent px-5 py-6 text-white sm:px-8 sm:py-8">
        <p class="text-[10px] font-bold tracking-[0.14em] text-white/75 uppercase">Open a store</p>
        <h1 class="font-heading mt-2 text-xl leading-tight font-bold tracking-tight sm:text-3xl">
          How to create and set up your store
        </h1>
        <p class="mt-2 max-w-lg text-sm leading-relaxed text-white/85">
          Sell data bundles under your own name in a few minutes. Watch the short video below, then follow the steps.
        </p>
      </div>

      <div class="px-5 py-6 sm:px-8 sm:py-8">
        <!-- Video -->
        <div class="overflow-hidden rounded-2xl border border-brand/10 bg-bg shadow-sm">
          <div v-if="embedUrl" class="relative aspect-video w-full">
            <iframe
              :src="embedUrl"
              title="How to create and set up your store"
              class="absolute inset-0 h-full w-full"
              allow="autoplay; fullscreen"
              allowfullscreen
            ></iframe>
          </div>
          <div v-else class="flex aspect-video w-full flex-col items-center justify-center gap-2 px-4 text-center">
            <span class="flex h-14 w-14 items-center justify-center rounded-full bg-brand/10 text-brand">
              <svg class="ml-1 h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7Z" /></svg>
            </span>
            <p class="font-heading text-sm font-bold text-brand-dark">Video coming soon</p>
            <p class="text-xs text-muted">The setup video will appear here shortly.</p>
          </div>
        </div>

        <!-- Short steps -->
        <div class="mt-6 grid gap-3 sm:grid-cols-3">
          <div class="rounded-2xl border border-brand/10 bg-bg p-4">
            <p class="font-heading text-sm font-bold text-brand-dark">1 · Open your shop</p>
            <p class="mt-1 text-xs leading-relaxed text-muted">Enter your shop name, email and password, then tap Create my shop.</p>
          </div>
          <div class="rounded-2xl border border-brand/10 bg-bg p-4">
            <p class="font-heading text-sm font-bold text-brand-dark">2 · Set your prices</p>
            <p class="mt-1 text-xs leading-relaxed text-muted">Choose the bundles you want to sell and add your own profit to each price.</p>
          </div>
          <div class="rounded-2xl border border-brand/10 bg-bg p-4">
            <p class="font-heading text-sm font-bold text-brand-dark">3 · Share and earn</p>
            <p class="mt-1 text-xs leading-relaxed text-muted">Share your shop link. Customers buy from you and you withdraw what you earn.</p>
          </div>
        </div>

        <div class="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
          <a
            href="#/stores"
            class="clay-btn-gold inline-flex w-full items-center justify-center rounded-2xl bg-gradient-to-r from-accent to-accent-dark px-5 py-3.5 text-sm font-bold tracking-wide text-white transition hover:brightness-110 sm:w-auto"
          >
            Create my shop
          </a>
          <a
            href="#/stores"
            class="inline-flex w-full items-center justify-center rounded-2xl px-5 py-3 text-sm font-semibold text-muted transition hover:bg-brand-soft hover:text-brand-dark sm:w-auto"
          >
            Back to sign in
          </a>
        </div>
      </div>
    </div>

    <a href="#/" class="mt-6 text-xs font-semibold text-muted hover:text-brand">← Back to DataPadi</a>
  </div>
</template>
