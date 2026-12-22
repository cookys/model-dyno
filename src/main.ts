import { createApp } from 'vue'
import './style.css'
import Root from './Root.vue'
import { router } from './router'
import { loadAllData } from './lib/store'

// Load all required index files on app startup
loadAllData()

const app = createApp(Root)
app.use(router)
app.mount('#app')
