<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Copy, Download } from 'lucide-vue-next'
import { brand } from '@calepin/shared/brand'
import { useCopy } from '@/composables/useCopy'
import { downloadBlob } from '@/helpers/download'
import { recoveryCodesText } from '@/helpers/two_factor'
import BaseAlert from '@/components/base/BaseAlert.vue'
import BaseButton from '@/components/base/BaseButton.vue'

interface Props {
  codes: string[]
}

/**
 * Recovery codes just created, shown this one time: to copy or to download
 * as a text file. They only live in the memory of the dialog showing them.
 */
const props = defineProps<Props>()
const { t } = useI18n()
const { copy } = useCopy()
const root = ref<HTMLElement | null>(null)

function download(): void {
  const text = recoveryCodesText(props.codes, t('settings.security.codes.fileHeading', { name: brand.name }))
  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), `${brand.slug}-recovery-codes.txt`)
}

/** For the dialog, which brings the focus here when the codes replace its form. */
defineExpose({ focus: () => root.value?.focus() })
</script>

<template>
  <section
    ref="root"
    tabindex="-1"
    :aria-label="t('settings.security.codes.title')"
    class="flex flex-col gap-3 outline-none"
    data-testid="recovery-codes"
  >
    <BaseAlert>{{ t('settings.security.codes.intro') }}</BaseAlert>
    <ul class="grid grid-cols-2 gap-x-4 gap-y-1 rounded-code bg-white p-3 font-mono text-sm text-cocoa">
      <li v-for="code in props.codes" :key="code" data-testid="recovery-code">{{ code }}</li>
    </ul>
    <div class="flex flex-wrap gap-2">
      <BaseButton variant="secondary" @click="copy(props.codes.join('\n'), 'recoveryCodes')">
        <Copy class="size-4" aria-hidden="true" />
        {{ t('settings.security.codes.copy') }}
      </BaseButton>
      <BaseButton variant="secondary" @click="download">
        <Download class="size-4" aria-hidden="true" />
        {{ t('settings.security.codes.download') }}
      </BaseButton>
    </div>
  </section>
</template>
