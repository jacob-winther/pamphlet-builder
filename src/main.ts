import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { router } from './router'
import { i18n } from './i18n'
import { useWebMcpStore } from './stores/webmcp'
import './styles.css'

const pinia = createPinia()
createApp(App).use(pinia).use(router).use(i18n).mount('#app')

// REQ-MCP-01: expose the app's tools to in-browser AI agents when the browser supports WebMCP.
void useWebMcpStore(pinia).start({ navigate: (path) => router.push(path) })
