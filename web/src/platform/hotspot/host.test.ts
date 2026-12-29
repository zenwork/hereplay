// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  start: vi.fn(), stop: vi.fn(), act: vi.fn(), approve: vi.fn(), addListener: vi.fn(),
  listNetworks: vi.fn(), qr: vi.fn(), remove: vi.fn(),
}))

vi.mock('@capacitor/core', () => ({ registerPlugin: () => mocks }))
vi.mock('qrcode', () => ({ default: { toDataURL: mocks.qr } }))

import { mountHosting } from './host'

const network = { interfaceName: 'ap0', address: '192.168.43.1' }
const game = { gameId: 'unique-bid', edition: 1, players: 2, title: 'Unique Bid' }
const lobby = {
  started: false, pending: [], players: 2, connected: 1, revision: 0,
  screen: { schema: 1, components: [{ type: 'text', text: 'Waiting' }] },
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.listNetworks.mockResolvedValue({ networks: [network] })
  mocks.addListener.mockResolvedValue({ remove: mocks.remove })
  mocks.stop.mockResolvedValue(undefined)
  mocks.approve.mockResolvedValue(undefined)
  mocks.qr.mockResolvedValue('data:image/png;base64,')
  mocks.start.mockResolvedValue({ ssid: '', passphrase: '', invitation: 'hereplay:invite', table: lobby })
})
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals() })

function mount() {
  const root = document.createElement('div')
  const close = vi.fn()
  document.body.append(root)
  mountHosting(root, game, close)
  return { root, close }
}
function control(root: HTMLElement, label: string) {
  const match = [...root.querySelectorAll('button')].find(element => element.textContent === label)
  if (!match) throw new Error('Missing control ' + label)
  return match
}

describe('hosting a game', () => {
  it('opens the lobby on a single network and closes from the Games link', async () => {
    const { root, close } = mount()
    await vi.waitFor(() => expect(root.querySelectorAll('.game-invitation')).toHaveLength(1))
    expect(mocks.start).toHaveBeenCalledExactlyOnceWith({
      mode: 'existing', ...network, gameId: game.gameId, edition: 1, players: 2,
    })
    expect(root.querySelector('select')).toBeNull()
    expect(root.textContent).toContain('Invite players')
    control(root, 'Games').click()
    await vi.waitFor(() => expect(close).toHaveBeenCalledOnce())
    expect(mocks.stop).toHaveBeenCalledOnce()
  })

  it('requires a network choice only when there are several', async () => {
    mocks.listNetworks.mockResolvedValue({ networks: [network, { interfaceName: 'wlan0', address: '192.168.1.2' }] })
    const { root } = mount()
    await vi.waitFor(() => expect(root.querySelector('select')).toBeTruthy())
    expect(mocks.start).not.toHaveBeenCalled()
    root.querySelector('select')!.value = '1'
    control(root, 'Continue').click()
    await vi.waitFor(() => expect(mocks.start).toHaveBeenCalledWith(expect.objectContaining({ address: '192.168.1.2' })))
  })

  it('offers a temporary hotspot as an alternative and shows two QR codes', async () => {
    mocks.listNetworks.mockResolvedValue({ networks: [] })
    mocks.start.mockResolvedValue({ ssid: 'Temporary', passphrase: 'secret', invitation: 'hereplay:invite', table: lobby })
    const { root } = mount()
    await vi.waitFor(() => expect(root.querySelector('details')).toBeTruthy())
    control(root, 'Create a temporary hotspot').click()
    await vi.waitFor(() => expect(root.querySelectorAll('img')).toHaveLength(2))
    expect(mocks.start).toHaveBeenCalledWith(expect.objectContaining({ mode: 'offline' }))
    expect(root.textContent).toContain('1. Join Temporary')
  })

  it('offers approval and start together when the last guest requests a seat', async () => {
    const { root } = mount()
    await vi.waitFor(() => expect(root.querySelector('.game-invitation')).toBeTruthy())
    const listener = mocks.addListener.mock.calls.find(([event]) => event === 'table')?.[1]
    listener({ ...lobby, pending: ['aB12'] })
    control(root, 'Approve and start').click()
    expect(mocks.approve).toHaveBeenCalledWith({ code: 'aB12', startWhenReady: true })
    listener({ ...lobby, pending: [], connected: 2, started: true })
    expect(root.querySelector('.invite')).toHaveProperty('hidden', true)
    expect(control(root, 'End game')).toBeTruthy()
  })

  it('lets the host retry when a network cannot be opened', async () => {
    mocks.start.mockRejectedValueOnce(new Error('Wi-Fi permission was denied.'))
    const { root } = mount()
    await vi.waitFor(() => expect(root.textContent).toContain('Wi-Fi permission was denied.'))
    expect(mocks.remove).toHaveBeenCalledTimes(2)
    control(root, 'Try again').click()
    await vi.waitFor(() => expect(root.querySelector('.game-invitation')).toBeTruthy())
  })

  it('keeps a started game open and restores its connection after a network loss', async () => {
    const { root } = mount()
    await vi.waitFor(() => expect(root.querySelector('.game-invitation')).toBeTruthy())
    const onTable = mocks.addListener.mock.calls.find(([event]) => event === 'table')?.[1]
    const onLost = mocks.addListener.mock.calls.find(([event]) => event === 'lost')?.[1]
    const playing = { ...lobby, started: true, connected: 2, revision: 2 }
    onTable(playing)
    onLost()
    expect(root.textContent).toContain('Your game is paused.')
    expect(control(root, 'End game')).toBeTruthy()
    expect(mocks.stop).not.toHaveBeenCalled()
    const replacement = { interfaceName: 'wlan0', address: '192.168.0.2' }
    mocks.listNetworks.mockResolvedValue({ networks: [replacement] })
    mocks.start.mockResolvedValue({ ssid: '', passphrase: '', invitation: 'new-endpoint', table: { ...playing, connected: 1, revision: 3 } })
    control(root, 'Restore connection').click()
    await vi.waitFor(() => expect(root.textContent).toContain('Reconnect players'))
    expect(mocks.start).toHaveBeenLastCalledWith(expect.objectContaining({ ...replacement, resume: true }))
    expect(root.querySelector('.invite')).toHaveProperty('hidden', false)
    onTable({ ...playing, revision: 4 })
    expect(root.querySelector('.invite')).toHaveProperty('hidden', true)
    expect(control(root, 'End game')).toBeTruthy()
  })
})
