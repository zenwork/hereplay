import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { approvalCode, button, page, paragraph, title } from './roles'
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

export function mountJoining(root: HTMLElement, onClose: () => void): void {
  let listener: PluginListenerHandle | undefined
  let busy = false
  let closed = false
  let joined = false
  const back = button('Games', () => { void close() }, 'text')
  const { shell, content } = page(root, 'Guest', back)
  const panel = document.createElement('div')
  panel.className = 'actions'
  const notice = paragraph('')
  notice.setAttribute('role', 'status')
  content.append(notice, panel)

  const hideScreen = () => {
    if (document.hidden && shell.dataset.theme) panel.replaceChildren()
  }
  document.addEventListener('visibilitychange', hideScreen)

  function setJoining(message: string) {
    delete shell.dataset.theme
    notice.textContent = message
    panel.replaceChildren()
  }

  async function run(operation: () => Promise<void>) {
    if (busy || closed) return
    busy = true
    try { await operation() }
    catch (error) {
      showEntry(error instanceof Error ? error.message : 'Could not join the game.')
    } finally { busy = false }
  }

  async function ensureListener() {
    listener ??= await session.addListener('guest', update)
  }

  function showEntry(error = '') {
    delete shell.dataset.theme
    back.textContent = 'Games'
    notice.textContent = error
    const scan = button('Scan invitation', () => { void run(async () => {
      const { invitation } = await session.scan()
      if (invitation) await join(invitation)
    }) }, 'primary')
    const paste = document.createElement('details')
    const details = document.createElement('summary')
    details.textContent = 'Use a copied invitation'
    const form = document.createElement('form')
    const label = document.createElement('label')
    label.textContent = 'Invitation'
    const input = document.createElement('input')
    input.required = true
    input.maxLength = 2048
    input.autocomplete = 'off'
    input.spellcheck = false
    input.placeholder = 'Paste invitation'
    label.append(input)
    const submit = button('Join', () => {}, 'primary')
    submit.type = 'submit'
    form.append(label, submit)
    form.onsubmit = event => {
      event.preventDefault()
      void run(() => join(input.value.trim()))
    }
    paste.append(details, form)
    panel.replaceChildren(title('Join a game'), paragraph('Join the host’s Wi-Fi, then scan their game invitation.'), scan, paste)
  }

  async function join(invitation: string) {
    await ensureListener()
    setJoining('Joining the game…')
    await session.join({ invitation })
    joined = true
  }

  function update(event: GuestEvent) {
    if (closed) return
    switch (event.type) {
      case 'pending':
        setJoining('')
        panel.append(title('Waiting for approval'), paragraph('Show this code to the host.'), approvalCode(event.code))
        break
      case 'disconnected':
        delete shell.dataset.theme
        notice.textContent = event.message
        panel.replaceChildren(
          button('Reconnect', () => { void run(async () => {
            setJoining('Reconnecting…')
            await session.reconnect()
          }) }, 'primary'),
          button('Use a new invitation', () => { void run(async () => {
            await session.leave()
            joined = false
            showEntry()
          }) }, 'text'),
        )
        break
      case 'screen':
        if (document.hidden) return
        try {
          validateScreen(event.screen)
          notice.textContent = ''
          shell.dataset.theme = 'yellow'
          back.textContent = 'Leave'
          renderScreen(panel, event.screen, action => {
            void session.action({ action, revision: event.revision }).catch(() => update({
              type: 'disconnected', message: 'Reconnect to continue.',
            }))
          })
        } catch {
          setJoining('This game screen could not be displayed.')
        }
        break
    }
  }

  async function close() {
    if (busy || closed) return
    if (joined && !confirm('Leave this game?')) return
    closed = true
    document.removeEventListener('visibilitychange', hideScreen)
    try { await session.leave() }
    finally {
      try { await listener?.remove() }
      finally { onClose() }
    }
  }

  showEntry()
}
