import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

let instance: ReturnType<typeof createApp> | null = null

function mount() {
  if (instance) return
  const element = document.getElementById('app')
  if (!element) {
    throw new Error('Dashboard app mount element #app was not found.')
  }
  instance = createApp(App)
  instance.mount(element)
}

function unmount() {
  instance?.unmount()
  instance = null
}

if (!window.__POWERED_BY_WUJIE__) {
  mount()
} else {
  window.__WUJIE_MOUNT = mount
  window.__WUJIE_UNMOUNT = unmount
}
