import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import QRCode from 'qrcode'
import { renderScreen, validateScreen } from '../screens/screen'
import { approvalCode, button, option, page, paragraph, title } from './roles'

type Table = {
  started: boolean
  pending: string[]
  players: number
  connected: number
  screen: unknown
  revision: number
}
type NetworkAddress = { interfaceName: string; address: string }
type Network = ({ mode: 'existing' } & NetworkAddress) | { mode: 'offline' }
type Game = { gameId: string; edition: number; players: number; title: string }

interface Hosting {
  listNetworks(): Promise<{ networks: NetworkAddress[] }>
  start(options: Network & { gameId: string; edition: number; players: number; resume?: boolean }): Promise<{
    ssid: string; passphrase: string; invitation: string; table: Table
  }>
  stop(): Promise<void>
  act(options: { action: string; revision: number }): Promise<void>
  begin(): Promise<void>
  approve(options: { code: string; startWhenReady: boolean }): Promise<void>
  rejectGuest(options: { code: string }): Promise<void>
  addListener(event: 'table', listener: (table: Table) => void): Promise<PluginListenerHandle>
  addListener(event: 'lost', listener: () => void): Promise<PluginListenerHandle>
}

const hotspot = registerPlugin<Hosting>('HotspotPilot')
const escapeWifi = (value: string) => value.replace(/[\\;,:"]/g, '\\$&')
const errorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback

export function mountHosting(root: HTMLElement, game: Game, onClose: () => void): void {
  let active = false
  let online = false
  let busy = false
  let lost = false
  let started = false
  let listeners: PluginListenerHandle[] = []
  let latest: Table | undefined
  let displayTable: ((table: Table) => void) | undefined
  const back = button('Games', () => { void close() }, 'text')
  const { shell, content } = page(root, 'Host', back)
  const status = paragraph('', 'flow-status')
  status.setAttribute('role', 'status')
  const panel = document.createElement('div')
  panel.className = 'actions'
  const networkControls = document.createElement('div')
  networkControls.className = 'actions'
  const gameTitle = title(game.title)
  content.append(gameTitle, status, networkControls, panel)

  async function clearListeners() {
    const previous = listeners
    listeners = []
    displayTable = undefined
    await Promise.allSettled(previous.map(listener => listener.remove()))
  }

  function setBusy(value: boolean) {
    busy = value
    back.disabled = value
  }

  async function close() {
    if (busy) return
    if (started && !confirm('End this game for everyone?')) return
    setBusy(true)
    try {
      if (active) await hotspot.stop()
      await clearListeners()
      onClose()
    } catch (error) {
      status.textContent = errorMessage(error, 'Could not close the game.')
    } finally {
      setBusy(false)
    }
  }

  function showNetworks(networks: NetworkAddress[], retry?: Network) {
    networkControls.replaceChildren()
    if (networks.length > 1) {
      const form = document.createElement('form')
      const label = document.createElement('label')
      label.textContent = 'Choose the network your guests will join'
      const select = document.createElement('select')
      select.required = true
      select.append(option('Select network', ''))
      networks.forEach((network, index) => {
        const name = /^(ap|swlan)/.test(network.interfaceName) ? 'Personal hotspot' : 'Wi-Fi'
        select.append(option(name + ' · ' + network.address, String(index)))
      })
      label.append(select)
      const submit = button('Continue', () => {}, 'primary')
      submit.type = 'submit'
      form.append(label, submit)
      form.onsubmit = event => {
        event.preventDefault()
        const network = select.value && networks[Number(select.value)]
        if (network) void open({ mode: 'existing', ...network })
      }
      networkControls.append(form)
    } else if (retry) {
      networkControls.append(button('Try again', () => { void (active ? findNetwork() : open(retry)) }, 'primary'))
    } else {
      networkControls.append(
        paragraph('Turn on your personal hotspot or connect to Wi-Fi, then try again.'),
        button('Try again', () => { void findNetwork() }, 'primary'),
      )
    }
    const options = document.createElement('details')
    const label = document.createElement('summary')
    label.textContent = 'Other network options'
    options.append(label,
      paragraph('Create a temporary Wi-Fi network if you don’t have one to share. Guests may need to choose Stay connected.'),
      button('Create a temporary hotspot', () => { void open({ mode: 'offline' }) }),
    )
    networkControls.append(options)
  }

  async function changeNetwork(current: Network) {
    if (busy || !active || started) return
    if ((latest?.connected ?? 1) > 1 && !confirm('Guests will need a new invitation. Change the network?')) return
    setBusy(true)
    try {
      await hotspot.stop()
      active = false
      online = false
      await clearListeners()
    } catch (error) {
      status.textContent = errorMessage(error, 'Could not change networks.')
      return
    } finally {
      setBusy(false)
    }
    if (current.mode === 'existing') await open({ mode: 'offline' })
    else await findNetwork()
  }

  async function findNetwork() {
    if (busy) return
    setBusy(true)
    status.textContent = 'Checking Wi-Fi…'
    networkControls.replaceChildren()
    try {
      const { networks } = await hotspot.listNetworks()
      status.textContent = active ? 'Your game is paused while the connection is unavailable.' : ''
      setBusy(false)
      if (networks.length === 1) await open({ mode: 'existing', ...networks[0] })
      else showNetworks(networks)
    } catch (error) {
      status.textContent = errorMessage(error, 'Could not find a network.')
      showNetworks([])
    } finally {
      setBusy(false)
    }
  }

  async function open(network: Network) {
    if (busy || online) return
    const resume = active
    setBusy(true)
    lost = false
    if (!resume) {
      latest = undefined
      panel.replaceChildren()
    }
    networkControls.replaceChildren()
    status.textContent = resume ? 'Restoring the connection…' : 'Opening the lobby…'
    try {
      if (!listeners.length) {
        listeners.push(await hotspot.addListener('table', table => {
          latest = table
          displayTable?.(table)
        }))
        listeners.push(await hotspot.addListener('lost', () => {
          lost = true
          online = false
          if (latest) displayTable?.(latest)
          status.textContent = 'The connection dropped. Your game is paused.'
          networkControls.replaceChildren(button('Restore connection', () => { void findNetwork() }, 'primary'))
        }))
      }
      const previousTable = latest
      const details = await hotspot.start({
        ...network, gameId: game.gameId, edition: game.edition, players: game.players, ...(resume ? { resume } : {}),
      })
      active = true
      if (latest === previousTable || (latest && latest.revision < details.table.revision)) latest = details.table
      if (lost) return
      const codes = await Promise.all([
        QRCode.toDataURL(details.invitation, { errorCorrectionLevel: 'L', width: 360 }).catch(() => undefined),
        network.mode === 'offline'
          ? QRCode.toDataURL(`WIFI:T:WPA;S:${escapeWifi(details.ssid)};P:${escapeWifi(details.passphrase)};;`, { width: 260 }).catch(() => undefined)
          : undefined,
      ])
      if (lost) return
      online = true
      const invitation = document.createElement('section')
      invitation.className = 'actions invite'
      invitation.classList.toggle('invite--existing', network.mode === 'existing')
      if (network.mode === 'offline') {
        const wifi = document.createElement('details')
        wifi.open = true
        const summary = document.createElement('summary')
        summary.textContent = '1. Join ' + details.ssid
        wifi.append(summary)
        if (codes[1]) {
          const qr = document.createElement('img')
          qr.src = codes[1]
          qr.alt = 'Wi-Fi QR code'
          wifi.append(qr)
        }
        wifi.append(paragraph('Password: ' + details.passphrase),
          paragraph('If asked, choose to stay connected without internet.'))
        invitation.append(wifi)
      }
      invitation.append(title(resume && started ? 'Reconnect players'
        : network.mode === 'offline' ? '2. Join the game' : 'Invite players', 'h2'))
      invitation.append(paragraph('Use the same Wi-Fi as the host, even with mobile data on.'))
      if (resume && started) invitation.append(paragraph('Tap Reconnect on each guest device. If that fails, use the updated invitation.'))
      if (codes[0]) {
        const qr = document.createElement('img')
        qr.src = codes[0]
        qr.className = 'game-invitation'
        qr.alt = 'Game invitation QR code'
        invitation.append(qr)
      }
      const copy = button('Copy invitation', () => {
        void (async () => {
          try {
            await navigator.clipboard.writeText(details.invitation)
            copy.textContent = 'Copied'
          } catch { status.textContent = 'Scan the QR code to join.' }
        })()
      }, 'text')
      const networkOptions = document.createElement('details')
      const networkSummary = document.createElement('summary')
      networkSummary.textContent = 'Change network'
      networkOptions.append(networkSummary, button(
        network.mode === 'existing' ? 'Create a temporary hotspot' : 'Use existing Wi-Fi',
        () => { void changeNetwork(network) },
      ))
      invitation.append(copy, networkOptions)
      const requests = document.createElement('div')
      requests.className = 'actions'
      const roster = paragraph('', 'type-label')
      const screen = document.createElement('div')
      roster.setAttribute('role', 'status')
      status.textContent = ''
      panel.replaceChildren(roster, requests, invitation, screen)

      const perform = (operation: Promise<void>) => {
        status.textContent = ''
        void operation.catch(error => { status.textContent = errorMessage(error, 'Try again.') })
      }
      let shownCodes = new Set<string>()
      displayTable = table => {
        const firstPlay = table.started && !started
        started = table.started
        gameTitle.hidden = started && online
        if (started) shell.dataset.theme = 'yellow'
        back.textContent = started ? 'End game' : 'Games'
        invitation.hidden = !online || (started && (!resume || table.connected === table.players))
        networkOptions.hidden = started
        roster.textContent = !started || table.connected < table.players ? table.connected + ' of ' + table.players + ' joined' : ''
        const newRequest = table.pending.some(code => !shownCodes.has(code))
        shownCodes = new Set(table.pending)
        requests.replaceChildren()
        if (!started && online) {
          for (const code of table.pending) {
            const finalGuest = table.connected + 1 === table.players
            const request = document.createElement('section')
            request.className = 'panel actions'
            const approve = button(finalGuest ? 'Approve and start' : 'Approve', () => {
              approve.disabled = true
              perform(hotspot.approve({ code, startWhenReady: finalGuest }).finally(() => { approve.disabled = false }))
            }, 'primary')
            request.append(paragraph('Match the code on the guest’s phone.'), approvalCode(code), approve,
              button('Decline', () => perform(hotspot.rejectGuest({ code })), 'text'))
            requests.append(request)
          }
          if (table.connected === table.players) {
            requests.append(button('Start game', () => perform(hotspot.begin()), 'primary'))
          }
        }
        screen.replaceChildren()
        if (started && online) {
          try {
            validateScreen(table.screen)
            renderScreen(screen, table.screen, action => perform(hotspot.act({ action, revision: table.revision })))
          } catch {
            status.textContent = 'This game screen could not be displayed.'
          }
        }
        if (firstPlay) window.scrollTo(0, 0)
        else if (newRequest && !started) requests.scrollIntoView({ block: 'nearest' })
      }
      displayTable(latest ?? details.table)
    } catch (error) {
      if (!resume && active) {
        try { await hotspot.stop(); active = false; online = false }
        catch { /* Keep the session in scope so Back can retry cleanup. */ }
      }
      if (!resume) await clearListeners()
      status.textContent = errorMessage(error, resume ? 'Your game is paused. Could not restore the connection.' : 'Could not open the lobby.')
      showNetworks([], network)
    } finally {
      setBusy(false)
    }
  }

  void findNetwork()
}
