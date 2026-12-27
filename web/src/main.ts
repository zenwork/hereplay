import './style.css'
import { games } from './games/registry'
import { mountApp } from './platform/app'

mountApp(document.querySelector<HTMLElement>('#app')!, games)
