import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { approvalCode, sessionHeading, setTheme } from './roles'
import { renderScreen, validateScreen } from '../screens/screen'

interface GuestSession {
  scan(): Promise<{ invitation?: string }>
  join(data: { invitation: string }): Promise<void>
  reconnect(): Promise<void>
  action(data: { action: string; revision: number }): Promise<void>
  leave(): Promise<void>
  addListener(event: 'guest', listener: (event: GuestEvent) => void): Promise<PluginListenerHandle>
}

type GuestEvent =
  | { type: 'pending'; code: string }
  | { type: 'screen'; screen: unknown; revision: number }
  | { type: 'disconnected'; message: string }

const session = registerPlugin<GuestSession>('GuestSession')

export function mountGuestPilot(root: HTMLElement) {
  if (Capacitor.getPlatform() !== 'android') return
  const section = document.createElement('section')
  section.className = 'host-pilot'
  const toggle = document.createElement('button')
  toggle.className = 'host-toggle'
  toggle.textContent = 'Join game'
  const panel = document.createElement('div')
  panel.className = 'host-content'
  panel.hidden = true
  section.append(toggle, panel)
  root.append(section)

  const heading = sessionHeading('Join a game', 'Guest')
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  const screen = document.createElement('div')
  const drop = (message: string) => { screen.replaceChildren(); status.textContent = message; setTheme(section); heading.classList.remove('session-heading--playing') }
  const entry = document.createElement('div')
  entry.className = 'actions'
  const reconnect = document.createElement('button')
  reconnect.className = 'primary'
  reconnect.textContent = 'Reconnect'
  reconnect.hidden = true
  let listener: PluginListenerHandle | undefined
  let busy = false

  async function run(action: () => Promise<void>) {
    if (busy) return
    busy = true
    try { await action() }
    catch (error) { entry.hidden = false; drop(error instanceof Error ? error.message : 'Connection failed.') }
    finally { busy = false }
  }

  function update(event: GuestEvent) {
    if (panel.hidden) return
    reconnect.hidden = event.type !== 'disconnected'
    entry.hidden = event.type !== 'disconnected'
    switch (event.type) {
      case 'pending':
        drop('')
        status.append('Show this code to the host for approval.', approvalCode(event.code))
        break
      case 'disconnected':
        drop(event.message)
        break
      case 'screen':
        try {
          validateScreen(event.screen)
          if (document.hidden) return
          status.textContent = 'Connected to the host'
          setTheme(section, 'yellow')
          heading.classList.add('session-heading--playing')
          renderScreen(screen, event.screen, action => {
            void session.action({ action, revision: event.revision }).catch(() => update({
              type: 'disconnected', message: 'Reconnect to the host.',
            }))
          })
        } catch {
          drop('Unsupported player screen.')
        }
        break
    }
  }

  async function join(invitation: string) {
    drop('Verifying the host…')
    reconnect.hidden = true
    await session.join({ invitation })
  }

  reconnect.onclick = () => { void run(async () => {
    drop('Reconnecting…')
    await session.reconnect()
  }) }

  const instruction = document.createElement('p')
  instruction.textContent = 'Connect to the host’s Wi-Fi hotspot, even if 5G is available.'
  const scan = document.createElement('button')
  scan.className = 'primary'
  scan.textContent = 'Scan invitation'
  scan.onclick = () => { void run(async () => {
    const { invitation } = await session.scan()
    if (invitation) await join(invitation)
  }) }
  const form = document.createElement('form')
  const label = document.createElement('label')
  label.textContent = 'Or paste an invitation'
  const input = document.createElement('input')
  input.required = true
  input.maxLength = 2048
  input.autocomplete = 'off'
  input.spellcheck = false
  const submit = document.createElement('button')
  submit.className = 'secondary'
  submit.textContent = 'Join'
  label.append(input)
  form.append(label, submit)
  form.onsubmit = event => {
    event.preventDefault()
    void run(async () => {
      const value = input.value.trim()
      input.value = ''
      await join(value)
    })
  }

  entry.append(instruction, scan, form)
  panel.append(heading, status, reconnect, entry, screen)
  toggle.onclick = () => { void run(async () => {
    if (panel.hidden) {
      listener = await session.addListener('guest', update)
      panel.hidden = false
      toggle.textContent = 'Leave game'
    } else {
      panel.hidden = true
      drop('')
      await session.leave()
      await listener?.remove()
      listener = undefined
      reconnect.hidden = true
      entry.hidden = false
      input.value = ''
      toggle.textContent = 'Join game'
    }
  }) }
  document.addEventListener('visibilitychange', () => { if (document.hidden) screen.replaceChildren() })
}
