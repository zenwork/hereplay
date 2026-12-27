import type { GameModule, GameRules } from '../contract'
import { apply, setup, view, type GameState, type Move, type Options } from './rules'
import { mountBankOrRoll } from './ui'

export const bankOrRollRules: GameRules<GameState, Move, ReturnType<typeof view>, Options> = { setup, apply, view }

export const bankOrRoll: GameModule = {
  id: 'bank-or-roll',
  title: 'Bank or roll',
  description: 'Push your luck. Bank your points. Know when to stop.',
  minPlayers: 1,
  maxPlayers: 10,
  mount: mountBankOrRoll,
}
