<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { Locale } from '@/domain/types'
defineProps<{ locale: Locale; /** Number of WebMCP tools registered (REQ-MCP-02). */ agentTools: number }>()
const emit = defineEmits<{ 'set-locale': [locale: Locale] }>()
const { t } = useI18n()
</script>

<template>
  <header class="app-header">
    <RouterLink to="/" class="brand" data-testid="brand">
      <span class="logo" aria-hidden="true"><i /><i /><i /></span>{{ t('app.title') }}
    </RouterLink>
    <nav class="nav">
      <RouterLink to="/" data-testid="nav-library">{{ t('nav.library') }}</RouterLink>
      <RouterLink to="/templates" data-testid="nav-templates">{{ t('nav.templates') }}</RouterLink>
    </nav>
    <span
      v-if="agentTools > 0"
      class="agent-badge"
      data-testid="agent-tools"
      role="status"
      :title="t('agent.tooltip', { count: agentTools })"
      :aria-label="t('agent.tooltip', { count: agentTools })"
    ><span class="dot" aria-hidden="true" />{{ t('agent.badge') }}</span>
    <label class="lang">
      <span class="sr-only">{{ t('lang.label') }}</span>
      <select data-testid="language" :value="locale" @change="emit('set-locale', ($event.target as HTMLSelectElement).value as Locale)">
        <option value="en">English</option>
        <option value="da">Dansk</option>
      </select>
    </label>
  </header>
</template>

<style scoped>
.app-header {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 0 18px;
  height: 52px;
  background: #1f2b27;
  color: #fff;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 700;
  font-family: Georgia, serif;
  font-size: 1.15rem;
  color: #fff;
  text-decoration: none;
}
.logo {
  display: inline-flex;
  height: 20px;
}
.logo i {
  width: 8px;
  height: 20px;
  display: block;
}
.logo i:nth-child(1) { background: #6fb3a0; }
.logo i:nth-child(2) { background: #e9c46a; }
.logo i:nth-child(3) { background: #e76f51; }
.nav {
  display: flex;
  gap: 16px;
  flex: 1;
}
.nav a {
  color: #cfdcd7;
  text-decoration: none;
  padding: 4px 2px;
  border-bottom: 2px solid transparent;
}
.nav a.router-link-exact-active {
  color: #fff;
  border-bottom-color: #e9c46a;
}
.agent-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 10px;
  border-radius: 999px;
  background: #2f3d38;
  border: 1px solid #46564f;
  color: #cfdcd7;
  font-size: 0.8rem;
  cursor: help;
}
.agent-badge .dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #6fb3a0;
}
.lang select {
  background: #2f3d38;
  color: #fff;
  border-color: #46564f;
}
</style>
