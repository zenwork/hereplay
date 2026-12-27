import { describe, expect, it } from 'vitest'
import { apply, defaultOptions, setup, view } from './rules'

describe('Bank or roll', () => {
  it('rejects moves from another seat and banking zero', () => {
    const state = setup(['a', 'b'], defaultOptions, 1)
    expect(apply(state, '1', { type: 'roll' }, defaultOptions)).toBe(state)
    expect(apply(state, '0', { type: 'bank' }, defaultOptions)).toBe(state)
  })
  it('banks points and gives every player one turn per round', () => {
    const options = { ...defaultOptions, rounds: 1 }
    let state = setup(['a', 'b'], options, 1)
    state = { ...state, turnTotal: 5 }
    state = apply(state, '0', { type: 'bank' }, options)
    expect([state.seat, state.round, state.scores[0]]).toEqual([1, 1, 5])
    state = apply({ ...state, turnTotal: 5 }, '1', { type: 'bank' }, options)
    expect(state.finished).toBe(true)
    expect(view(state, '0')?.winners).toEqual([0, 1])
  })
  it('loses unbanked points on a losing roll and is repeatable from a seed', () => {
    const options = { ...defaultOptions, losingFace: 2 }
    const state = { ...setup(['a', 'b'], options, 1), turnTotal: 8 }
    const result = apply(state, '0', { type: 'roll' }, options)
    expect(result.lastRoll).toBe(2)
    expect(result.turnTotal).toBe(0)
    expect(result.seat).toBe(1)
    expect(apply(state, '0', { type: 'roll' }, options)).toEqual(result)
  })
})
