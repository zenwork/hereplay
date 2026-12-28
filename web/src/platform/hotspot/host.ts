import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import QRCode from 'qrcode'

type Table = { value: number; accepting: boolean; pending: string[] }

type NetworkAddress = { interfaceName: string; address: string }
type StartOptions = { mode: 'existing'; interfaceName: string; address: string } | { mode: 'offline' }
interface HotspotPilot {
  listNetworks(): Promise<{ networks: NetworkAddress[] }>
  start(options: StartOptions): Promise<{ ssid: string; passphrase: string; invitation: string; table: Table }>
  stop(): Promise<void>
  increment(): Promise<void>
  approve(options: { code: string }): Promise<void>
  rejectGuest(options: { code: string }): Promise<void>
  closeAdmission(): Promise<void>
  addListener(event: 'table', listener: (table: Table) => void): Promise<PluginListenerHandle>
  addListener(event: 'lost', listener: () => void): Promise<PluginListenerHandle>
}
const hotspot = registerPlugin<HotspotPilot>('HotspotPilot')
const escapeWifi = (value: string) => value.replace(/[\\;,:\"]/g, '\\$&')

/** Host controls are independent of any game and never send game state. */
export function mountHotspotPilot(root: HTMLElement): void {
  if (Capacitor.getPlatform() !== 'android') return
  const container = document.createElement('section')
  container.className = 'host-pilot'
  container.innerHTML = '<button type="button" class="host-toggle">Connection test ↗</button><div class="host-content" hidden></div>'
  root.prepend(container)
  const toggle = container.querySelector<HTMLButtonElement>('.host-toggle')!
  const content = container.querySelector<HTMLDivElement>('.host-content')!
  let active = false
  let busy = false
  let lost = false
  let listeners: PluginListenerHandle[] = []
  const cleanup = async () => {
    const previous = listeners
    listeners = []
    await Promise.all(previous.map(handle => handle.remove()))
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
      if (active && !confirm('End the connection test?')) return
      busy = true
      try { if (active) await hotspot.stop(); active = false; await cleanup(); content.hidden = true }
      catch (error) { content.append(message(error instanceof Error ? error.message : 'Could not stop hosting.')) }
      finally { busy = false }
      return
    }
    content.hidden = false
    content.replaceChildren()
    const heading = document.createElement('h2'); heading.textContent = 'Local connection test'; content.append(heading)
    content.append(message('Test an encrypted connection with the Hereplay app and a shared counter.'))
    const modeLabel = document.createElement('label'); modeLabel.textContent = 'Connection method'
    const mode = document.createElement('select')
    mode.innerHTML = '<option value="existing">Use my existing hotspot</option><option value="offline">Create an offline hotspot</option>'
    modeLabel.append(mode); content.append(modeLabel)
    const networkSection = document.createElement('div'); content.append(networkSection)
    const start = document.createElement('button'); start.textContent = 'Start connection test'; start.className = 'primary'; content.append(start)
    const errorLine = message(''); content.append(errorLine)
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
      const refresh = document.createElement('button'); refresh.type = 'button'; refresh.className = 'secondary'; refresh.textContent = 'Refresh addresses'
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
        const value = document.createElement('strong'); value.textContent = '0'; value.className = 'host-count'
        const requests = document.createElement('div')
        function showTable(table: Table) {
          value.textContent = String(table.value)
          requests.replaceChildren()
          for (const code of table.pending) {
            const request = document.createElement('section')
            const name = message('Guest code ' + code + '. Match it with the player in person.')
            const accept = document.createElement('button')
            accept.textContent = 'Approve ' + code
            accept.className = 'primary'
            accept.onclick = () => { void hotspot.approve({ code }) }
            const reject = document.createElement('button')
            reject.textContent = 'Decline'
            reject.className = 'secondary'
            reject.onclick = () => { void hotspot.rejectGuest({ code }) }
            request.append(name, accept, reject)
            requests.append(request)
          }
          if (table.accepting) {
            const close = document.createElement('button')
            close.className = 'secondary'
            close.textContent = 'Stop accepting new guests'
            close.onclick = () => { void hotspot.closeAdmission() }
            requests.append(close)
          } else requests.append(message('New invitations are closed. Approved players can reconnect.'))
        }
        listeners.push(await hotspot.addListener('table', showTable))
        listeners.push(await hotspot.addListener('lost', () => { lost = true; active = false; content.replaceChildren(message('The hotspot stopped. Close this panel and start again.')) }))
        const details = await hotspot.start(options)
        if (lost) throw new Error('The hotspot stopped during startup.')
        active = true
        const linkCode = await QRCode.toDataURL(details.invitation, { errorCorrectionLevel: 'L', width: 360 })
        const wifiCode = options.mode === 'offline' ? await QRCode.toDataURL(`WIFI:T:WPA;S:${escapeWifi(details.ssid)};P:${escapeWifi(details.passphrase)};;`) : null
        if (lost) throw new Error('The hotspot stopped during startup.')
        content.replaceChildren()
        const title = document.createElement('h2'); title.textContent = 'Connection test ready'; content.append(title)
        if (options.mode === 'offline') {
          content.append(message('1. Every player must join this temporary Wi-Fi network, even if they have 5G or mobile data. If warned that it has no internet, choose to stay connected. 2. Open Hereplay, tap Join test and scan the invitation.'))
          const wifi = document.createElement('p'); wifi.textContent = `Network: ${details.ssid} · Password: ${details.passphrase}`; content.append(wifi)
          const qr = document.createElement('img'); qr.src = wifiCode!; qr.alt = 'QR code to join the Wi-Fi network'; content.append(qr)
        } else {
          content.append(message('1. Every player must join your hotspot, even if their phone has 5G or mobile data. 2. Open Hereplay, tap Join test and scan the invitation. Your hotspot stays on when you end this test.'))
        }
        content.append(message('This invitation expires after five minutes. Match each guest code before approving it.'))
        const qr = document.createElement('img')
        qr.src = linkCode
        qr.className = 'game-invitation'
        qr.alt = 'Hereplay invitation QR code'
        const copy = document.createElement('button')
        copy.className = 'secondary'
        copy.textContent = 'Copy invitation'
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(details.invitation); copy.textContent = 'Copied' }
          catch { content.append(message('Could not copy. Scan the QR code from the guest.')) }
        }
        showTable(details.table)
        content.append(qr, copy, value, requests)
        const add = document.createElement('button'); add.textContent = 'Add one'; add.className = 'primary'; add.addEventListener('click', () => { void hotspot.increment() }); content.append(add)
        const stop = document.createElement('button'); stop.textContent = 'End connection test'; stop.className = 'secondary'; stop.addEventListener('click', () => toggle.click()); content.append(stop)
      } catch (error) {
        if (active) { try { await hotspot.stop(); active = false } catch { /* Keep active so the panel can retry cleanup. */ } }
        await cleanup(); content.replaceChildren(message(error instanceof Error ? error.message : 'Could not start the connection test.'), message('Close this panel and retry. Solo and pass-and-play remain available.'))
      } finally { busy = false }
    })
  })
}
