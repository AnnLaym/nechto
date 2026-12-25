import PrimeVue from 'primevue/config'
import 'vite/modulepreload-polyfill'
import { createApp } from 'vue'
import App from './App.vue'
// Шрифты, которые игра загружает сама.
import './styles/fonts.css'
// Общие таблицы — после стилей компонентов: при равной специфичности их правила побеждают.
import './styles/theme.css'
import './styles/base.css'
import './styles/platform.css'

const app = createApp(App)
app.use(PrimeVue)
app.mount('#app')
