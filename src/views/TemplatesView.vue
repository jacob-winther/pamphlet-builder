<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import TemplateGallery from '@/components/TemplateGallery.vue'
import { FOLD_TYPES } from '@/domain/paper'
import { TEMPLATE_CATEGORIES, useTemplatesStore, type CategoryFilter, type FoldFilter } from '@/stores/templates'

const templates = useTemplatesStore()
const router = useRouter()
const { t } = useI18n()

onMounted(() => templates.load())
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1>{{ t('templates.title') }}</h1>
        <p class="muted">{{ t('templates.subtitle') }}</p>
      </div>
    </div>
    <TemplateGallery
      :templates="templates.filteredCards"
      :categories="TEMPLATE_CATEGORIES"
      :folds="FOLD_TYPES"
      :category="templates.categoryFilter"
      :fold="templates.foldFilter"
      @filter="templates.setFilters({ category: $event.category as CategoryFilter | undefined, fold: $event.fold as FoldFilter | undefined })"
      @use="router.push({ path: '/new', query: { template: $event } })"
      @delete="templates.remove($event)"
      @export="templates.exportTemplate($event)"
      @import="templates.importFile($event)"
    />
  </main>
</template>
