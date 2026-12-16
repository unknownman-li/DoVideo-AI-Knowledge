import { createApp } from 'vue'
import './src/style.css'
import KnowledgeLibrary from './src/components/KnowledgeLibrary.vue'

createApp(KnowledgeLibrary, { demo: true, active: true }).mount('#app')
