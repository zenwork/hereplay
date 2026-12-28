import { describe, expect, it } from 'vitest'
import { createTable } from './catalog'

describe('game preview', () => {
  it('keeps the laptop and a guest in sync without sending other screens or the seed', () => {
    const table = createTable({ game: 'bank-or-roll', players: 2, seed: 1 })
    const before = table.frame(2)
    expect(before.controls).toBeUndefined()
    expect(JSON.stringify(before)).not.toContain('seed')
    expect(before.seats).toEqual([table.frame().seats[1]])
    expect(before.seats[0].screen.components.some(c => c.type === 'button')).toBe(false)

    const roll = { revision: before.revision, player: 1, action: 'roll' }
    expect(table.receive(2, roll)).toBe(false)
    expect(table.receive(2, { ...roll, player: 2 })).toBe(false)
    expect(table.receive(undefined, { ...roll, action: 'bank' })).toBe(false)
    expect(table.receive(undefined, roll)).toBe(true)
    expect(table.receive(undefined, roll)).toBe(false)
    expect(table.receive(undefined, { revision: table.frame().revision, player: 1, action: 'bank' })).toBe(true)
    const turn = table.frame(2)
    expect(turn.seats[0].screen.components).toContainEqual({ type: 'heading', text: 'Your turn' })
    expect(table.receive(2, { revision: turn.revision, player: 2, action: 'roll' })).toBe(true)
    expect(table.frame().seats[1].screen.components).toContainEqual({ type: 'die', value: 3 })
  })

  it('keeps restart on the laptop, supports ten seats and repeats the seed', () => {
    const table = createTable()
    const restart = { game: 'bank-or-roll', players: 10, seed: 42 }
    expect(table.receive(2, { restart })).toBe(false)
    for (const invalid of [{ players: 11 }, { players: 1.1 }, { seed: -1 }, { game: 'missing' }]) {
      expect(table.receive(undefined, { restart: { ...restart, ...invalid } })).toBe(false)
    }
    const firstRoll = () => {
      expect(table.receive(undefined, { restart })).toBe(true)
      expect(table.frame().seats).toHaveLength(10)
      expect(table.receive(1, { revision: table.frame().revision, player: 1, action: 'roll' })).toBe(true)
      return table.frame().seats
    }
    expect(firstRoll()).toEqual(firstRoll())
    expect(table.receive(undefined, { restart: { ...restart, players: 1 } })).toBe(true)
    expect(table.frame(2).seats).toHaveLength(0)
  })
})
