<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import NewPamphletForm from '@/components/NewPamphletForm.vue'
import { FOLD_TYPES, PAPER_SIZES } from '@/domain/paper'
import type { Validation } from '@/domain/validation'
import { useLibraryStore } from '@/stores/library'
import { useTemplatesStore } from '@/stores/templates'

const library = useLibraryStore()
const templates = useTemplatesStore()
const route = useRoute()
const router = useRouter()
const { t } = useI18n()

onMounted(async () => {
  await templates.load()
  const tpl = typeof route.query.template === 'string' ? route.query.template : null
  library.resetDraft(tpl)
})

const msg = (v: Validation, touched: boolean) => (touched && !v.valid ? t(v.error, v.params ?? {}) : null)
const nameError = computed(() => msg(library.draftNameValidation, library.draftTouched.name))
const pageCountError = computed(() => msg(library.draftPageCountValidation, library.draftTouched.pageCount))

async function submit() {
  const id = await library.createFromDraft()
  if (id) router.push(`/edit/${id}`)
}
</script>

<template>
  <main class="page">
    <h1>{{ t('newPamphlet.title') }}</h1>
    <NewPamphletForm
      :draft="library.draft"
      :name-error="nameError"
      :page-count-error="pageCountError"
      :templates="templates.all"
      :folds="FOLD_TYPES"
      :papers="PAPER_SIZES"
      @update="library.updateDraft($event)"
      @submit="submit"
      @cancel="router.back()"
    />
  </main>
</template>
