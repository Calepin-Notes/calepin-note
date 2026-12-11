<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { create } from 'qrcode'
import { qrColors, qrDrawing } from '@/helpers/qr_code'
import BaseAlert from '@/components/base/BaseAlert.vue'

interface Props {
  /** Text to encode (the `otpauth://` address of the enrolment). */
  value: string
  /** Text alternative of the picture. */
  label: string
}

/**
 * QR code drawn in the browser (the secret goes to no service), always
 * dark on light with its quiet zone so that it scans in every color theme.
 * Loaded on demand (`components/lazy.ts`): the `qrcode` package stays out
 * of the main chunk. The key shown next to it is its text equivalent.
 */
const props = defineProps<Props>()
const { t } = useI18n()

/** `null` when the text cannot be encoded (far longer than any enrolment address). */
const drawing = computed(() => {
  try {
    return qrDrawing(create(props.value, { errorCorrectionLevel: 'M' }).modules)
  } catch {
    return null
  }
})
</script>

<template>
  <svg
    v-if="drawing"
    role="img"
    :aria-label="props.label"
    :viewBox="`0 0 ${drawing.side} ${drawing.side}`"
    shape-rendering="crispEdges"
    class="size-56 max-w-full self-center rounded-control"
    data-testid="two-factor-qr"
  >
    <rect :width="drawing.side" :height="drawing.side" :fill="qrColors.light" />
    <path :d="drawing.path" :fill="qrColors.dark" />
  </svg>
  <BaseAlert v-else>{{ t('settings.security.setup.qrFailed') }}</BaseAlert>
</template>
