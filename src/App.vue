<script setup lang="ts">
import { computed, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import AppHeader from '@/components/AppHeader.vue'
import ConfirmDialog from '@/components/ConfirmDialog.vue'
import ToastList from '@/components/ToastList.vue'
import { useDialogsStore } from '@/stores/dialogs'
import { useNotificationsStore } from '@/stores/notifications'
import { useSettingsStore } from '@/stores/settings'
import { useWebMcpStore } from '@/stores/webmcp'

const settings = useSettingsStore()
const notifications = useNotificationsStore()
const dialogs = useDialogsStore()
const webmcp = useWebMcpStore()
const { t, locale } = useI18n()

watchEffect(() => {
  locale.value = settings.locale
  document.documentElement.lang = settings.locale
})
const confirmMessage = computed(() => (dialogs.confirm ? t(dialogs.confirm.key, dialogs.confirm.params ?? {}) : ''))
</script>

<template>
  <AppHeader :locale="settings.locale" :agent-tools="webmcp.registered.length" @set-locale="settings.setLocale($event)" />
  <RouterView />
  <ToastList :items="notifications.items" @dismiss="notifications.dismiss($event)" />
  <ConfirmDialog v-if="dialogs.confirm" :message="confirmMessage" :danger="dialogs.confirm.danger" @answer="dialogs.answer($event)" />
</template>
