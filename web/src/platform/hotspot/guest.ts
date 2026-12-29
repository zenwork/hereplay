import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { approvalCode, button, page, paragraph, title } from './roles'
import { renderScreen, validateScreen } from '../screens/screen'

interface GuestSession {
  scan(): Promise<{ invitation?: string }>
  join(data: { invitation: string }): Promise<void>
  reconnect(data?: { invitation: string }): Promise<void>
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

  async function run(operation: () => Promise<void>, recovering = false) {
    if (busy || closed) return
    busy = true
    try { await operation() }
    catch (error) {
      const message = error instanceof Error ? error.message : 'Could not connect to the game.'
      if (recovering) showReconnect(message)
      else showEntry(message)
    } finally { busy = false }
  }

  async function ensureListener() {
    listener ??= await session.addListener('guest', update)
  }

  function showEntry(error = '', recovering = false) {
    delete shell.dataset.theme
    back.textContent = recovering ? 'Leave' : 'Games'
    notice.textContent = error
    const connect = (invitation: string) => recovering ? reconnect(invitation) : join(invitation)
    const scan = button('Scan invitation', () => { void run(async () => {
      const { invitation } = await session.scan()
      if (invitation) await connect(invitation)
    }, recovering) }, 'primary')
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
    const submit = button(recovering ? 'Reconnect' : 'Join', () => {}, 'primary')
    submit.type = 'submit'
    form.append(label, submit)
    form.onsubmit = event => {
      event.preventDefault()
      void run(() => connect(input.value.trim()), recovering)
    }
    paste.append(details, form)
    panel.replaceChildren(
      title(recovering ? 'Update invitation' : 'Join a game'),
      paragraph(recovering ? 'Join the host’s Wi-Fi, then use their updated invitation.' : 'Join the host’s Wi-Fi, then scan their game invitation.'),
      scan, paste,
    )
    if (recovering) panel.append(button('Back', () => showReconnect(''), 'text'))
  }

  async function join(invitation: string) {
    await ensureListener()
    setJoining('Joining the game…')
    await session.join({ invitation })
    joined = true
  }

  async function reconnect(invitation?: string) {
    setJoining('Reconnecting…')
    if (invitation === undefined) await session.reconnect()
    else await session.reconnect({ invitation })
  }

  function showReconnect(message: string) {
    delete shell.dataset.theme
    notice.textContent = message
    back.textContent = 'Leave'
    panel.replaceChildren(
      button('Reconnect', () => { void run(() => reconnect(), true) }, 'primary'),
      button('Use updated invitation', () => showEntry('', true), 'text'),
    )
  }

  function update(event: GuestEvent) {
    if (closed) return
    switch (event.type) {
      case 'pending':
        setJoining('')
        panel.append(title('Waiting for approval'), paragraph('Show this code to the host.'), approvalCode(event.code))
        break
      case 'disconnected':
        showReconnect(event.message)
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
