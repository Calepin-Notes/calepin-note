<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { notebookIconNames, notebookIcons } from '@/helpers/notebook_icons'
import BaseChoiceTile from '@/components/base/BaseChoiceTile.vue'

const { t } = useI18n()
const model = defineModel<string>({ required: true })
</script>

<template>
  <fieldset class="flex flex-col gap-1.5">
    <legend class="mb-1.5 text-sm font-semibold">{{ t('notes.notebook.icon') }}</legend>
    <div class="grid grid-cols-5 gap-1 sm:grid-cols-10">
      <BaseChoiceTile
        v-for="name in notebookIconNames"
        :key="name"
        v-model="model"
        size="icon"
        name="notebook-icon"
        :value="name"
        :label="t(`notes.notebook.icons.${name}`)"
      >
        <component :is="notebookIcons[name]" class="pointer-events-none size-5" aria-hidden="true" />
      </BaseChoiceTile>
    </div>
  </fieldset>
</template>
