export const cards = [1, 2, 3, 4, 5] as const
export type Card = (typeof cards)[number]
export const roundCount = cards.length

export type Move =
  | { type: 'bid'; round: number; card: Card }
  | { type: 'ready'; round: number }

export type GameState = {
  round: number
  phase: 'bidding' | 'revealed' | 'finished'
  hands: readonly (readonly Card[])[]
  bids: readonly (Card | null)[]
  ready: readonly boolean[]
  scores: readonly number[]
  roundWinner: number | null
}

export type PlayerView = {
  round: number
  scores: readonly number[]
} & (
  | { phase: 'bidding'; remaining: readonly Card[]; ownBid: Card | null; submitted: readonly boolean[] }
  | { phase: 'revealed'; bids: readonly Card[]; roundWinner: number | null; ready: readonly boolean[]; ownReady: boolean }
  | { phase: 'finished'; bids: readonly Card[]; roundWinner: number | null; winners: readonly number[] }
)

export function setup(players: number): GameState {
  if (!Number.isInteger(players) || players < 2 || players > 10) throw new Error('Unique Bid needs 2–10 players.')
  return {
    round: 1,
    phase: 'bidding',
    hands: Array.from({ length: players }, () => [...cards]),
    bids: Array.from({ length: players }, () => null),
    ready: Array.from({ length: players }, () => false),
    scores: Array.from({ length: players }, () => 0),
    roundWinner: null,
  }
}

export function apply(state: GameState, seat: number, move: Move): GameState {
  if (!Number.isInteger(seat) || seat < 0 || seat >= state.hands.length || move.round !== state.round) return state

  if (move.type === 'bid') {
    if (state.phase !== 'bidding' || state.bids[seat] !== null || !state.hands[seat].includes(move.card)) return state
    const bids = [...state.bids]
    bids[seat] = move.card
    const hands = state.hands.map((hand, player) => player === seat ? hand.filter(card => card !== move.card) : hand)
    if (bids.some(bid => bid === null)) return { ...state, bids, hands }

    const winningCard = [...cards].reverse().find(card => bids.filter(bid => bid === card).length === 1)
    const roundWinner = winningCard === undefined ? null : bids.indexOf(winningCard)
    const scores = state.scores.map((score, player) => score + Number(player === roundWinner))
    return { ...state, bids, hands, roundWinner, scores, phase: state.round === roundCount ? 'finished' : 'revealed' }
  }

  if (state.phase !== 'revealed' || state.ready[seat]) return state
  const ready = state.ready.map((confirmed, player) => confirmed || player === seat)
  if (!ready.every(Boolean)) return { ...state, ready }
  return {
    ...state,
    round: state.round + 1,
    phase: 'bidding',
    ready: ready.map(() => false),
    bids: state.bids.map(() => null),
    roundWinner: null,
  }
}

/** Full match state is never part of a player view. Only this seat's cards and bid can appear before a reveal. */
export function view(state: GameState, seat: number): PlayerView {
  if (!Number.isInteger(seat) || seat < 0 || seat >= state.hands.length) throw new Error('Unknown player.')
  const publicScores = { round: state.round, scores: [...state.scores] }
  if (state.phase === 'bidding') {
    return {
      ...publicScores,
      phase: 'bidding',
      remaining: [...state.hands[seat]],
      ownBid: state.bids[seat],
      submitted: state.bids.map(bid => bid !== null),
    }
  }

  const revealed = { ...publicScores, bids: state.bids.filter(bid => bid !== null), roundWinner: state.roundWinner }
  if (state.phase === 'revealed') return { ...revealed, phase: 'revealed', ready: [...state.ready], ownReady: state.ready[seat] }
  const highestScore = Math.max(...state.scores)
  const winners = state.scores.flatMap((score, index) => score === highestScore ? [index] : [])
  return { ...revealed, phase: 'finished', winners }
}
