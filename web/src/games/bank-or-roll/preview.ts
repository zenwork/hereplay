import type { PreviewGame } from '../preview'
import type { PlayerScreen } from '../../platform/screens/screen'
import { setup, apply, defaultOptions, view } from './rules'

function render(info: ReturnType<typeof view>): PlayerScreen {
  const components: PlayerScreen['components'] = []
  if (info.finished) {
    const result = info.scores.length === 1
      ? (info.scores[0] >= defaultOptions.target ? 'Target reached!' : 'Try again!')
      : info.winners.map(i => 'Player ' + (i + 1)).join(' & ') + (info.winners.length > 1 ? ' tie!' : ' wins!')
    components.push({ type: 'heading', text: result })
  } else {
    components.push(
      { type: 'heading', text: info.myTurn ? 'Your turn' : 'Waiting for Player ' + (info.seat + 1) },
      { type: 'text', text: 'Round ' + info.round + ' of ' + defaultOptions.rounds },
    )
    if (info.lastRoll !== null) components.push({ type: 'die', value: info.lastRoll })
    components.push({ type: 'score', label: 'Unbanked', value: info.turnTotal })
    if (info.myTurn) {
      components.push({ type: 'button', label: 'Roll the die', action: 'roll' })
      if (info.canBank) components.push({ type: 'button', label: 'Bank ' + info.turnTotal + ' points', action: 'bank' })
      components.push({ type: 'text', text: 'Roll a 1 and lose your turn total.' })
    }
  }
  info.scores.forEach((value, index) => components.push({ type: 'score', label: 'Player ' + (index + 1), value }))
  return { schema: 1, components }
}

export default {
  id: 'bank-or-roll',
  title: 'Bank or roll',
  minPlayers: 1,
  maxPlayers: 10,
  start(players, seed) {
    let state = setup(Array.from({ length: players }, (_, i) => String(i)), defaultOptions, seed)
    return {
      screen: seat => render(view(state, String(seat))),
      act(seat, action) {
        if (action !== 'roll' && action !== 'bank') return false
        const next = apply(state, String(seat), { type: action }, defaultOptions)
        if (next === state) return false
        state = next
        return true
      },
    }
  },
} satisfies PreviewGame
