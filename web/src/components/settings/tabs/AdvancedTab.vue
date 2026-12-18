<script setup lang="ts">
import LocalApiSection from '@/components/settings/local_api/LocalApiSection.vue'
import PluginsSection from '@/components/settings/plugins/PluginsSection.vue'
import UserFilesSection from '@/components/settings/user_files/UserFilesSection.vue'

/** « Avancé » tab, desktop app only: local server, custom files, plugins. */
</script>

<template>
  <LocalApiSection />
  <UserFilesSection />
  <PluginsSection />
</template>
