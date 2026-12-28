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
