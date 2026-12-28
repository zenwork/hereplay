// Generates the web and iPhone styles from tokens.json.
// Run `node design/build.mjs` after editing tokens.json, or add --check to only compare.
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const path = file => fileURLToPath(new URL(file, import.meta.url))
const tokens = JSON.parse(readFileSync(path('./tokens.json'), 'utf8'))
const themes = tokens.color.themes.map(theme => theme.id)
const [base] = themes
const colors = tokens.color.tokens
const lengths = ['spacing', 'radius', 'size'].flatMap(family => tokens[family].tokens)
const styles = tokens.type.groups.flatMap(group => group.styles.map(style => ({ family: group.family, ...style })))

const valueIn = (token, theme) => typeof token.value === 'string' ? token.value : token.value[theme]
const pixels = (value, name) => {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value)
  if (!match) throw new Error(`${name} must be a length in px, found ${value}`)
  return Number(match[1])
}
const channels = (value, name) => {
  if (!/^#[0-9a-f]{6}$/.test(value ?? '')) throw new Error(`${name} must be a color such as #15130f, found ${value}`)
  return [1, 3, 5].map(start => Number.parseInt(value.slice(start, start + 2), 16))
}

for (const token of colors) for (const theme of themes) channels(valueIn(token, theme), `${token.name} in ${theme}`)

function css() {
  const rule = (selector, lines) => `${selector} {\n${lines.map(line => `  ${line};`).join('\n')}\n}`
  const themed = colors.filter(token => typeof token.value !== 'string')
  return ['/* here-play — generated from tokens.json */',
    ...tokens.type.fonts.map(font => rule('@font-face', [
      `font-family: "${font.family}"`, `src: url("./${font.file}") format("woff2")`,
      `font-weight: ${font.weight}`, 'font-display: block',
    ])),
    rule(`:root, [data-theme="${base}"]`, colors.map(token => `--${token.name}: ${valueIn(token, base)}`)),
    ...themes.slice(1).map(theme => rule(`[data-theme="${theme}"]`, themed.map(token => `--${token.name}: ${valueIn(token, theme)}`))),
    rule(':root', [
      ...lengths.map(token => `--${token.name}: ${token.value}`),
      ...Object.entries(tokens.type.families).map(([name, stack]) => `--font-${name}: ${stack}`),
    ]),
    ...styles.map(style => rule(`.type-${style.name}`, [
      `font: ${style.fontWeight} ${style.fontSize}/${style.lineHeight} var(--font-${style.family})`,
      `letter-spacing: ${style.letterSpacing ?? 'normal'}`,
    ])),
  ].join('\n\n') + '\n'
}

function swift() {
  const camel = name => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase())
  const color = (value, name) => `Color(.sRGB, red: ${channels(value, name).map(part => `${part} / 255`).join(', ')
    .replace(/, /, ', green: ').replace(/, (?=\d)/, ', blue: ')})`
  const font = style => {
    const size = pixels(style.fontSize, style.name)
    if (style.family === 'mono') return `Font.system(size: ${size}, weight: .bold, design: .monospaced)`
    const face = style.family === 'display' ? 'ArchivoBlack-Regular' : style.fontWeight >= 700 ? 'Archivo-Bold' : 'Archivo-Medium'
    return `Font.custom("${face}", size: ${size}, relativeTo: .${style.ios})`
  }
  const block = (name, lines) => `    enum ${name} {\n${lines.map(line => `        ${line}`).join('\n')}\n    }`
  const ground = colors.find(token => token.name === 'ground')
  return `// here-play — generated from design/tokens.json
import SwiftUI

enum Design {
    /// The color behind a screen: gray for the app, one bold color per game.
    enum Theme: String, CaseIterable {
        case ${themes.join(', ')}

        var ground: Color {
            switch self {
${themes.map(theme => `            case .${theme}: return ${color(valueIn(ground, theme), 'ground')}`).join('\n')}
            }
        }
    }

${block('Palette', colors.filter(token => token !== ground).map(token => `static let ${camel(token.name)} = ${color(token.value, token.name)}`))}

${block('Size', lengths.map(token => `static let ${camel(token.name)}: CGFloat = ${pixels(token.value, token.name)}`))}

${block('Typeface', styles.map(style => `static let ${camel(style.name)} = ${font(style)}`))}
}
`
}

const outputs = [['../web/src/tokens.css', css()], ['../ios/Hereplay/Design.swift', swift()]]
const check = process.argv.includes('--check')
for (const [file, text] of outputs) {
  if (!check) writeFileSync(path(file), text)
  else if (readFileSync(path(file), 'utf8') !== text) {
    console.error(`${file.slice(3)} does not match design/tokens.json. Run node design/build.mjs.`)
    process.exitCode = 1
  }
}
