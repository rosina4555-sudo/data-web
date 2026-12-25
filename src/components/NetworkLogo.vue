<script setup>
import { computed } from 'vue'
import { NETWORK_SHORT } from '../site'

const props = defineProps({
  code: { type: String, required: true },
  size: { type: Number, default: 48 },
  // 'brand' = full-colour mark for a light tile, 'light' = white mark for a
  // coloured card.
  tone: { type: String, default: 'brand' },
  // Fill the parent box instead of a fixed pixel size.
  fill: { type: Boolean, default: false },
})

const key = computed(() => {
  const c = (props.code || '').toUpperCase()
  if (c === 'AT') return 'AIRTELTIGO'
  return ['MTN', 'AIRTELTIGO', 'TELECEL', 'EXPRESS'].includes(c) ? c : 'OTHER'
})

const short = computed(() => NETWORK_SHORT[props.code] || props.code)

const tigoInk = computed(() => (props.tone === 'light' ? '#ffffff' : '#1b4dff'))
const telecelInk = computed(() => (props.tone === 'light' ? '#ffffff' : '#e4002b'))
const telecelT = computed(() => (props.tone === 'light' ? '#e4002b' : '#ffffff'))
const boxStyle = computed(() =>
  props.fill
    ? {}
    : {
        width: props.size + 'px',
        height: Math.round(props.size * 0.72) + 'px',
      },
)
const fillClass = computed(() => (props.fill ? 'h-full w-full' : 'shrink-0'))
</script>

<template>
  <!-- MTN: yellow oval with black ring and wordmark -->
  <svg
    v-if="key === 'MTN'"
    :style="boxStyle"
    viewBox="0 0 120 84"
    role="img"
    aria-label="MTN"
    :class="fillClass"
  >
    <ellipse cx="60" cy="42" rx="53" ry="33" fill="#ffcb05" stroke="#111111" stroke-width="5.5" />
    <text
      x="60"
      y="53"
      text-anchor="middle"
      font-family="Arial Black, Arial, Helvetica, sans-serif"
      font-size="32"
      font-weight="900"
      letter-spacing="-1.5"
      fill="#111111"
    >MTN</text>
  </svg>

  <!-- Tigo: lowercase wordmark with smile arc -->
  <svg
    v-else-if="key === 'AIRTELTIGO'"
    :style="boxStyle"
    viewBox="0 0 120 84"
    role="img"
    aria-label="Tigo"
    :class="fillClass"
  >
    <text
      x="60"
      y="53"
      text-anchor="middle"
      font-family="Arial Rounded MT Bold, Arial, Helvetica, sans-serif"
      font-size="44"
      font-weight="800"
      letter-spacing="-2"
      :fill="tigoInk"
    >tigo</text>
    <path
      d="M16 59 Q60 84 104 59"
      fill="none"
      :stroke="tigoInk"
      stroke-width="7"
      stroke-linecap="round"
    />
    <path
      d="M46 20 Q64 4 86 14"
      fill="none"
      :stroke="tigoInk"
      stroke-width="6"
      stroke-linecap="round"
    />
  </svg>

  <!-- Telecel: circle monogram above the wordmark -->
  <svg
    v-else-if="key === 'TELECEL'"
    :style="boxStyle"
    viewBox="0 0 120 84"
    role="img"
    aria-label="Telecel"
    :class="fillClass"
  >
    <circle cx="60" cy="27" r="19" :fill="telecelInk" />
    <text
      x="60"
      y="37"
      text-anchor="middle"
      font-family="Arial, Helvetica, sans-serif"
      font-size="30"
      font-weight="900"
      :fill="telecelT"
    >t</text>
    <text
      x="60"
      y="75"
      text-anchor="middle"
      font-family="Arial, Helvetica, sans-serif"
      font-size="27"
      font-weight="800"
      letter-spacing="-1.5"
      :fill="telecelInk"
    >telecel</text>
  </svg>

  <!-- Express: lightning bolt -->
  <svg
    v-else-if="key === 'EXPRESS'"
    viewBox="0 0 120 120"
    :style="boxStyle"
    aria-label="Express"
  >
    <path
      d="M68 12 28 68h26l-8 40 46-58H64l4-38Z"
      :fill="tone === 'light' ? '#ffffff' : '#f59e0b'"
      stroke="none"
    />
  </svg>

  <!-- Unknown network: initials tile -->
  <div
    v-else
    class="flex shrink-0 items-center justify-center rounded-xl bg-brand font-heading font-bold tracking-tight text-white select-none"
    :class="{ 'h-full w-full shrink': fill }"
    :style="{
      ...(fill
        ? {}
        : {
            width: Math.round(size * 0.72) + 'px',
            height: Math.round(size * 0.72) + 'px',
          }),
      fontSize: Math.round(size * 0.22) + 'px',
    }"
  >
    {{ short }}
  </div>
</template>
