export type GameState = {
  scores: number[]
  seat: number
  round: number
  turnTotal: number
  lastRoll: number | null
  seed: number
  finished: boolean
}

export type Move = { type: 'roll' } | { type: 'bank' }
export type Options = { rounds: number; target: number; losingFace: number }
export const defaultOptions: Options = { rounds: 5, target: 45, losingFace: 1 }

export function setup(seats: string[], options: Options, seed: number): GameState {
  if (seats.length < 1 || seats.length > 10 || !Number.isInteger(options.rounds) || options.rounds < 1 || !Number.isInteger(options.target) || options.target < 1 || !Number.isInteger(options.losingFace) || options.losingFace < 1 || options.losingFace > 6) throw new Error('Invalid game settings')
  return { scores: seats.map(() => 0), seat: 0, round: 1, turnTotal: 0, lastRoll: null, seed: seed >>> 0, finished: false }
}

function nextTurn(state: GameState, options: Options): GameState {
  const nextSeat = (state.seat + 1) % state.scores.length
  const nextRound = state.round + (nextSeat === 0 ? 1 : 0)
  return { ...state, seat: nextSeat, round: Math.min(nextRound, options.rounds), turnTotal: 0, finished: nextRound > options.rounds }
}

export function apply(state: GameState, seat: string, move: Move, options: Options): GameState {
  if (state.finished || seat !== String(state.seat)) return state
  if (move.type === 'bank') {
    if (state.turnTotal === 0) return state
    const scores = state.scores.slice()
    scores[state.seat] += state.turnTotal
    return nextTurn({ ...state, scores, lastRoll: null }, options)
  }
  if (move.type !== 'roll') return state
  const seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  const roll = Math.floor(seed / 4294967296 * 6) + 1
  const rolled = { ...state, seed, lastRoll: roll }
  return roll === options.losingFace ? nextTurn(rolled, options) : { ...rolled, turnTotal: state.turnTotal + roll }
}

export function view(state: GameState, seat: string) {
  const myTurn = seat === String(state.seat) && !state.finished
  const high = Math.max(...state.scores)
  return {
    scores: [...state.scores], seat: state.seat, round: state.round, turnTotal: state.turnTotal,
    lastRoll: state.lastRoll, finished: state.finished, myTurn, canBank: myTurn && state.turnTotal > 0,
    winners: state.finished ? state.scores.flatMap((score, index) => score === high ? [index] : []) : [],
  }
}
