<script setup lang="ts">
import { computed, onScopeDispose, ref } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { guardFileDrops } from '@/helpers/file_drag'
import { opensOnNotes } from '@/helpers/startup'
import StartupScreen from '@/components/app/StartupScreen.vue'
import NoticeStack from '@/components/app/NoticeStack.vue'

const route = useRoute()
/** Until the first page is there: its files load, or the server is asked who is signed in. */
const starting = computed(() => route.matched.length === 0)
/** The first page could not load: nothing else would come after the startup screen (issue #455). */
const failed = ref(false)
onScopeDispose(
  useRouter().onError(() => {
    failed.value = starting.value
  })
)
onScopeDispose(guardFileDrops(window))
const columns = opensOnNotes(window.location.pathname, localStorage)
</script>

<template>
  <StartupScreen v-if="starting" :columns="columns" :failed="failed" />
  <RouterView v-else />
  <NoticeStack :starting="starting" />
</template>
