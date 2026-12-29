<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  agentBlockSyntax,
  templateExample,
  templateFrontMatterKeys,
  templatePlaceholders,
} from '@/helpers/template_syntax'

/**
 * Short reference of the template syntax (SPEC §8.6), folded by default.
 */
const { t } = useI18n()

const example = computed(() =>
  templateExample({
    title: t('templates.help.sample.title'),
    tag: t('templates.help.sample.tag'),
    notebook: t('templates.help.sample.notebook'),
    agent: t('templates.help.sample.agent'),
    heading: t('templates.help.sample.heading'),
  })
)
</script>

<template>
  <details class="rounded-control border border-line bg-surface p-3 text-sm" data-testid="template-help">
    <summary class="min-h-7 pointer-coarse:min-h-11 cursor-pointer content-center font-semibold text-ink">
      {{ t('templates.help.title') }}
    </summary>
    <div class="mt-2 flex flex-col gap-3 text-ink-soft">
      <p>{{ t('templates.help.intro') }}</p>
      <p>{{ t('templates.help.frontMatter') }}</p>
      <dl class="flex flex-col gap-1">
        <div v-for="key in templateFrontMatterKeys" :key="key" class="flex flex-wrap gap-x-3">
          <dt class="font-mono text-ink">{{ key }}</dt>
          <dd>{{ t(`templates.help.keys.${key}`) }}</dd>
        </div>
      </dl>
      <p>{{ t('templates.help.placeholders') }}</p>
      <dl class="flex flex-col gap-1">
        <div
          v-for="placeholder in templatePlaceholders"
          :key="placeholder.key"
          class="flex flex-wrap gap-x-3"
        >
          <dt class="font-mono text-ink">{{ placeholder.token }}</dt>
          <dd>{{ t(`templates.help.tokens.${placeholder.key}`) }}</dd>
        </div>
      </dl>
      <p>
        {{ t('templates.help.agent') }}
        <code class="font-mono text-ink">{{ agentBlockSyntax }}</code>
      </p>
      <h3 class="text-title-group text-ink">{{ t('templates.help.example') }}</h3>
      <pre
        class="overflow-x-auto rounded-control bg-page p-3 font-mono text-xs text-ink"
      ><code>{{ example }}</code></pre>
    </div>
  </details>
</template>
