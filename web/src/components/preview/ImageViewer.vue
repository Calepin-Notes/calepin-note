<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronLeft, ChevronRight, Trash2, X } from 'lucide-vue-next'
import { useModalDialog } from '@/composables/useModalDialog'
import type { ViewerImage } from '@/composables/usePreviewImages'
import BaseButton from '@/components/base/BaseButton.vue'
import BaseIconButton from '@/components/base/BaseIconButton.vue'

/**
 * Full-size view of an image of the preview (SPEC §8.3): a modal dialog
 * (focus kept inside, Escape closes, focus back to the image afterwards),
 * arrows to move between the note's images, the alt text as caption.
 */
interface Props {
  images: readonly ViewerImage[]
  /** Index of the image shown; null while the viewer is closed. */
  index: number | null
  /** The note cannot be changed (trash): no delete button. */
  readOnly?: boolean
}

const props = withDefaults(defineProps<Props>(), { readOnly: false })
const emit = defineEmits<{ close: []; move: [index: number]; delete: [id: string] }>()
const { t } = useI18n()
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()
const confirming = ref(false)
const confirmation = ref<HTMLElement | null>(null)

const image = computed(() => (props.index === null ? null : (props.images[props.index] ?? null)))
const caption = computed(() => image.value?.alt || t('editor.image.viewer.fallbackName'))
const hasMany = computed(() => props.images.length > 1)

useModalDialog(dialog, { isOpen: () => image.value !== null, onClosed: () => emit('close') })

watch(image, () => (confirming.value = false))
// Keyboard and screen-reader users land on the question when it appears.
watch(confirming, async (value) => {
  if (!value) return
  await nextTick()
  confirmation.value?.focus()
})

function move(step: number): void {
  if (props.index === null || !hasMany.value) return
  emit('move', (props.index + step + props.images.length) % props.images.length)
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'ArrowLeft') move(-1)
  else if (event.key === 'ArrowRight') move(1)
  else return
  event.preventDefault()
}

function confirmDelete(): void {
  if (image.value) emit('delete', image.value.id)
}
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="m-auto max-h-[calc(100dvh-2rem)] w-[min(64rem,calc(100vw-2rem))] rounded-card border border-line bg-page p-3 text-ink backdrop:bg-scrim/60"
    data-testid="image-viewer"
    @keydown="onKeydown"
  >
    <div v-if="image" class="flex flex-col gap-2">
      <div class="flex items-center justify-between gap-2">
        <h2 :id="titleId" class="min-w-0 truncate text-base font-semibold">{{ caption }}</h2>
        <div class="flex items-center gap-1">
          <span v-if="hasMany" class="text-xs text-ink-soft" aria-live="polite">
            {{
              t('editor.image.viewer.position', {
                current: (props.index ?? 0) + 1,
                total: props.images.length,
              })
            }}
          </span>
          <BaseIconButton :label="t('editor.image.viewer.close')" @click="emit('close')">
            <X class="size-4" aria-hidden="true" />
          </BaseIconButton>
        </div>
      </div>
      <div class="flex items-center gap-2">
        <BaseIconButton v-if="hasMany" :label="t('editor.image.viewer.previous')" @click="move(-1)">
          <ChevronLeft class="size-4" aria-hidden="true" />
        </BaseIconButton>
        <img
          :src="image.src"
          alt=""
          class="mx-auto max-h-[70dvh] min-w-0 flex-1 object-contain"
          data-testid="image-viewer-image"
        />
        <BaseIconButton v-if="hasMany" :label="t('editor.image.viewer.next')" @click="move(1)">
          <ChevronRight class="size-4" aria-hidden="true" />
        </BaseIconButton>
      </div>
      <div v-if="!props.readOnly" class="flex flex-wrap items-center justify-end gap-2">
        <template v-if="confirming">
          <p ref="confirmation" tabindex="-1" class="text-ui" role="alert">
            {{
              image.alt
                ? t('editor.image.viewer.deleteConfirmNamed', { name: image.alt })
                : t('editor.image.viewer.deleteConfirm')
            }}
          </p>
          <BaseButton variant="secondary" @click="confirming = false">{{
            t('editor.image.viewer.cancel')
          }}</BaseButton>
          <BaseButton variant="danger" @click="confirmDelete">{{
            t('editor.image.viewer.confirmDelete')
          }}</BaseButton>
        </template>
        <BaseButton v-else variant="secondary" @click="confirming = true">
          <Trash2 class="size-4" aria-hidden="true" />
          {{ t('editor.image.viewer.delete') }}
        </BaseButton>
      </div>
    </div>
  </dialog>
</template>
