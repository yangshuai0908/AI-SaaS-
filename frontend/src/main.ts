import { createPinia } from 'pinia'
import { createApp } from 'vue'
import Antd from 'ant-design-vue'
import 'ant-design-vue/dist/reset.css'
import App from './App.vue'
import { router } from './router'
import { useAuthStore } from './stores/auth'
import './style.css'

const pinia = createPinia()
const app = createApp(App)

app.use(pinia).use(router).use(Antd).mount('#app')

window.addEventListener('auth:unauthorized', () => {
  const auth = useAuthStore(pinia)
  auth.clear()
  void router.replace({ name: 'login', query: { redirect: router.currentRoute.value.fullPath } })
})
