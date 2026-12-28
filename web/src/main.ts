import './tokens.css'
import './style.css'
import { Capacitor } from '@capacitor/core'
import { games } from './games/registry'
import { mountGameLibrary } from './platform/library/host'
import { mountApp } from './platform/app'

const root = document.querySelector<HTMLElement>('#app')!
if (Capacitor.getPlatform() === 'android') mountGameLibrary(root, games)
else mountApp(root, games)
