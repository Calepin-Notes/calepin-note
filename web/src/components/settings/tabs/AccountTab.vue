<script setup lang="ts">
import AccountSection from '@/components/settings/account/AccountSection.vue'
import DeleteAccountSection from '@/components/settings/DeleteAccountSection.vue'
import SignOutSection from '@/components/settings/account/SignOutSection.vue'
import SecuritySection from '@/components/settings/security/SecuritySection.vue'

/** « Compte » tab: the profile, how one signs in, and leaving. */
</script>

<template>
  <AccountSection />
  <SecuritySection />
  <SignOutSection />
  <DeleteAccountSection />
</template>
