import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

type Token = { name: string; value: string | Record<string, string> }
const tokens: { color: { themes: { id: string }[]; tokens: Token[] } } = JSON.parse(readFileSync('../design/tokens.json', 'utf8'))

function color(name: string, theme: string): string {
  const { value } = tokens.color.tokens.find(token => token.name === name)!
  return typeof value === 'string' ? value : value[theme]
}

function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map(start => {
    const part = Number.parseInt(hex.slice(start, start + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue
}

function contrast(first: string, second: string): number {
  const [dark, light] = [luminance(first), luminance(second)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

test('generated styles match the tokens', () => {
  execFileSync('node', ['../design/build.mjs', '--check'])
})

test.each(tokens.color.themes.map(theme => theme.id))('ink is readable on the %s ground', theme => {
  expect(contrast(color('ink', theme), color('ground', theme))).toBeGreaterThanOrEqual(7)
})

test.each([
  ['ink', 'surface'], ['on-ink', 'ink'], ['ink-muted', 'surface'], ['ink-muted', 'ground'],
  ['error', 'surface'], ['error', 'ground'],
])('%s is readable on %s in the app', (text, behind) => {
  expect(contrast(color(text, 'app'), color(behind, 'app'))).toBeGreaterThanOrEqual(4.5)
})
