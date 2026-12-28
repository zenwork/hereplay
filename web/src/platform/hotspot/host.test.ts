// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const table = {
  started: true, accepting: true, pending: [], players: 10, connected: 1, revision: 0,
  screen: { schema: 1, components: [{ type: 'button', label: 'Add one', action: 'increment' }] },
}

const mocks = vi.hoisted(() => ({
  start: vi.fn(), stop: vi.fn(), act: vi.fn(), addListener: vi.fn(), listNetworks: vi.fn(), qr: vi.fn(), remove: vi.fn(),
}))
vi.mock('@capacitor/core', () => ({ Capacitor: { getPlatform: () => 'android' }, registerPlugin: () => mocks }))
vi.mock('qrcode', () => ({ default: { toDataURL: mocks.qr } }))
import { mountHotspotPilot } from './host'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.addListener.mockResolvedValue({ remove: mocks.remove })
  mocks.listNetworks.mockResolvedValue({ networks: [{ interfaceName: 'ap0', address: '192.168.43.1' }] })
  mocks.remove.mockResolvedValue(undefined)
  mocks.stop.mockResolvedValue(undefined)
  mocks.qr.mockResolvedValue('data:image/png;base64,')
})
afterEach(() => { document.body.replaceChildren(); vi.unstubAllGlobals() })

async function openPanel() {
  const root = document.createElement('div')
  document.body.append(root)
  mountHotspotPilot(root)
  root.querySelector<HTMLButtonElement>('.host-toggle')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain('ap0 · 192.168.43.1'))
  return root
}

describe('hotspot pilot', () => {
  it('uses the existing hotspot by default and only displays a game QR code', async () => {
    mocks.start.mockResolvedValue({ ssid: '', passphrase: '', invitation: 'hereplay:invite-one', table })
    const root = await openPanel()
    expect(root.textContent).toContain('Every player must join that hotspot, even if their phone has 5G or mobile data.')
    expect(root.textContent).toContain('encrypted connection')
    root.querySelector<HTMLButtonElement>('.primary')!.click()
    await vi.waitFor(() => expect(root.textContent).toContain('Connection test ready'))
    expect(mocks.start).toHaveBeenCalledWith({ mode: 'existing', interfaceName: 'ap0', address: '192.168.43.1' })
    expect(mocks.qr).toHaveBeenCalledOnce()
    expect(mocks.qr).toHaveBeenCalledWith('hereplay:invite-one', expect.objectContaining({ width: 360 }))
    expect(root.textContent).toContain('Every player must join your hotspot, even if their phone has 5G or mobile data.')
    expect(root.textContent).not.toContain('Password:')
    vi.stubGlobal('confirm', () => true)
    root.querySelector<HTMLButtonElement>('.host-toggle')!.click()
    await vi.waitFor(() => expect(mocks.stop).toHaveBeenCalledOnce())
  })
  it('offers an app-created hotspot as an alternative with separate QR codes', async () => {
    mocks.start.mockResolvedValue({ ssid: 'table;test', passphrase: 'secret', invitation: 'hereplay:invite-two', table })
    const root = await openPanel()
    const mode = root.querySelector<HTMLSelectElement>('select')!
    mode.value = 'offline'; mode.dispatchEvent(new Event('change'))
    root.querySelector<HTMLButtonElement>('.primary')!.click()
    await vi.waitFor(() => expect(root.textContent).toContain('Connection test ready'))
    expect(mocks.start).toHaveBeenCalledWith({ mode: 'offline' })
    expect(mocks.qr).toHaveBeenCalledWith('WIFI:T:WPA;S:table\\;test;P:secret;;')
    expect(root.querySelectorAll('img')).toHaveLength(2)
  })
  it('requires an explicit selection when several addresses exist', async () => {
    mocks.listNetworks.mockResolvedValue({ networks: [{ interfaceName: 'wlan0', address: '192.168.1.2' }, { interfaceName: 'ap0', address: '192.168.43.1' }] })
    const root = await openPanel()
    root.querySelector<HTMLButtonElement>('.primary')!.click()
    expect(root.textContent).toContain('Select your hotspot address before starting.')
    expect(mocks.start).not.toHaveBeenCalled()
  })
  it('reports a denied permission and removes listeners', async () => {
    mocks.start.mockRejectedValue(new Error('Wi-Fi permission was denied.'))
    const root = await openPanel()
    const mode = root.querySelector<HTMLSelectElement>('select')!
    mode.value = 'offline'; mode.dispatchEvent(new Event('change'))
    root.querySelector<HTMLButtonElement>('.primary')!.click()
    await vi.waitFor(() => expect(root.textContent).toContain('Wi-Fi permission was denied.'))
    expect(mocks.remove).toHaveBeenCalledTimes(2)
    expect(root.textContent).toContain('Solo and pass-and-play remain available.')
  })
})
