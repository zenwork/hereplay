import { registerPlugin } from '@capacitor/core'
import type { GameModule } from '../../games/contract'
import { mountApp } from '../app'
import { mountJoining } from '../hotspot/guest'
import { mountHosting } from '../hotspot/host'
import { button, option, page, paragraph, title } from '../hotspot/roles'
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
  list(): Promise<{ games: Game[]; notice?: string }>
  play(options: { gameId: string; edition: number; players: number }): Promise<{ game: Game }>
  screen(options: { seat: number }): Promise<{ screen: unknown }>
  act(options: { seat: number; action: string }): Promise<{ screen: unknown }>
  stop(): Promise<void>
}>('GameLibrary')

export function mountGameLibrary(root: HTMLElement, bundled: readonly GameModule[]): void {
  function home() { void showGames() }

  async function showGames() {
    const join = button('Join game', () => mountJoining(root, home), 'text')
    join.disabled = true
    const { content } = page(root, undefined, join)
    const gamesList = document.createElement('div')
    gamesList.className = 'actions'
    const notice = paragraph('Loading games…', 'flow-status')
    notice.setAttribute('role', 'status')
    content.append(title('Games'), notice, gamesList)
    try {
      const { games, notice: detail } = await library.list()
      notice.textContent = detail ?? ''
      for (const game of games) {
        const tile = document.createElement('section')
        tile.className = 'game-tile actions'
        tile.dataset.theme = 'yellow'
        const name = games.filter(other => other.gameId === game.gameId).length > 1
          ? game.title + ' · Edition ' + game.edition : game.title
        const players = document.createElement('select')
        players.setAttribute('aria-label', 'Players for ' + name)
        for (let count = game.minPlayers; count <= game.maxPlayers; count++) {
          players.append(option(String(count), String(count)))
        }
        players.value = String(Math.max(game.minPlayers, Math.min(2, game.maxPlayers)))
        const controls = document.createElement('div')
        controls.className = 'game-controls'
        const local = button('Play and pass', () => { void play(game, Number(players.value)) })
        const host = button('Host game', () => mountHosting(root, {
          ...game, players: Math.max(2, Number(players.value)),
        }, home), 'primary')
        controls.append(local)
        if (game.maxPlayers >= 2) controls.append(host)
        const count = document.createElement('label')
        count.className = 'inline-choice'
        count.append('Players', players)
        tile.append(title(name, 'h2'), count, controls)
        gamesList.append(tile)
      }
      if (!games.length) showBundled(gamesList)
    } catch {
      notice.textContent = 'Could not load installed games.'
      showBundled(gamesList)
    } finally {
      join.disabled = false
    }
  }

  function showBundled(list: HTMLElement) {
    if (!bundled.length) return
    const tile = document.createElement('section')
    tile.dataset.theme = 'yellow'
    tile.className = 'game-tile actions'
    tile.append(title(bundled[0].title, 'h2'), button('Play and pass', () => {
      const { content } = page(root, undefined, button('Games', () => {
        if (!confirm('Leave this game?')) return
        unmount()
        home()
      }, 'text'))
      const unmount = mountApp(content, bundled)
    }, 'primary'))
    list.append(tile)
  }

  async function play(game: Game, players: number) {
    let busy = true
    const back = button('Games', () => {
      if (busy || !confirm('Leave this game?')) return
      void library.stop().then(home).catch(() => { notice.textContent = 'Could not close the game.' })
    }, 'text')
    const { shell, content } = page(root, undefined, back)
    shell.dataset.theme = 'yellow'
    const notice = paragraph('Loading game…')
    notice.setAttribute('role', 'status')
    const screen = document.createElement('div')
    const seat = document.createElement('select')
    const label = document.createElement('label')
    label.className = 'inline-choice'
    label.append('Player', seat)
    for (let index = 0; index < players; index++) seat.append(option('Player ' + (index + 1), String(index)))
    const reveal = button('Show player screen', () => {
      const player = Number(seat.value)
      void run(async () => { show((await library.screen({ seat: player })).screen, player) })
    }, 'primary')
    function show(view: unknown, player: number) {
      if (Number(seat.value) !== player) return
      validateScreen(view)
      renderScreen(screen, view, action => {
        void run(async () => { show((await library.act({ seat: player, action })).screen, player) })
      })
    }
    async function run(operation: () => Promise<void>) {
      if (busy) return
      busy = true
      notice.textContent = ''
      try { await operation() }
      catch (error) { notice.textContent = error instanceof Error ? error.message : 'Could not play this game.' }
      finally { busy = false }
    }
    seat.addEventListener('change', () => screen.replaceChildren())
    content.append(notice)
    try {
      await library.play({ gameId: game.gameId, edition: game.edition, players })
      notice.textContent = ''
      if (players > 1) content.append(label, reveal)
      content.append(screen)
      if (players === 1) show((await library.screen({ seat: 0 })).screen, 0)
    } catch (error) {
      notice.textContent = error instanceof Error ? error.message : 'Could not open the game.'
    } finally { busy = false }
  }

  home()
}
