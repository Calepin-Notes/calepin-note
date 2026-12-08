<script setup lang="ts">
import { useI18n } from 'vue-i18n'

/**
 * Three-column layout (sidebar, note list, editor). The columns are empty
 * placeholders until phase 2 fills them.
 */
const { t } = useI18n()
</script>

<template>
  <div class="grid min-h-0 flex-1 grid-cols-1 gap-4 md:grid-cols-[16rem_20rem_1fr]">
    <aside :aria-label="t('app.shell.sidebar')" class="rounded-card bg-butter p-4">
      <h2 class="font-mono text-xs font-medium tracking-wider text-cocoa-soft uppercase">
        {{ t('app.shell.sidebar') }}
      </h2>
    </aside>
    <section :aria-label="t('app.shell.list')" class="rounded-card border-2 border-outline bg-white p-4">
      <h2 class="font-mono text-xs font-medium tracking-wider text-cocoa-soft uppercase">
        {{ t('app.shell.list') }}
      </h2>
      <p class="mt-4 text-sm text-cocoa-soft">{{ t('app.shell.empty') }}</p>
    </section>
    <section :aria-label="t('app.shell.editor')" class="rounded-card border-2 border-outline bg-white p-4" />
  </div>
</template>
