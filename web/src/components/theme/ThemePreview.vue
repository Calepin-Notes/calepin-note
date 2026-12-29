<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { ThemeName } from '@calepin/shared/brand'

/**
 * Miniature of a note in a theme (SPEC §8.9): a heading, bold and italic
 * text, inline code, a link and a quote, drawn with the theme's own tokens.
 * `data-theme` redefines the color variables for this element only, so the
 * miniature shows its theme whatever theme the page is in. Decorative: the
 * card that holds it carries the name.
 *
 * Only token utilities here: the `dark:` variant and the code block colors
 * follow any dark ancestor, the page included, not the nearest theme. A
 * `dark:` class or a `.code-block` in a light miniature would turn dark on
 * a dark page (checked by the spec).
 */
interface Props {
  theme: ThemeName
}

const props = defineProps<Props>()
const { t } = useI18n()
</script>

<template>
  <div
    :data-theme="props.theme"
    data-testid="theme-preview"
    aria-hidden="true"
    class="flex min-w-0 flex-col gap-1 overflow-hidden bg-surface px-2.5 py-2 text-[0.6875rem] leading-4 text-ink"
  >
    <p class="truncate font-display text-xs font-extrabold">{{ t('theme.sample.heading') }}</p>
    <p class="truncate">
      <strong class="font-semibold">{{ t('theme.sample.bold') }}</strong>
      {{ ' ' }}
      <em>{{ t('theme.sample.italic') }}</em>
      {{ ' ' }}
      <code class="rounded-sm bg-surface-muted px-1 font-mono">{{ t('theme.sample.code') }}</code>
      {{ ' ' }}
      <span class="text-accent-strong underline">{{ t('theme.sample.link') }}</span>
    </p>
    <p class="truncate border-l-2 border-accent pl-1.5 text-ink-soft">{{ t('theme.sample.quote') }}</p>
  </div>
</template>
