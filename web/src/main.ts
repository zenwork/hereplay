import './tokens.css'
import './style.css'
import { games } from './games/registry'
import { mountGameLibrary } from './platform/library/host'
import { mountApp } from './platform/app'
import { mountGuestPilot } from './platform/hotspot/guest'
import { mountHotspotPilot } from './platform/hotspot/host'

const root = document.querySelector<HTMLElement>('#app')!
const hostRoot = document.createElement('div')
hostRoot.className = 'host-bar'
const appRoot = document.createElement('div')
root.append(hostRoot, appRoot)
mountApp(appRoot, games)
mountHotspotPilot(hostRoot)
mountGuestPilot(hostRoot)
mountGameLibrary(hostRoot)
