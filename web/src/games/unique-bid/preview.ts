import type { PreviewGame } from '../preview'
import type { PlayerScreen } from '../../platform/screens/screen'
import { apply, cards, roundCount, setup, view, type Move, type PlayerView } from './rules'

function parseAction(action: string): Move | undefined {
  const bid = /^bid-([1-5])-([1-5])$/.exec(action)
  if (bid) {
    const card = cards.find(value => value === Number(bid[2]))
    if (card !== undefined) return { type: 'bid', round: Number(bid[1]), card }
  }
  const ready = /^ready-([1-4])$/.exec(action)
  if (ready) return { type: 'ready', round: Number(ready[1]) }
}

const player = (seat: number) => 'Player ' + (seat + 1)

function render(info: PlayerView, seat: number): PlayerScreen {
  const components: PlayerScreen['components'] = [
    { type: 'heading', text: 'Unique Bid' },
    { type: 'text', text: 'Round ' + info.round + ' of ' + roundCount + ' · ' + player(seat) },
  ]
  if (info.phase === 'bidding') {
    if (info.ownBid === null) {
      components.push({ type: 'text', text: 'Choose an unused card. The highest bid played by just one player earns a point.' })
      for (const card of info.remaining) {
        components.push({ type: 'button', label: 'Bid ' + card, action: 'bid-' + info.round + '-' + card })
      }
    } else {
      components.push({ type: 'text', text: 'Your bid of ' + info.ownBid + ' is locked. Waiting for the other players.' })
    }
    info.submitted.forEach((submitted, index) => {
      if (index !== seat) components.push({ type: 'text', text: player(index) + (submitted ? ' has bid.' : ' is choosing.') })
    })
  } else {
    components.push({
      type: 'heading',
      text: info.phase === 'finished' ? 'Final reveal' : 'Bids revealed',
    })
    info.bids.forEach((bid, index) => components.push({ type: 'score', label: player(index) + ' bid', value: bid }))
    components.push({
      type: 'text',
      text: info.roundWinner === null ? 'Every bid was duplicated. No point this round.' : player(info.roundWinner) + ' earns one point.',
    })
    if (info.phase === 'revealed') {
      const waiting = info.ready.filter(ready => !ready).length
      if (!info.ownReady) components.push({ type: 'button', label: 'Ready for next round', action: 'ready-' + info.round })
      components.push({ type: 'text', text: waiting + (waiting === 1 ? ' player still reviewing.' : ' players still reviewing.') })
    } else {
      const names = info.winners.map(player).join(' & ')
      components.push({ type: 'text', text: names + (info.winners.length === 1 ? ' wins!' : ' share the win!') })
    }
  }
  components.push({ type: 'heading', text: 'Scores' })
  info.scores.forEach((value, index) => components.push({ type: 'score', label: player(index), value }))
  return { schema: 1, components }
}

export default {
  id: 'unique-bid',
  title: 'Unique Bid',
  minPlayers: 2,
  maxPlayers: 10,
  roundScopedActions: true,
  start(players, _seed) {
    let state = setup(players)
    return {
      screen: seat => render(view(state, seat), seat),
      act(seat, action) {
        const move = parseAction(action)
        if (!move) return false
        const next = apply(state, seat, move)
        if (next === state) return false
        state = next
        return true
      },
    }
  },
} satisfies PreviewGame
