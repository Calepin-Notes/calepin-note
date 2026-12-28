<script setup lang="ts">
import AccountMenu from './AccountMenu.vue'
import SyncStatusButton from './SyncStatusButton.vue'

/**
 * What the folded sidebar would hide (issue #310): the sync status and the
 * account menu, at the top of the first column shown.
 */
</script>

<template>
  <div class="flex items-center gap-0.5" data-testid="folded-sidebar-controls">
    <SyncStatusButton align="left" />
    <AccountMenu align="left" />
  </div>
</template>
