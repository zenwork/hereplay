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

it('accepts choices made from the same round revision and keeps them private on the wire', () => {
  const table = createTable({ game: 'unique-bid', players: 3, seed: 1 })
  const initial = table.frame(2).revision
  const before = { revision: initial, player: 1, action: 'bid-1-5' }
  expect(table.receive(2, before)).toBe(false)
  expect(table.receive(1, before)).toBe(true)
  expect(table.receive(1, { ...before, action: 'bid-1-4' })).toBe(false)
  const guest = JSON.stringify(table.frame(2))
  expect(guest).toContain('Player 1 has bid.')
  expect(guest).not.toContain('Your bid of 5')
  expect(guest).not.toContain('Player 1 bid')
  expect(table.receive(2, { revision: initial, player: 2, action: 'bid-1-4' })).toBe(true)
  expect(table.receive(3, { revision: initial, player: 3, action: 'bid-1-3' })).toBe(true)
  const reveal = table.frame(2)
  expect(reveal.seats[0].screen.components).toContainEqual({ type: 'score', label: 'Player 1 bid', value: 5 })
  expect(table.receive(3, { revision: initial, player: 3, action: 'ready-1' })).toBe(false)
  for (let player = 1; player <= 3; player++) {
    expect(table.receive(player, { revision: reveal.revision, player, action: 'ready-1' })).toBe(true)
  }
  expect(table.receive(3, { revision: reveal.revision, player: 3, action: 'bid-2-2' })).toBe(false)
  expect(table.receive(3, { revision: table.frame(3).revision, player: 3, action: 'bid-1-2' })).toBe(false)
})
