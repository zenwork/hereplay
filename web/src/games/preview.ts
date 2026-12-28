import type { PlayerScreen } from '../platform/screens/screen'

/** A new match encloses its own rules and private state. Seat indices start at zero. */
export interface PreviewGame {
  id: string
  title: string
  minPlayers: number
  maxPlayers: number
  /** Opt in when each decision window has distinct action IDs and permits different seats to act together. */
  roundScopedActions?: true
  start(players: number, seed: number): {
    screen(seat: number): PlayerScreen
    act(seat: number, action: string): boolean
  }
}
