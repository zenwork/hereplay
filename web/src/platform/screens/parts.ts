/** The logo at header size: the pin has one pip below 48px. The full artwork is in design/logo. */
export const wordmark = '<b class="wordmark"><svg viewBox="-46 -52 92 112" aria-hidden="true">' +
  '<path transform="rotate(45)" d="M-9 -40H9A31 31 0 0 1 40 -9V40H-9A31 31 0 0 1 -40 9V-9A31 31 0 0 1 -9 -40Z"/>' +
  '<circle r="17"/></svg>here-play</b>'

const pips: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
}

export function dieFace(value: number): HTMLElement {
  const die = document.createElement('div')
  die.className = 'die'
  die.setAttribute('role', 'img')
  die.setAttribute('aria-label', 'Rolled ' + value)
  die.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true"><rect x="2.5" y="2.5" width="95" height="95" rx="16"/>' +
    (pips[value] ?? []).map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9"/>`).join('') + '</svg>'
  return die
}

export function total(label: string, value: number): HTMLElement {
  const element = document.createElement('div')
  element.className = 'total'
  const points = document.createElement('strong')
  points.textContent = String(value)
  if (points.textContent.length > 3) element.classList.add('total--long')
  const name = document.createElement('span')
  name.textContent = label
  element.append(points, name)
  return element
}

export function scoreboard(scores: readonly { label: string; value: number }[]): HTMLElement {
  const board = document.createElement('dl')
  board.className = scores.length > 3 ? 'scoreboard scoreboard--many' : 'scoreboard'
  for (const { label, value } of scores) {
    const entry = document.createElement('div')
    const name = document.createElement('dt')
    name.textContent = label
    const points = document.createElement('dd')
    points.textContent = String(value)
    entry.append(name, points)
    board.append(entry)
  }
  return board
}

export function headingClass(text: string): string {
  return text.length <= 12 ? 'type-display' : 'type-title'
}
