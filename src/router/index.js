import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from '../views/Dashboard.vue'
import ServerDetail from '../views/ServerDetail.vue'

/**
 * 路由约定（严格遵守规范）：
 * - 首页：/#/
 * - 详情页：/#/server/:id
 * - 不包含任何后台管理路由，管理入口一律外跳 /admin#/admin
 */
const routes = [
  {
    path: '/',
    name: 'dashboard',
    component: Dashboard
  },
  {
    path: '/server/:id',
    name: 'server-detail',
    component: ServerDetail
  },
  {
    path: '/:pathMatch(.*)*',
    redirect: '/'
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  }
})

export default router
