<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import PamphletCard from '@/components/PamphletCard.vue'
import { panelSize } from '@/domain/paper'
import { useLibraryStore } from '@/stores/library'

const library = useLibraryStore()
const router = useRouter()
const { t } = useI18n()

onMounted(() => library.load())

const cards = computed(() =>
  library.sorted.map((p) => ({
    p,
    coverSize: panelSize(p.paperSize, p.foldType, p.orientation, 0),
    renaming:
      library.renaming?.id === p.id
        ? { name: library.renaming.name, error: library.renaming.error && !library.renaming.error.valid ? t(library.renaming.error.error, library.renaming.error.params ?? {}) : null }
        : null,
  })),
)

async function onImport(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (f) await library.importFile(f)
}
</script>

<template>
  <main class="page">
    <div class="page-head">
      <div>
        <h1>{{ t('library.title') }}</h1>
        <p class="muted">{{ t('app.tagline') }}</p>
      </div>
      <div class="head-actions">
        <label class="button">
          {{ t('library.import') }}
          <input type="file" accept=".json,application/json" data-testid="import-pamphlet" hidden @change="onImport" />
        </label>
        <RouterLink to="/new" class="button primary" data-testid="new-pamphlet">{{ t('library.new') }}</RouterLink>
      </div>
    </div>

    <div v-if="library.loaded && cards.length === 0" class="empty" data-testid="library-empty">
      <p>{{ t('library.empty') }}</p>
      <RouterLink to="/templates" class="button">{{ t('library.browseTemplates') }}</RouterLink>
    </div>

    <div class="list" data-testid="pamphlet-list">
      <PamphletCard
        v-for="c in cards"
        :id="c.p.id"
        :key="c.p.id"
        :name="c.p.name"
        :paper-size="c.p.paperSize"
        :fold-type="c.p.foldType"
        :panel-count="c.p.panels.length"
        :updated-at="c.p.updatedAt"
        :cover="c.p.panels[0]"
        :cover-size="c.coverSize"
        :renaming="c.renaming"
        @open="router.push(`/edit/${c.p.id}`)"
        @start-rename="library.startRename(c.p.id)"
        @rename-input="library.setRenameText($event)"
        @rename-commit="library.commitRename()"
        @rename-cancel="library.cancelRename()"
        @duplicate="library.duplicate(c.p.id)"
        @export="library.exportFile(c.p.id)"
        @delete="library.remove(c.p.id)"
      />
    </div>
  </main>
</template>

<style scoped>
.list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(420px, 1fr));
  gap: 14px;
}
.empty {
  text-align: center;
  padding: 60px 20px;
  border: 2px dashed var(--border);
  border-radius: 14px;
  color: var(--muted);
}
</style>
