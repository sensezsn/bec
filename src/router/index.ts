import { createRouter, createWebHistory } from 'vue-router'
import ListeningPage from '@/pages/ListeningPage.vue'
import OcrExtractPage from '@/pages/tools/OcrExtractPage.vue'
import PdfMergePage from '@/pages/tools/PdfMergePage.vue'
import { LAST_ROUTE_STORAGE_KEY } from '@/constants/storage'
import { getDefaultRoute, getStoredRoute } from './menu'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: () => getStoredRoute() ?? getDefaultRoute(),
    },
    {
      path: '/listen/:audioId',
      name: 'listen',
      component: ListeningPage,
    },
    {
      path: '/transfer-pdf',
      name: 'transfer-pdf',
      component: PdfMergePage,
    },
    {
      path: '/ocr-extract',
      name: 'ocr-extract',
      component: OcrExtractPage,
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: () => getDefaultRoute(),
    },
  ],
})

router.afterEach((to) => {
  if (typeof window === 'undefined' || to.path === '/') {
    return
  }

  window.localStorage.setItem(LAST_ROUTE_STORAGE_KEY, to.path)
})

export default router
