// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { renderScreen, validateScreen } from './screen'

it('renders text literally and submits only the action ID', () => {
  const root = document.createElement('div')
  const act = vi.fn()
  renderScreen(root, { schema: 1, components: [
    { type: 'heading', text: '<img src="example">' },
    { type: 'button', label: 'Roll', action: 'roll' },
  ] }, act)
  expect(root.querySelector('img')).toBeNull()
  expect(root.textContent).toContain('<img')
  root.querySelector('button')!.click()
  expect(act).toHaveBeenCalledWith('roll')
})

it('rejects unknown fields, unsupported controls and invalid values', () => {
  for (const component of [
    { type: 'die', value: 7 }, { type: 'score', label: 'Score', value: Infinity },
    { type: 'text', text: 'hello', seed: 123 }, { type: 'link', href: 'file:///example' },
    { type: 'button', label: 'Roll', action: 'call()' }, { type: 'text', text: 'x'.repeat(201) },
  ]) expect(() => validateScreen({ schema: 1, components: [component] })).toThrow()
  expect(() => validateScreen({ schema: 1, components: Array(65).fill({ type: 'die', value: 1 }) })).toThrow()
  expect(() => validateScreen({ schema: 2, components: [{ type: 'die', value: 2 }] })).toThrow()
})

it('draws a die beside its total and the last scores as the scoreboard', () => {
  const root = document.createElement('div')
  renderScreen(root, { schema: 1, components: [
    { type: 'heading', text: 'Your turn' }, { type: 'die', value: 5 }, { type: 'score', label: 'Unbanked', value: 23 },
    { type: 'button', label: 'Roll', action: 'roll' }, { type: 'button', label: 'Bank', action: 'bank' },
    { type: 'score', label: 'Player 1', value: 41 }, { type: 'score', label: 'Player 2', value: 36 },
  ] }, vi.fn())
  expect(root.querySelector('.turn .die')!.getAttribute('aria-label')).toBe('Rolled 5')
  expect(root.querySelectorAll('.die circle')).toHaveLength(5)
  expect(root.querySelector('.turn .total')!.textContent).toBe('23Unbanked')
  expect([...root.querySelectorAll('.actions button')].map(button => button.className)).toEqual(['primary', 'secondary'])
  expect(root.querySelector('.scoreboard')!.textContent).toBe('Player 141Player 236')
})

it('keeps scores in the middle of a screen as rows', () => {
  const root = document.createElement('div')
  renderScreen(root, { schema: 1, components: [
    { type: 'score', label: 'Player 1 bid', value: 3 }, { type: 'score', label: 'Player 2 bid', value: 5 },
    { type: 'text', text: 'Player 2 earns one point.' }, { type: 'score', label: 'Player 1', value: 0 },
  ] }, vi.fn())
  expect(root.querySelectorAll('.score')).toHaveLength(2)
  expect(root.querySelectorAll('.scoreboard dd')).toHaveLength(1)
})
