import { createRouter, createWebHashHistory } from 'vue-router'
const routes = [
  {
    path: '/',
    name: '/',
    component: () => import('@/iframe/iframeLogin.vue')
  },
  {
    path: '/iframe_login',
    name: 'iframe_login',
    title: 'iframe_login',
    component: () => import('@/iframe/iframeLogin.vue')
  },
  {
    path: '/nxcc',
    name: 'nxcc',
    component: () => import('@/iframe/WorkbenchEntry.vue'),
    meta: {
        pageId: "nxcc",
        title: "nxcc",
    }
  },
  {
    path: '/iframe_google',
    name: 'iframe_google',
    component: () => import('@/iframe/google.vue'),
    meta: {
        pageId: "iframe_google",
        title: "Google",
    }
  },
  {
    path: '/iframe_redirect',
    name: 'iframe_redirect',
    component: () => import('@/iframe/redirect.vue'),
    meta: {
        pageId: "iframe_redirect",
        title: "Login",
    }
  },
  {
    path: '/setting/devices',
    name: 'devices',
    component: () => import('@/iframe/setting/components/devices.vue'),
  },
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router
