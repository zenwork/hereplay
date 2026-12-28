import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import QRCode from 'qrcode'
import { approvalCode, sessionHeading, setTheme } from './roles'
import { renderScreen, validateScreen } from '../screens/screen'

type Table = {
  accepting: boolean
  started: boolean
  pending: string[]
  players: number
  connected: number
  screen: unknown
  revision: number
}
type HostingSelection = {
  gameId: string
  edition: number
  players: number
  title: string
  onClose: () => void
}

type NetworkAddress = { interfaceName: string; address: string }
type StartOptions = { mode: 'existing'; interfaceName: string; address: string } | { mode: 'offline' }
interface HotspotPilot {
  listNetworks(): Promise<{ networks: NetworkAddress[] }>
  start(options: StartOptions & { gameId?: string; edition?: number; players?: number }): Promise<{ ssid: string; passphrase: string; invitation: string; table: Table }>
  stop(): Promise<void>
  act(options: { action: string; revision: number }): Promise<void>
  begin(): Promise<void>
  approve(options: { code: string }): Promise<void>
  rejectGuest(options: { code: string }): Promise<void>
  closeAdmission(): Promise<void>
  addListener(event: 'table', listener: (table: Table) => void): Promise<PluginListenerHandle>
  addListener(event: 'lost', listener: () => void): Promise<PluginListenerHandle>
}
const hotspot = registerPlugin<HotspotPilot>('HotspotPilot')
const escapeWifi = (value: string) => value.replace(/[\\;,:\"]/g, '\\$&')

/** Host controls are independent of any game and never send game state. */
export function mountHotspotPilot(root: HTMLElement, game?: HostingSelection): void {
  if (Capacitor.getPlatform() !== 'android') return
  const container = document.createElement('section')
  container.className = game ? 'game-hosting' : 'host-pilot'
  container.innerHTML = '<button type="button" class="host-toggle">Connection test</button><div class="host-content" hidden></div>'
  root.prepend(container)
  const toggle = container.querySelector<HTMLButtonElement>('.host-toggle')!
  const content = container.querySelector<HTMLDivElement>('.host-content')!
  const closedLabel = game ? 'Back to library' : 'Connection test'
  toggle.textContent = closedLabel
  let active = false
  let busy = false
  let lost = false
  let listeners: PluginListenerHandle[] = []
  const cleanup = async () => {
    const previous = listeners
    listeners = []
    await Promise.all(previous.map(handle => handle.remove()))
  }
  function seatCount(connected: number, players: number) {
    const line = message('')
    line.className = 'seat-count'
    const marks = document.createElement('span')
    marks.setAttribute('aria-hidden', 'true')
    for (let seat = 0; seat < players; seat++) {
      const mark = document.createElement('i')
      if (seat < connected) mark.className = 'filled'
      marks.append(mark)
    }
    line.append(marks, connected + ' of ' + players + ' players connected')
    return line
  }
  function message(text: string): HTMLParagraphElement {
    const element = document.createElement('p')
    element.setAttribute('role', 'status')
    element.textContent = text
    return element
  }
  toggle.addEventListener('click', async () => {
    if (busy) return
    if (!content.hidden) {
      if (active && !confirm(game ? 'End this game?' : 'End the connection test?')) return
      busy = true
      try {
        if (active) await hotspot.stop()
        active = false
        await cleanup()
        content.hidden = true
        toggle.textContent = closedLabel
        setTheme(container)
        game?.onClose()
      }
      catch (error) { content.append(message(error instanceof Error ? error.message : 'Could not stop hosting.')) }
      finally { busy = false }
      return
    }
    content.hidden = false
    if (!game) toggle.textContent = 'Back'
    content.replaceChildren()
    content.append(sessionHeading(game?.title ?? 'Local connection test', 'Host'))
    if (!game) content.append(message('Test an encrypted connection with the here-play app and a shared counter.'))
    const modeLabel = document.createElement('label'); modeLabel.textContent = 'Connection method'
    const mode = document.createElement('select')
    mode.innerHTML = '<option value="existing">Use my existing hotspot</option><option value="offline">Create an offline hotspot</option>'
    modeLabel.append(mode); content.append(modeLabel)
    const networkSection = document.createElement('div'); networkSection.className = 'actions'; content.append(networkSection)
    const start = document.createElement('button'); start.textContent = game ? 'Open lobby' : 'Start connection test'; start.className = 'primary'; content.append(start)
    const errorLine = message(''); errorLine.className = 'error'; content.append(errorLine)
    let networks: NetworkAddress[] = []
    let select: HTMLSelectElement | undefined
    let request = 0

    async function refreshNetworks() {
      const currentRequest = ++request
      networkSection.replaceChildren()
      if (mode.value === 'offline') {
        networkSection.append(message('The app will create a temporary Wi-Fi network with no internet.'))
        return
      }
      networkSection.append(message('Turn on your usual hotspot in Android settings. Every player must join that hotspot, even if their phone has 5G or mobile data.'))
      const label = document.createElement('label'); label.textContent = 'Host network address'
      select = document.createElement('select'); label.append(select); networkSection.append(label)
      const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'text'; refresh.textContent = 'Refresh addresses'
      refresh.addEventListener('click', () => { void refreshNetworks() }); networkSection.append(refresh)
      select.disabled = true
      try {
        const result = await hotspot.listNetworks()
        if (currentRequest !== request) return
        networks = result.networks
        select.replaceChildren()
        if (networks.length !== 1) {
          const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = networks.length ? 'Select your hotspot address' : 'No Wi-Fi addresses found'; select.append(placeholder)
        }
        networks.forEach((network, index) => {
          const option = document.createElement('option'); option.value = String(index); option.textContent = `${network.interfaceName} · ${network.address}`; select!.append(option)
        })
        select.disabled = networks.length === 0
        errorLine.textContent = networks.length ? (networks.length > 1 ? 'Choose the address for your hotspot; other entries may be separate Wi-Fi networks.' : '') : 'No local Wi-Fi address was found. Turn on your hotspot and refresh.'
      } catch (error) {
        if (currentRequest === request) errorLine.textContent = error instanceof Error ? error.message : 'Could not list Wi-Fi addresses.'
      }
    }
    mode.addEventListener('change', () => { errorLine.textContent = ''; void refreshNetworks() })
    void refreshNetworks()
    start.addEventListener('click', async () => {
      if (busy) return
      let options: StartOptions
      if (mode.value === 'offline') options = { mode: 'offline' }
      else {
        const selected = select?.value
        const network = selected === undefined || selected === '' ? undefined : networks[Number(selected)]
        if (!network) { errorLine.textContent = 'Select your hotspot address before starting.'; return }
        options = { mode: 'existing', ...network }
      }
      busy = true; start.disabled = true; lost = false; errorLine.textContent = ''
      try {
        const invitation = document.createElement('div')
        const requests = document.createElement('div')
        const lobby = document.createElement('div')
        requests.className = invitation.className = lobby.className = 'actions'
        const screen = document.createElement('div')
        const actionError = message('')
        actionError.className = 'panel error'
        const perform = (operation: Promise<void>) => {
          actionError.textContent = ''
          void operation.catch(error => {
            actionError.textContent = error instanceof Error ? error.message : 'The request failed. Try again.'
          })
        }
        function showTable(table: Table) {
          invitation.hidden = !!game && table.started
          requests.replaceChildren()
          lobby.replaceChildren()
          screen.replaceChildren()
          if (game) {
            lobby.append(seatCount(table.connected, table.players))
            if (!table.started) {
              const begin = document.createElement('button')
              begin.type = 'button'
              begin.className = 'primary'
              begin.textContent = 'Start game'
              begin.disabled = table.connected !== table.players
              begin.onclick = () => perform(hotspot.begin())
              lobby.append(begin)
            }
          }
          if (table.started) {
            try {
              validateScreen(table.screen)
              renderScreen(screen, table.screen, action => perform(hotspot.act({ action, revision: table.revision })))
            } catch {
              screen.append(message('This screen could not be displayed.'))
            }
          }
          for (const code of table.pending) {
            const request = document.createElement('section')
            request.className = 'panel actions'
            const name = message('Someone wants to join. Match this code with the player in person.')
            const accept = document.createElement('button')
            accept.textContent = 'Approve'
            accept.setAttribute('aria-label', 'Approve ' + code)
            accept.className = 'primary'
            accept.onclick = () => perform(hotspot.approve({ code }))
            const reject = document.createElement('button')
            reject.textContent = 'Decline'
            reject.setAttribute('aria-label', 'Decline ' + code)
            reject.className = 'secondary'
            reject.onclick = () => perform(hotspot.rejectGuest({ code }))
            request.append(name, approvalCode(code), accept, reject)
            requests.append(request)
          }
          if (!game && table.accepting) {
            const close = document.createElement('button')
            close.className = 'secondary'
            close.textContent = 'Stop accepting new guests'
            close.onclick = () => perform(hotspot.closeAdmission())
            lobby.append(close)
          } else if (!table.accepting) lobby.append(message('Approved players can reconnect.'))
        }
        listeners.push(await hotspot.addListener('table', showTable))
        listeners.push(await hotspot.addListener('lost', () => { lost = true; active = false; setTheme(container); content.replaceChildren(message('The hotspot stopped. Close this panel and start again.')) }))
        const details = await hotspot.start(game ? {
          ...options, gameId: game.gameId, edition: game.edition, players: game.players,
        } : options)
        if (lost) throw new Error('The hotspot stopped during startup.')
        active = true
        const linkCode = await QRCode.toDataURL(details.invitation, { errorCorrectionLevel: 'L', width: 360 })
        const wifiCode = options.mode === 'offline' ? await QRCode.toDataURL(`WIFI:T:WPA;S:${escapeWifi(details.ssid)};P:${escapeWifi(details.passphrase)};;`) : null
        if (lost) throw new Error('The hotspot stopped during startup.')
        content.replaceChildren()
        if (game) setTheme(container, 'yellow')
        content.append(sessionHeading(game?.title ?? 'Connection test ready', 'Host'))
        if (options.mode === 'offline') {
          invitation.append(message('1. Every player must join this temporary Wi-Fi network, even if they have 5G or mobile data. If warned that it has no internet, choose to stay connected. 2. Open here-play, tap Join game and scan the invitation.'))
          const wifi = document.createElement('p'); wifi.textContent = `Network: ${details.ssid} · Password: ${details.passphrase}`; invitation.append(wifi)
          const qr = document.createElement('img'); qr.src = wifiCode!; qr.alt = 'QR code to join the Wi-Fi network'; invitation.append(qr)
        } else {
          invitation.append(message(game
            ? 'Guests stay on the same Wi-Fi as the host, even with 5G. Open here-play to scan the invitation.'
            : '1. Every player must join your hotspot, even if their phone has 5G or mobile data. 2. Open here-play, tap Join game and scan the invitation. Your hotspot stays on when you end the session.'))
        }
        invitation.append(message('This invitation expires after five minutes. Match each guest code before approving it.'))
        const qr = document.createElement('img')
        qr.src = linkCode
        qr.className = 'game-invitation'
        qr.alt = 'here-play invitation QR code'
        const copy = document.createElement('button')
        copy.className = 'text'
        copy.textContent = 'Copy invitation'
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(details.invitation); copy.textContent = 'Copied' }
          catch { content.append(message('Could not copy. Scan the QR code from the guest.')) }
        }
        invitation.append(qr, copy)
        showTable(details.table)
        content.append(requests, actionError, invitation, lobby, screen)
        const stop = document.createElement('button'); stop.textContent = game ? 'End game' : 'End connection test'; stop.className = 'secondary'; stop.addEventListener('click', () => toggle.click()); content.append(stop)
      } catch (error) {
        if (active) { try { await hotspot.stop(); active = false } catch { /* Keep active so the panel can retry cleanup. */ } }
        await cleanup(); setTheme(container); content.replaceChildren(message(error instanceof Error ? error.message : 'Could not start the connection test.'), message('Close this panel and retry. Solo and pass-and-play remain available.'))
      } finally { busy = false }
    })
  })
  if (game) toggle.click()
}
