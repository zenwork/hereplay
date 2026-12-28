import type { PreviewGame } from '../src/games/preview'
import { validateScreen, type PlayerScreen } from '../src/platform/screens/screen'

export interface Settings { game: string; players: number; seed: number }
export interface Frame {
  revision: number
  title: string
  seats: { player: number; screen: PlayerScreen }[]
  controls?: { settings: Settings; games: Omit<PreviewGame, 'start'>[] }
}

/** One in-memory match. The developer can act for any seat, a guest for its selected seat only. */
export class Table {
  private revision = 0
  private match!: ReturnType<PreviewGame['start']>
  private seats: Frame['seats'] = []
  private offers: Map<string, number>[] = []
  private game!: PreviewGame
  settings!: Settings

  constructor(private games: PreviewGame[], previous?: Settings) {
    const first = games[0]
    if (!first) throw new Error('Add a game with a preview.ts adapter')
    if (!previous || !this.start(previous)) {
      const players = Math.max(first.minPlayers, Math.min(first.maxPlayers, 2))
      if (!this.start({ game: first.id, players, seed: 1 })) throw new Error('Invalid game settings')
    }
  }

  private start({ game, players, seed }: Settings) {
    const selected = this.games.find(item => item.id === game)
    if (!selected || !Number.isInteger(players) || players < Math.max(1, selected.minPlayers) ||
        players > Math.min(10, selected.maxPlayers) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) return false
    this.match = selected.start(players, seed)
    this.offers = []
    this.settings = { game, players, seed }
    this.game = selected
    this.refresh()
    return true
  }

  private refresh() {
    this.seats = Array.from({ length: this.settings.players }, (_, i) => {
      const screen = this.match.screen(i)
      validateScreen(screen)
      return { player: i + 1, screen }
    })
    this.revision++
    this.offers = this.seats.map(({ screen }, seat) => {
      const previous = this.offers[seat]
      const active = new Map<string, number>()
      for (const component of screen.components) {
        if (component.type === 'button') active.set(component.action, previous?.get(component.action) ?? this.revision)
      }
      return active
    })
  }

  frame(player?: number): Frame {
    const seats = player === undefined ? this.seats : this.seats.filter(seat => seat.player === player)
    const frame: Frame = { revision: this.revision, title: this.game.title, seats }
    if (player === undefined) {
      frame.controls = {
        settings: this.settings,
        games: this.games.map(({ id, title, minPlayers, maxPlayers }) => ({ id, title, minPlayers, maxPlayers })),
      }
    }
    return frame
  }

  receive(player: number | undefined, message: unknown) {
    if (!message || typeof message !== 'object') return false
    if ('restart' in message) {
      return player === undefined && !!message.restart && typeof message.restart === 'object' &&
        this.start(message.restart as Settings)
    }
    if (!('revision' in message) || typeof message.revision !== 'number' ||
        !Number.isInteger(message.revision) || message.revision > this.revision || !('player' in message) ||
        typeof message.player !== 'number' || !Number.isInteger(message.player) ||
        (player !== undefined && player !== message.player) ||
        !('action' in message) || typeof message.action !== 'string') return false
    const index = message.player - 1
    const offeredSince = this.offers[index]?.get(message.action)
    if (offeredSince === undefined ||
        message.revision < (this.game.roundScopedActions ? offeredSince : this.revision)) return false
    if (!this.match.act(index, message.action)) return false
    this.refresh()
    return true
  }
}
