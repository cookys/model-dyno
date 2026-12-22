import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { router } from './router'
import { loadAllData } from './lib/store'

void loadAllData()
createApp(App).use(router).mount('#app')
