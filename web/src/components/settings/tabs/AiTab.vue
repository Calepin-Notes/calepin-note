<script setup lang="ts">
import AgentRulesSection from '@/components/settings/agents/AgentRulesSection.vue'
import AgentsSection from '@/components/settings/agents/AgentsSection.vue'
import AssistantSection from '@/components/settings/assistant/AssistantSection.vue'

/** « IA et agents » tab: the inline assistant, the agents' tokens (MCP) and the rule of a project. */
</script>

<template>
  <AssistantSection />
  <AgentsSection />
  <AgentRulesSection />
</template>
