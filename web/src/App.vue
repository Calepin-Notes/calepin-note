<script setup lang="ts">
import { computed } from 'vue'
import { RouterView, useRoute } from 'vue-router'
import { opensOnNotes } from '@/helpers/startup'
import StartupScreen from '@/components/app/StartupScreen.vue'
import UpdateBanner from '@/components/app/UpdateBanner.vue'

const route = useRoute()
/** Until the first page is there: its files load, or the server is asked who is signed in. */
const starting = computed(() => route.matched.length === 0)
const columns = opensOnNotes(window.location.pathname, localStorage)
</script>

<template>
  <StartupScreen v-if="starting" :columns="columns" />
  <RouterView v-else />
  <UpdateBanner />
</template>
