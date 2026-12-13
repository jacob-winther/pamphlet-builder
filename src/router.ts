import { createRouter, createWebHashHistory } from 'vue-router'
import LibraryView from '@/views/LibraryView.vue'

export const router = createRouter({
  // REQ-ARC-03: hash history works on GitHub Pages sub-paths.
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'library', component: LibraryView },
    { path: '/new', name: 'new', component: () => import('@/views/NewPamphletView.vue') },
    { path: '/templates', name: 'templates', component: () => import('@/views/TemplatesView.vue') },
    { path: '/edit/:id', name: 'editor', component: () => import('@/views/EditorView.vue') },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})
