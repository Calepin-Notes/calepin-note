<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { notebookIconNames, notebookIcons } from '@/helpers/notebook_icons'

const { t } = useI18n()
const model = defineModel<string>({ required: true })
</script>

<template>
  <fieldset class="flex flex-col gap-1.5">
    <legend class="mb-1.5 text-sm font-semibold">{{ t('notes.notebook.icon') }}</legend>
    <div class="grid grid-cols-5 gap-1 sm:grid-cols-10">
      <label
        v-for="name in notebookIconNames"
        :key="name"
        class="relative flex size-7 pointer-coarse:size-11 items-center justify-center rounded-tile border has-focus-visible:outline-2 has-focus-visible:outline-accent-strong"
        :class="model === name ? 'border-ink bg-selected' : 'border-transparent hover:bg-hover'"
      >
        <input
          v-model="model"
          type="radio"
          name="notebook-icon"
          :value="name"
          class="absolute inset-0 cursor-pointer opacity-0"
          :aria-label="t(`notes.notebook.icons.${name}`)"
        />
        <component :is="notebookIcons[name]" class="pointer-events-none size-5" aria-hidden="true" />
      </label>
    </div>
  </fieldset>
</template>
