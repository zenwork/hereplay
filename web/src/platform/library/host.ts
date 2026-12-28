import { Capacitor, registerPlugin } from '@capacitor/core'
import { mountHotspotPilot } from '../hotspot/host'
import { setTheme } from '../hotspot/roles'
import { renderScreen, validateScreen } from '../screens/screen'

type Game = {
  gameId: string
  title: string
  edition: number
  version: string
  minPlayers: number
  maxPlayers: number
}

const library = registerPlugin<{
  list(): Promise<{ enabled: boolean; games: Game[] }>
  pick(): Promise<{ game?: Game; owned?: boolean }>
  discard(): Promise<void>
  install(options: { grantTestOwnership: boolean }): Promise<void>
  play(options: { gameId: string; edition: number; players: number }): Promise<{ game: Game }>
  screen(options: { seat: number }): Promise<{ screen: unknown }>
  act(options: { seat: number; action: string }): Promise<{ screen: unknown }>
  stop(): Promise<void>
}>('GameLibrary')

function button(label: string, act: () => void, primary = false) {
  const element = document.createElement('button')
  element.type = 'button'
  element.textContent = label
  element.className = primary ? 'primary' : 'secondary'
  element.addEventListener('click', act)
  return element
}

export function mountGameLibrary(root: HTMLElement): void {
  if (Capacitor.getPlatform() !== 'android') return
  const section = document.createElement('section')
  section.className = 'host-pilot'
  const panel = document.createElement('div')
  panel.className = 'host-content'
  panel.hidden = true
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  status.className = 'type-strong'
  const content = document.createElement('div')
  content.className = 'actions'
  panel.append(status, content)
  let working = false
  let playing = false
  let hosting = false

  async function run(operation: () => Promise<void>) {
    if (working) return
    working = true
    status.textContent = ''
    try { await operation() }
    catch (error) { status.textContent = error instanceof Error ? error.message : 'The game library could not complete the request.' }
    finally { working = false }
  }

  const toggle = button('Game library', () => {
    void run(async () => {
      if (panel.hidden) {
        panel.hidden = false
        toggle.textContent = 'Back'
        await showLibrary()
      } else {
        if (hosting) {
          content.querySelector<HTMLButtonElement>('.game-hosting > .host-toggle')?.click()
          return
        }
        if (playing && !confirm('Leave this game? This test game does not save progress.')) return
        await library.stop()
        await library.discard()
        playing = false
        panel.hidden = true
        toggle.textContent = 'Game library'
        setTheme(section)
        content.replaceChildren()
      }
    })
  })
  toggle.className = 'host-toggle'
  section.append(toggle, panel)
  root.append(section)

  async function showLibrary() {
    const { enabled, games } = await library.list()
    content.replaceChildren()
    setTheme(section)
    const title = document.createElement('h2')
    title.className = 'type-title'
    title.textContent = 'Game library'
    content.append(title)
    if (!enabled) {
      content.append('Game package import is available in playtest builds.')
      return
    }
    if (!games.length) {
      const empty = document.createElement('p')
      empty.textContent = 'No packages installed. Import a signed test game from Downloads.'
      content.append(empty)
    }
    for (const game of games) {
      const item = document.createElement('section')
      item.className = 'game-tile actions'
      item.dataset.theme = 'yellow'
      const heading = document.createElement('h3')
      heading.className = 'type-section'
      heading.textContent = game.title
      const version = document.createElement('p')
      version.className = 'type-label'
      version.textContent = 'Edition ' + game.edition + ' · ' + game.version + ' · Ready offline'
      const label = document.createElement('label')
      label.textContent = 'Players'
      const select = document.createElement('select')
      for (let players = game.minPlayers; players <= game.maxPlayers; players++) {
        select.append(new Option(String(players), String(players)))
      }
      label.append(select)
      item.append(heading, version, label, button('Play offline', () => {
        void run(() => startGame(game, Number(select.value)))
      }, true))
      if (game.maxPlayers >= 2) {
        const host = button('Host game', () => {
          void run(async () => {
            hosting = true
            content.replaceChildren()
            mountHotspotPilot(content, {
              ...game, players: Math.max(2, Number(select.value)), onClose: () => {
                hosting = false
                void showLibrary().catch(() => { status.textContent = 'Could not reopen the game library.' })
              },
            })
          })
        })
        const updateHostLabel = () => { host.textContent = 'Host for ' + Math.max(2, Number(select.value)) + ' players' }
        select.addEventListener('change', updateHostLabel)
        updateHostLabel()
        item.append(host)
      }
      content.append(item)
    }
    content.append(button('Import game package', () => { void run(importGame) }, !games.length))
  }

  async function importGame() {
    const { game, owned } = await library.pick()
    if (!game) return
    content.replaceChildren()
    const title = document.createElement('h2')
    title.className = 'type-title'
    title.textContent = 'Install ' + game.title
    const detail = document.createElement('p')
    detail.textContent = 'Edition ' + game.edition + ' · Version ' + game.version
    content.append(title, detail)
    const install = button(owned ? 'Install owned edition' : 'Add test ownership and install', () => {
      void run(async () => {
        install.disabled = true
        status.textContent = 'Checking game package…'
        try {
          await library.install({ grantTestOwnership: !owned })
          await showLibrary()
          status.textContent = game.title + ' is ready offline.'
        } finally { install.disabled = false }
      })
    }, true)
    content.append(install, button('Cancel', () => {
      void run(async () => { await library.discard(); await showLibrary() })
    }))
  }

  async function startGame(game: Game, players: number) {
    const result = await library.play({ gameId: game.gameId, edition: game.edition, players })
    playing = true
    setTheme(section, 'yellow')
    const heading = document.createElement('h2')
    heading.className = 'type-section'
    heading.textContent = result.game.title + ' · ' + result.game.version
    const screen = document.createElement('div')
    const seat = document.createElement('select')
    const label = document.createElement('label')
    label.textContent = 'Player'
    for (let index = 0; index < players; index++) seat.append(new Option('Player ' + (index + 1), String(index)))
    label.append(seat)
    function show(view: unknown, player: number) {
      if (Number(seat.value) !== player) return
      validateScreen(view)
      renderScreen(screen, view, action => {
        void run(async () => {
          const reply = await library.act({ seat: player, action })
          show(reply.screen, player)
        })
      })
    }
    const reveal = button('Show player screen', () => {
      void run(async () => {
        const player = Number(seat.value)
        const result = await library.screen({ seat: player })
        show(result.screen, player)
      })
    }, true)
    seat.addEventListener('change', () => screen.replaceChildren())
    const leave = button('Back to library', () => {
      void run(async () => {
        if (!confirm('Leave this game? This test game does not save progress.')) return
        await library.stop()
        playing = false
        await showLibrary()
      })
    })
    content.replaceChildren(heading, ...(players > 1 ? [label, reveal] : []), screen, leave)
    if (players === 1) show((await library.screen({ seat: 0 })).screen, 0)
  }
}
