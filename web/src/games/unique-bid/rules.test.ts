import { describe, expect, it } from 'vitest'
import game from './preview'
import { apply, cards, setup, view, type Card, type GameState } from './rules'

const bid = (state: GameState, seat: number, card: Card) => apply(state, seat, { type: 'bid', round: state.round, card })

describe('Unique Bid', () => {
  it('reveals a round together and awards the highest value that was played once', () => {
    let game = setup(4)
    game = bid(game, 0, 5)
    game = bid(game, 1, 5)
    game = bid(game, 2, 3)
    expect(view(game, 3)).toMatchObject({ phase: 'bidding', submitted: [true, true, true, false] })
    game = bid(game, 3, 2)
    expect(view(game, 0)).toMatchObject({
      phase: 'revealed', bids: [5, 5, 3, 2], roundWinner: 2, scores: [0, 0, 1, 0],
    })
  })

  it('rejects repeat bids, spent cards, and actions from previous rounds', () => {
    let game = bid(setup(2), 0, 4)
    expect(bid(game, 0, 3)).toBe(game)
    expect(apply(game, 1, { type: 'ready', round: 1 })).toBe(game)
    game = bid(game, 1, 2)
    game = apply(game, 0, { type: 'ready', round: 1 })
    expect(apply(game, 0, { type: 'ready', round: 1 })).toBe(game)
    game = apply(game, 1, { type: 'ready', round: 1 })
    expect(game.round).toBe(2)
    expect(bid(game, 0, 4)).toBe(game)
    expect(apply(game, 0, { type: 'bid', round: 1, card: 1 })).toBe(game)
  })

  it('plays five rounds with ten players and shares a tie if all bids are duplicated', () => {
    let game = setup(10)
    for (const card of cards) {
      for (let seat = 0; seat < 10; seat++) game = bid(game, seat, card)
      expect(game.roundWinner).toBeNull()
      if (card < 5) {
        for (let seat = 0; seat < 10; seat++) game = apply(game, seat, { type: 'ready', round: card })
      }
    }
    expect(view(game, 0)).toMatchObject({ phase: 'finished', winners: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] })
    expect(game.hands.every(hand => hand.length === 0)).toBe(true)
    expect(bid(game, 0, 1)).toBe(game)
  })

  it('renders the same other-seat screen for different private choices until reveal', () => {
    const a = game.start(3, 1)
    const b = game.start(3, 1)
    expect(a.act(0, 'bid-1-5')).toBe(true)
    expect(b.act(0, 'bid-1-2')).toBe(true)
    expect(a.screen(1)).toEqual(b.screen(1))
    expect(a.screen(2)).toEqual(b.screen(2))
    expect(a.screen(0).components).toContainEqual({ type: 'text', text: 'Your bid of 5 is locked. Waiting for the other players.' })
    expect(a.act(1, 'bid-1-4')).toBe(true)
    expect(a.act(2, 'bid-1-3')).toBe(true)
    for (let seat = 0; seat < 3; seat++) {
      expect(a.screen(seat).components).toContainEqual({ type: 'score', label: 'Player 1 bid', value: 5 })
    }
  })
})
