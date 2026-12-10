import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import BasicLayout from '@/layouts/BasicLayout.vue'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: BasicLayout,
    children: [
      { path: '', redirect: '/dashboard' },
      {
        path: 'dashboard',
        name: 'dashboard',
        component: () => import('@/views/dashboard/index.vue'),
        meta: { title: '仪表盘' },
      },
      {
        path: 'workflows',
        name: 'workflows',
        component: () => import('@/views/workflows/index.vue'),
        meta: { title: '工作流管理' },
      },
      {
        path: 'document',
        name: 'document',
        component: () => import('@/views/document/index.vue'),
        meta: { title: 'AI 文档生成' },
      },
      {
        path: 'executions',
        name: 'executions',
        component: () => import('@/views/executions/index.vue'),
        meta: { title: '执行记录' },
      },
      {
        path: 'settings',
        name: 'settings',
        component: () => import('@/views/settings/index.vue'),
        meta: { title: '系统设置' },
      },
    ],
  },
  { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
})
